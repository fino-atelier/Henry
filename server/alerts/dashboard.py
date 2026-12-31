"""관리자 첫 화면에 보여줄 특보 요약. 화면은 templates/admin/index.html에 있다."""

from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone

from . import kma_warnings, warning_map
from .models import SourceCheck, WarningReport

# 1분마다 확인하므로, 이만큼 지났으면 여러 번 이어서 실패한 것이다.
LATE = timedelta(minutes=5)

Level = WarningReport.Level


def add_summary(request, context):
    context["title"] = "홈"
    if request.user.has_perm("alerts.view_warningreport"):
        now = timezone.now()
        kind = request.GET.get("kind")
        context["warnings"] = _summary(now)
        context["map"] = warning_map.build(now, kind if kind in WarningReport.Kind.values else None)
    return context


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
    check = SourceCheck.objects.filter(source=kma_warnings.SOURCE).first()
    return {
        "warnings": sum(row["warnings"] for row in kinds),
        "advisories": sum(row["advisories"] for row in kinds),
        "upcoming": reports.filter(starts_at__gt=now).count(),
        "kinds": kinds,
        "checked_at": check and check.checked_at,
        "late": check is None or now - check.checked_at > LATE,
    }
