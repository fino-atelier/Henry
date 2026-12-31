from collections import defaultdict
from datetime import timedelta

from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_safe

from . import kma_warnings
from .models import EarthquakeReport, SourceCheck, TsunamiReport, WarningReport
from .zones import ZONES_BY_REGION


@require_safe
def warnings(request, region_id):
    if region_id not in ZONES_BY_REGION:
        return JsonResponse({"error": "unknown_region"}, status=404)
    now = timezone.now()
    check = SourceCheck.objects.filter(source=kma_warnings.SOURCE).first()
    return JsonResponse(
        {
            "source": "기상청",
            "checkedAt": _iso(check and check.checked_at),
            # 참이면 앱은 '특보 없음'이라고 하지 않는다. 휴대폰의 시계는 틀릴 수 있어 서버가 정한다.
            "late": check is None or check.is_late(now),
            "warnings": _group(ZONES_BY_REGION[region_id], now),
        }
    )


# 앱에 보여줄 지난 지진의 기간
EARTHQUAKES_FOR = timedelta(hours=24)


@require_safe
def earthquakes(request):
    """최근 국내 지진과 발효 중인 지진해일 특보. 규모에 따라 고르는 것은 앱이 한다."""
    now = timezone.now()
    sources = [SourceCheck.Source.EARTHQUAKES, SourceCheck.Source.TSUNAMIS]
    checks = SourceCheck.objects.in_bulk(sources).values()
    times = [check.checked_at for check in checks if check.checked_at]
    return JsonResponse(
        {
            "source": "기상청",
            # 둘 가운데 더 오래된 쪽
            "checkedAt": _iso(min(times) if len(times) == len(sources) else None),
            "late": bool(SourceCheck.late_sources(sources, now)),
            "tsunamis": [
                {
                    "level": report.type,
                    "label": f"지진해일{report.get_type_display()}",
                    "areas": areas,
                    "issuedAt": _iso(report.issued_at),
                    "remarks": report.remarks,
                }
                for report, areas in TsunamiReport.in_force(now)
            ],
            "earthquakes": [
                {
                    "occurredAt": _iso(report.occurred_at),
                    "place": report.place,
                    "magnitude": report.magnitude,
                    "intensity": report.intensity,
                    # 자동으로 계산한 값이라 곧 바뀔 수 있다.
                    "preliminary": report.type not in EarthquakeReport.ANALYZED_TYPES,
                    "remarks": report.remarks,
                }
                for report in EarthquakeReport.recent_domestic(now - EARTHQUAKES_FOR)
            ],
        }
    )


def _group(zones, now):
    """제주시처럼 구역이 여럿이어도 같은 특보는 한 줄로 묶는다."""
    groups = defaultdict(list)
    for report in WarningReport.in_force(now).filter(zone__in=[zone.code for zone in zones]):
        # 이미 발효 중이면 언제 시작했는지는 구분하지 않는다.
        starts_at = report.starts_at if report.starts_at and report.starts_at > now else None
        groups[report.level, report.kind, starts_at, report.ends_at].append(report)

    result = []
    for (level, kind, starts_at, ends_at), reports in groups.items():
        first = reports[0]
        result.append(
            {
                "kind": kind,
                "level": level,
                "label": f"{first.get_kind_display()}{first.get_level_display()}",
                # 고른 지역 전체에 내려진 특보면 구역 이름이 필요 없다.
                "zones": sorted(report.zone_name for report in reports)
                if len(reports) < len(zones)
                else [],
                "startsAt": _iso(starts_at),
                "endsAt": _iso(ends_at),
            }
        )
    # 강한 특보가 먼저, 그다음에는 이미 발효 중인 특보가 먼저다.
    return sorted(result, key=lambda item: (-item["level"], item["startsAt"] or "", item["kind"]))


def _iso(time):
    return time and time.astimezone(kma_warnings.KST).isoformat(timespec="seconds")
