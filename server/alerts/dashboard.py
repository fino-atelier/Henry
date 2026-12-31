"""관리자 첫 화면에 보여줄 특보 요약. 화면은 templates/admin/index.html에 있다."""

from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone

from notifications.models import AutoSend

from . import warning_map
from .models import EarthquakeReport, SourceCheck, TsunamiReport, WarningReport

Level = WarningReport.Level


def add_summary(request, context):
    context["title"] = "홈"
    if request.user.has_perm("alerts.view_warningreport"):
        now = timezone.now()
        kind = request.GET.get("kind")
        context["warnings"] = _summary(now)
        context["checks"] = _checks(now)
        context["map"] = warning_map.build(now, kind if kind in WarningReport.Kind.values else None)
    if request.user.has_perm("alerts.view_earthquakereport"):
        now = timezone.now()
        context["earthquakes"] = EarthquakeReport.recent_domestic(now - timedelta(hours=24))
        context["tsunamis"] = TsunamiReport.in_force(now)
    if request.user.has_perm("notifications.view_autosend"):
        context["auto_off"] = AutoSend.objects.filter(enabled=False)
    return context


def _checks(now):
    """자료마다 마지막으로 확인한 시각과 상태."""
    saved = SourceCheck.objects.in_bulk(SourceCheck.Source.values)
    checks = []
    for source in SourceCheck.Source:
        check = saved.get(source, SourceCheck(source=source))
        state = "off" if not check.interval else "late" if check.is_late(now) else "ok"
        checks.append({"label": source.label, "checked_at": check.checked_at, "state": state})
    return checks


def _summary(now):
    reports = WarningReport.in_force(now)
    current = reports.exclude(starts_at__gt=now)
    kinds = (
        current.order_by()
        .values("kind")
        .annotate(
            warnings=Count("pk", filter=Q(level__gte=Level.WARNING)),
            advisories=Count("pk", filter=Q(level=Level.ADVISORY)),
        )
        .order_by("-warnings", "-advisories", "kind")
    )
    kinds = [{**row, "label": WarningReport.Kind(row["kind"]).label} for row in kinds]
    return {
        "warnings": sum(row["warnings"] for row in kinds),
        "advisories": sum(row["advisories"] for row in kinds),
        "upcoming": reports.filter(starts_at__gt=now).count(),
        "kinds": kinds,
    }
