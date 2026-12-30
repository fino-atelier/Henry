"""기상청 단기예보 API에서 날씨를 받아 Henry의 형식으로 바꾼다.

기상청에만 있는 코드와 규칙은 이 파일 안에 둔다. 다른 나라의 날씨를 더할 때는
get_weather와 같은 값을 돌려주는 파일을 하나 더 만든다.
"""

import json
import logging
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen
from zoneinfo import ZoneInfo

import prometheus_client
from django.conf import settings
from django.core.cache import cache

from .regions import Region

logger = logging.getLogger(__name__)

KST = ZoneInfo("Asia/Seoul")
BASE_URL = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/"
TIMEOUT_SECONDS = 5
# 정시에 발표한 자료는 10분 뒤부터 받을 수 있다.
PUBLISH_DELAY = timedelta(minutes=10)
FORECAST_HOURS = (2, 5, 8, 11, 14, 17, 20, 23)
# 받지 못했을 때 잠시 기다렸다가 다시 요청한다. 기상청이 멈춘 동안 요청이 쌓이지 않게 한다.
RETRY_AFTER_SECONDS = 60

CALLS = prometheus_client.Counter(
    "henry_kma_calls", "기상청 단기예보 API를 호출한 횟수", ["result"]
)
# 처음부터 0으로 적어 두어야 첫 번째 호출도 늘어난 것으로 보인다.
for _result in ("ok", "not_published", "error"):
    CALLS.labels(_result)

SKY = {"1": "clear", "3": "cloudy", "4": "overcast"}
PRECIPITATION = {
    "0": "none",
    "1": "rain",
    "2": "sleet",
    "3": "snow",
    "4": "shower",
    "5": "rain",
    "6": "sleet",
    "7": "snow",
}


class WeatherUnavailable(Exception):
    """기상청에서 날씨를 받지 못했고, 대신 보여줄 최근 자료도 없다."""


class _NotPublished(Exception):
    """아직 발표되지 않은 시각의 자료를 요청했다."""


def get_weather(region: Region, now: datetime) -> dict:
    now = now.astimezone(KST)
    observed_at, observation = _latest("getUltraSrtNcst", _observation_times(now), region)
    _, forecast = _latest("getVilageFcst", _forecast_times(now), region)
    # 새 예보에는 이미 지난 오늘의 최저/최고기온이 없어, 전날 마지막 예보로 채운다.
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    try:
        _, earlier = _latest("getVilageFcst", [midnight - timedelta(hours=1)], region)
    except WeatherUnavailable:
        earlier = []

    hours = _hours(forecast, now)
    return {
        "current": _current(observed_at, observation, hours),
        "hours": hours[:24],
        "days": _days(forecast, earlier, now),
    }


def _observation_times(now):
    latest = (now - PUBLISH_DELAY).replace(minute=0, second=0, microsecond=0)
    return [latest - timedelta(hours=back) for back in range(3)]


def _forecast_times(now):
    hour = (now - PUBLISH_DELAY).replace(minute=0, second=0, microsecond=0)
    times = [hour - timedelta(hours=back) for back in range(24)]
    return [time for time in times if time.hour in FORECAST_HOURS][:3]


def _latest(operation, times, region):
    """times의 앞쪽부터 찾아, 받을 수 있는 가장 새로운 자료를 돌려준다."""
    reachable = True
    for time in times:
        # 격자가 같은 지역은 자료도 같으므로 함께 쓴다.
        key = f"kma:{operation}:{time:%Y%m%d%H}:{region.nx}:{region.ny}"
        items = cache.get(key)
        if items is not None:
            return time, items
        if not reachable or not cache.add(f"{key}:tried", True, RETRY_AFTER_SECONDS):
            continue
        try:
            items = _fetch(operation, time, region)
        except _NotPublished:
            CALLS.labels("not_published").inc()
            continue
        except (OSError, ValueError, KeyError, TypeError) as error:
            # 연결이 안 되면 더 요청하지 않고, 저장해 둔 이전 자료만 찾는다.
            reachable = False
            CALLS.labels("error").inc()
            logger.warning("기상청 %s 요청 실패: %s", operation, _describe(error))
            continue
        CALLS.labels("ok").inc()
        cache.set(key, items, 24 * 60 * 60)
        return time, items
    raise WeatherUnavailable


