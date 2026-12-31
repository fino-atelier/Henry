"""기상청에서 지진과 지진해일 통보문을 받아 저장한다."""

import logging
from datetime import datetime, timedelta

from django.db import transaction

from config import data_go_kr

from .kma_warnings import KST
from .models import EarthquakeReport, SourceCheck, TsunamiReport

logger = logging.getLogger(__name__)

ROWS = 1000
# 기상청은 오늘을 포함해 3일 치만 준다. 멈춰 있던 동안의 통보문도 받도록 늘 모두 읽는다.
DAYS_BACK = 2

_reported = set()


def check_earthquakes(now):
    """새 통보문을 저장하고 그 수를 돌려준다. 받지 못하면 data_go_kr.ERRORS 가운데 하나가 난다."""
    return _save(
        now,
        SourceCheck.Source.EARTHQUAKES,
        EarthquakeReport,
        _parse_all(_fetch("getEqkMsg", now), _parse_earthquake),
        key=("type", "issued_at", "number"),
    )


def check_tsunamis(now):
    return _save(
        now,
        SourceCheck.Source.TSUNAMIS,
        TsunamiReport,
        _parse_all(_fetch("getTsunamiMsg", now), _parse_tsunami),
        key=("type", "issued_at", "number", "area"),
    )


def _save(now, source, model, received, key):
    """이미 받은 통보문이면 내용만 고친다. 확인하는 프로그램이 하나뿐이라 겹쳐 저장되지 않는다."""

    def key_of(report):
        return tuple(getattr(report, name) for name in key)

    fields = [field.name for field in model._meta.concrete_fields if field.name not in ("id", *key)]
    fields.remove("received_at")
    received = {key_of(report): report for report in received}
    with transaction.atomic():
        saved = {
            key_of(report): report
            for report in model.objects.filter(
                issued_at__in={report.issued_at for report in received.values()}
            )
        }
        new = [report for key, report in received.items() if key not in saved]
        model.objects.bulk_create(new)
        for key_value, report in received.items():
            old = saved.get(key_value)
            if old and any(getattr(old, f) != getattr(report, f) for f in fields):
                for field in fields:
                    setattr(old, field, getattr(report, field))
                old.save()
        SourceCheck.mark(source, now)
    return len(new)


def _fetch(operation, now):
    today = now.astimezone(KST).date()
    items, page = [], 1
    while True:
        try:
            body = data_go_kr.fetch(
                f"EqkInfoService/{operation}",
                rows=ROWS,
                page=page,
                fromTmFc=f"{today - timedelta(days=DAYS_BACK):%Y%m%d}",
                toTmFc=f"{today:%Y%m%d}",
            )
        except data_go_kr.NoData:
            return items
        items += body["items"]["item"]
        if page * ROWS >= body["totalCount"]:
            return items
        page += 1


def _parse_all(items, parse):
    """읽을 수 없는 통보문 하나 때문에 다른 지진까지 놓치지 않도록 그것만 건너뛴다."""
    reports = []
    for item in items:
        try:
            reports.append(parse(item))
        except (ValueError, KeyError, TypeError) as error:
            # 15초마다 같은 오류를 남기지 않는다.
            name = f"{parse.__name__} {item.get('fcTp')} {item.get('tmFc')}"
            if name not in _reported:
                _reported.add(name)
                logger.error("읽을 수 없는 통보문: %s (%s)", name, type(error).__name__)
    return reports


def _parse_earthquake(item):
    return EarthquakeReport(
        type=EarthquakeReport.Type(int(item["fcTp"])),
        issued_at=_time(item["tmFc"]),
        number=int(item["tmSeq"]),
        occurred_at=_time(item["tmEqk"]),
        latitude=float(item["lat"]),
        longitude=float(item["lon"]),
        place=_text(item, "loc", 200),
        magnitude=_number(item, "mt"),
        depth=_number(item, "dep"),
        intensity=_text(item, "inT", 1000),
        remarks=_text(item, "rem", 2000),
        correction=_text(item, "cor", 1000),
    )


def _parse_tsunami(item):
    return TsunamiReport(
        type=TsunamiReport.Type(int(item["fcTp"])),
        issued_at=_time(item["tmFc"]),
        number=int(item.get("cnt") or 0),
        area=_text(item, "reg", 2000),
        starts_at=_time(item.get("tmEf") or item["tmFc"]),
        occurred_at=_time(item["tmEqk"]),
        place=_text(item, "loc", 200),
        magnitude=_number(item, "mt"),
        content=_text(item, "ann", 2000),
        remarks=_text(item, "rem", 2000),
    )


def _text(item, name, length):
    return " ".join(str(item.get(name) or "").split())[:length]


def _number(item, name):
    value = item.get(name)
    return None if value in (None, "") else float(value)


def _time(value):
    """202612311136이나, 초까지 있으면 20261231111700처럼 온다."""
    text = str(value)
    # 형식이 맞지 않으면 ValueError가 난다.
    pattern = "%Y%m%d%H%M%S" if len(text) == 14 else "%Y%m%d%H%M"
    return datetime.strptime(text, pattern).replace(tzinfo=KST)
