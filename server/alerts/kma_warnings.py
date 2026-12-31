"""기상청에서 기상특보를 받아 저장한다. 기상청에만 있는 코드와 규칙은 이 파일 안에 둔다."""

import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import transaction

from config import data_go_kr

from .models import SourceCheck, WarningReport
from .zones import ZONES

logger = logging.getLogger(__name__)

SOURCE = "kma_warnings"
KST = ZoneInfo("Asia/Seoul")
ROWS = 1000
# 기상청은 6일 전까지의 자료만 준다.
MAX_DAYS = 6

Kind, Level, Action = WarningReport.Kind, WarningReport.Level, WarningReport.Action
KINDS = {
    1: Kind.STRONG_WIND,
    2: Kind.HEAVY_RAIN,
    3: Kind.COLD_WAVE,
    4: Kind.DRY,
    5: Kind.STORM_SURGE,
    6: Kind.HIGH_SEAS,
    7: Kind.TYPHOON,
    8: Kind.HEAVY_SNOW,
    9: Kind.YELLOW_DUST,
    12: Kind.HEAT_WAVE,
    13: Kind.TROPICAL_NIGHT,
}
LEVELS = {0: Level.ADVISORY, 1: Level.WARNING, 2: Level.SEVERE}
ACTIONS = {
    1: Action.ISSUED,
    2: Action.LIFTED,
    3: Action.EXTENDED,
    6: Action.CORRECTED,
    7: Action.CHANGED,
    8: Action.CHANGE_LIFTED,
}
LIFTING = (Action.LIFTED, Action.CHANGE_LIFTED)

KEY = ("zone", "kind", "issued_at", "number", "action")
VALUES = ("zone_name", "level", "starts_at", "ends_at", "cancelled")


def check(now):
    """새 특보를 저장하고 그 수를 돌려준다. 받지 못하면 data_go_kr.ERRORS 가운데 하나가 난다."""
    received = {}
    for item in _fetch(now.astimezone(KST).date()):
        report = _parse(item)
        # 구역 이름만 다른 같은 발표가 두 번 오기도 한다.
        if report:
            received[_values(report, KEY)] = report

    with transaction.atomic():
        saved = {
            _values(report, KEY): report
            for report in WarningReport.objects.filter(
                issued_at__in={report.issued_at for report in received.values()}
            )
        }
        new = [report for key, report in received.items() if key not in saved]
        changed = [
            report
            for key, report in received.items()
            if key in saved and _values(report, VALUES) != _values(saved[key], VALUES)
        ]
        WarningReport.objects.bulk_create(
            new + changed, update_conflicts=True, unique_fields=KEY, update_fields=VALUES
        )
        SourceCheck.objects.update_or_create(source=SOURCE, defaults={"checked_at": now})
    for report in new:
        if report.zone not in ZONES:
            # 기상청이 구역을 바꾸면 zones.json도 고쳐야 한다.
            logger.error("모르는 특보 구역: %s %s", report.zone, report.zone_name)
    return len(new)


def _fetch(today):
    # 멈춰 있던 동안의 발표도 빠뜨리지 않도록 마지막으로 받은 날부터 읽는다.
    last = WarningReport.objects.order_by("-issued_at").values_list("issued_at", flat=True).first()
    oldest = today - timedelta(days=MAX_DAYS)
    start = (
        max(oldest, min(last.astimezone(KST).date(), today - timedelta(days=1))) if last else oldest
    )

    items, page = [], 1
    while True:
        try:
            body = data_go_kr.fetch(
                "WthrWrnInfoService/getPwnCd",
                rows=ROWS,
                page=page,
                fromTmFc=f"{start:%Y%m%d}",
                toTmFc=f"{today:%Y%m%d}",
            )
        except data_go_kr.NoData:
            return items
        items += body["items"]["item"]
        if page * ROWS >= body["totalCount"]:
            return items
        page += 1


def _parse(item):
    code = item["areaCode"]
    if code.startswith("S"):  # 바다
        return None
    try:
        kind = KINDS[int(item["warnVar"])]
        level = LEVELS[int(item["warnStress"])]
        action = ACTIONS[int(item["command"])]
    except KeyError as error:
        # 기상청이 새 종류를 만들었다. 다른 특보까지 놓치지 않도록 이것만 건너뛴다.
        logger.error("모르는 특보 코드: %s", error)
        return None
    issued_at = _time(item["tmFc"])
    lifting = action in LIFTING
    return WarningReport(
        zone=code,
        zone_name=ZONES[code].name if code in ZONES else item["areaName"][:50],
        kind=kind,
        level=level,
        action=action,
        issued_at=issued_at,
        number=int(item["tmSeq"]),
        starts_at=None if lifting else _time(item["startTime"]) or issued_at,
        ends_at=_time(item["endTime"]) or issued_at if lifting else None,
        cancelled=str(item["cancel"]) == "1",
    )


def _time(value):
    """202612311400처럼 온다. 정해지지 않았으면 0이다."""
    if not int(value):
        return None
    return datetime.strptime(str(value), "%Y%m%d%H%M").replace(tzinfo=KST)


def _values(report, fields):
    return tuple(getattr(report, field) for field in fields)
