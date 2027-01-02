import json
import re

from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from weather.regions import REGIONS

from .models import MAGNITUDES, Device

TOKEN = re.compile(r"Expo(nent)?PushToken\[[\w-]{10,100}\]", re.ASCII)
MAX_BYTES = 1000
SWITCHES = ("warnings", "earthquakes", "tsunamis")


# 쿠키로 로그인한 사람을 확인하지 않는 주소라 CSRF 토큰이 필요 없다.
@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def device(request):
    """알림을 받을 휴대폰을 등록하거나 지운다.

    로그인이 없어 알림용 주소를 아는 휴대폰만 자기 설정을 바꿀 수 있다.
    주소가 로그에 남지 않도록 URL이 아닌 본문으로 받는다.
    """
    data = _read(request)
    token = data.get("token")
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        return _invalid()
    if request.method == "DELETE":
        Device.objects.filter(token=token).delete()
        return HttpResponse(status=204)

    region, magnitude = data.get("region"), data.get("minMagnitude")
    switches = {name: data.get(name) for name in SWITCHES}
    if (
        not isinstance(region, str)
        or (region and region not in REGIONS)
        or type(magnitude) is not int
        or magnitude not in MAGNITUDES
        or not all(type(value) is bool for value in switches.values())
    ):
        return _invalid()
    Device.objects.update_or_create(
        token=token, defaults={"region": region, "min_magnitude": magnitude, **switches}
    )
    return HttpResponse(status=204)


def _read(request):
    if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_BYTES:
        return {}
    try:
        data = json.loads(request.body)
    except ValueError, RecursionError:
        return {}
    return data if isinstance(data, dict) else {}


def _invalid():
    return JsonResponse({"error": "invalid_request"}, status=400)