def _describe(error):
    # 응답이나 주소에 인증키가 섞여 있을 수 있어 정해진 정보만 남긴다.
    if isinstance(error, HTTPError):
        return f"HTTP {error.code}"
    if isinstance(error, _ApiError):
        return f"코드 {error.code}"
    return type(error).__name__


class _ApiError(ValueError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def _fetch(operation, time, region):
    query = urlencode(
        {
            "serviceKey": settings.DATA_GO_KR_KEY,
            "dataType": "JSON",
            "pageNo": 1,
            "numOfRows": 2000,
            "base_date": f"{time:%Y%m%d}",
            "base_time": f"{time:%H%M}",
            "nx": region.nx,
            "ny": region.ny,
        }
    )
    with urlopen(f"{BASE_URL}{operation}?{query}", timeout=TIMEOUT_SECONDS) as reply:  # noqa: S310
        response = json.load(reply)["response"]
    code = response["header"]["resultCode"]
    # 03: 자료 없음, 10: 아직 오지 않은 발표 시각
    if code in ("03", "10"):
        raise _NotPublished
    if code != "00":
        raise _ApiError(code)
    return response["body"]["items"]["item"]


def _number(value):
    """관측하지 못한 값은 900 이상이나 -900 이하로 온다."""
    try:
        number = float(value)
    except TypeError, ValueError:
        return None
    return number if -900 < number < 900 else None


def _current(observed_at, items, hours):
    values = {item["category"]: item["obsrValue"] for item in items}
    return {
        "observedAt": observed_at.isoformat(),
        "temperature": _number(values.get("T1H")),
        "humidity": _number(values.get("REH")),
        "windSpeed": _number(values.get("WSD")),
        "rainfall": _number(values.get("RN1")),
        "precipitation": PRECIPITATION.get(values.get("PTY")),
        # 하늘 상태는 관측값이 없어 가장 가까운 예보를 쓴다.
        "sky": hours[0]["sky"] if hours else None,
    }


def _hours(items, now):
    by_time = defaultdict(dict)
    for item in items:
        by_time[item["fcstDate"] + item["fcstTime"]][item["category"]] = item["fcstValue"]

    hours = []
    for key in sorted(by_time):
        time = datetime.strptime(key, "%Y%m%d%H%M").replace(tzinfo=KST)
        values = by_time[key]
        if time <= now or "TMP" not in values:
            continue
        hours.append(
            {
                "time": time.isoformat(),
                "temperature": _number(values["TMP"]),
                "sky": SKY.get(values.get("SKY")),
                "precipitation": PRECIPITATION.get(values.get("PTY")),
                "precipitationChance": _number(values.get("POP")),
            }
        )
    return hours


def _days(forecast, earlier, now):
    today = f"{now:%Y%m%d}"
    days = defaultdict(lambda: defaultdict(list))
    # 뒤에 읽은 새 예보가 이전 예보를 덮는다.
    for item in [*earlier, *forecast]:
        if item["category"] in ("TMN", "TMX"):
            days[item["fcstDate"]][item["category"]] = [item["fcstValue"]]
    for item in forecast:
        if item["category"] in ("SKY", "PTY", "POP"):
            days[item["fcstDate"]][item["category"]].append(item["fcstValue"])

    result = []
    for date in sorted(days):
        values = days[date]
        # 마지막 날은 자정 자료만 와서 최저/최고기온이 없다.
        if date < today or not values["TMN"] or not values["TMX"]:
            continue
        wet = [PRECIPITATION.get(value) for value in values["PTY"] if value != "0"]
        result.append(
            {
                "date": f"{date[:4]}-{date[4:6]}-{date[6:]}",
                "low": _number(values["TMN"][0]),
                "high": _number(values["TMX"][0]),
                "sky": SKY.get(_most_common(values["SKY"])),
                "precipitation": _most_common(wet) or "none",
                "precipitationChance": max(
                    (chance for value in values["POP"] if (chance := _number(value)) is not None),
                    default=None,
                ),
            }
        )
    return result


def _most_common(values):
    return Counter(values).most_common(1)[0][0] if values else None
