"""새로 받은 통보문으로 알림을 만든다. watch_alerts가 자료를 확인할 때마다 부른다."""

from collections import defaultdict
from datetime import timedelta

from django.utils import timezone

from alerts.models import EarthquakeReport, TsunamiReport, WarningReport
from alerts.zones import ZONES

from . import actions, wording
from .models import MAGNITUDES, AutoSend, Notification, Source

# 이보다 오래된 소식은 알리지 않는다. 멈췄다가 켜졌을 때 지난 통보문을 몰아서 보내지 않게 한다.
FRESH_FOR = timedelta(minutes=30)
Action = WarningReport.Action


def create(source, now):
    """아직 알리지 않은 통보문마다 알림을 만들고 그 수를 돌려준다. 다시 불러도 겹치지 않는다."""
    if AutoSend.objects.filter(source=source, enabled=False).exists():
        return 0
    planned = {
        Source.WARNINGS: _warnings,
        Source.EARTHQUAKES: _earthquakes,
        Source.TSUNAMIS: _tsunamis,
    }[source](now)
    count = 0
    for event, values in planned:
        notification = Notification(
            source=source, trigger=Notification.Trigger.AUTO, event=event, **values
        )
        fields = {**values, "source": source, "trigger": notification.trigger}
        fields["recipients"] = notification.devices().count()
        count += Notification.objects.get_or_create(event=event, defaults=fields)[1]
    return count


def _warnings(now):
    groups = defaultdict(set)
    reports = WarningReport.in_force(now).filter(
        issued_at__gt=now - FRESH_FOR, action__in=[Action.ISSUED, Action.CHANGED]
    )
    for report in reports:
        if report.zone in ZONES:
            key = (report.issued_at, report.number, report.kind, report.level, report.starts_at)
            groups[key].update(ZONES[report.zone].regions)

    for (issued_at, number, kind, level, starts_at), regions in groups.items():
        event = f"warning:{issued_at.timestamp():.0f}:{number}:{kind}:{level}:"
        event += f"{starts_at.timestamp():.0f}:" if starts_at else "0:"
        # 같은 발표의 일부 구역이 늦게 오면 아직 알리지 않은 지역에만 알린다.
        earlier = Notification.objects.filter(event__startswith=event)
        for notified in earlier.values_list("regions", flat=True):
            regions = regions - set(notified)
        if not regions:
            continue
        name = WarningReport.Kind(kind).label + WarningReport.Level(level).label
        upcoming = starts_at and starts_at > now
        yield (
            f"{event}{earlier.count()}",
            {
                **wording.write(
                    "warning_upcoming" if upcoming else "warning",
                    특보=name,
                    발효_시각=_moment(starts_at) if upcoming else "",
                    행동요령=actions.for_warning(kind, level),
                ),
                "regions": sorted(regions),
            },
        )


def _earthquakes(now):
    since = now - FRESH_FOR
    earlier = Notification.objects.filter(
        earthquake__occurred_at__gte=since - timedelta(minutes=1)
    ).select_related("earthquake")
    for report in EarthquakeReport.recent_domestic(since):
        # 속보보다 큰 규모로 다시 발표되면, 처음에 받지 못한 휴대폰에만 알린다.
        above = 0
        for notified in earlier:
            if report.is_same_quake(notified.earthquake):
                known = notified.magnitude
                above = max(above, float("inf") if known is None else known)
        magnitude = report.magnitude
        if magnitude is None:
            if above:
                continue
        elif not any(above < choice <= magnitude for choice in MAGNITUDES):
            continue
        if magnitude is None:
            template = "earthquake_unknown"
        elif report.type in EarthquakeReport.ANALYZED_TYPES:
            template = "earthquake"
        else:
            template = "earthquake_flash"
        yield (
            f"earthquake:{report.pk}:{magnitude}",
            {
                **wording.write(
                    template,
                    규모="" if magnitude is None else f"{magnitude:.1f}",
                    발생_시각=_moment(report.occurred_at),
                    위치=report.place,
                    진도=report.intensity,
                ),
                "nationwide": True,
                "magnitude": magnitude,
                "above": above,
                "earthquake": report,
            },
        )


def _tsunamis(now):
    for report in TsunamiReport.objects.filter(issued_at__gt=now - FRESH_FOR):
        # 해당 지역은 정해진 코드가 없는 글이다. 잘못 읽어 빠뜨리지 않도록 전국에 알린다.
        yield (
            f"tsunami:{report.pk}",
            {
                **wording.write(
                    "tsunami_lifted" if report.type == report.Type.LIFTED else "tsunami",
                    단계=report.get_type_display(),
                    해당_지역=_area(report),
                    당부사항=report.remarks,
                ),
                "nationwide": True,
            },
        )


def _area(report):
    # 지역이 길어도 뒤에 오는 행동요령이 잘리지 않게 한다.
    area = report.area or "해안"
    return area if len(area) <= 100 else f"{area[:99]}…"


def _moment(time):
    local = timezone.localtime(time)
    return f"{local.month}월 {local.day}일 {local:%H:%M}"
