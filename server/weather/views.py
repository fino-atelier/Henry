from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_safe

from . import kma
from .regions import REGIONS


@require_safe
@cache_control(public=True, max_age=24 * 60 * 60)
def regions(request):
    return JsonResponse(
        {
            "regions": [
                {"id": region.id, "province": region.province, "name": region.name}
                for region in REGIONS.values()
                if region.listed
            ]
        }
    )


@require_safe
def weather(request, region_id):
    region = REGIONS.get(region_id)
    if region is None:
        return JsonResponse({"error": "unknown_region"}, status=404)
    try:
        result = kma.get_weather(region, timezone.now())
    except kma.WeatherUnavailable:
        return JsonResponse({"error": "weather_unavailable"}, status=503)
    return JsonResponse(
        {
            "region": {"id": region.id, "province": region.province, "name": region.name},
            "source": "기상청",
            **result,
        }
    )
