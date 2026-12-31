"""공공데이터포털에 있는 기상청 API를 부른다. 날씨, 특보, 지진이 함께 쓴다."""

import json
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen

from django.conf import settings

BASE_URL = "https://apis.data.go.kr/1360000/"
TIMEOUT_SECONDS = 5
# 연결이 안 되거나 답의 모양이 다를 때 나는 오류. NoData는 오류가 아니라서 따로 처리한다.
ERRORS = (OSError, ValueError, KeyError, TypeError)


class NoData(Exception):
    """요청은 맞지만 아직 자료가 없다."""


class ApiError(ValueError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def fetch(operation, rows, page=1, **params):
    """body를 돌려준다. operation은 '서비스 이름/기능 이름'이다."""
    query = urlencode(
        {
            "serviceKey": settings.DATA_GO_KR_KEY,
            "dataType": "JSON",
            "pageNo": page,
            "numOfRows": rows,
            **params,
        }
    )
    with urlopen(f"{BASE_URL}{operation}?{query}", timeout=TIMEOUT_SECONDS) as reply:  # noqa: S310
        response = json.load(reply)["response"]
    code = response["header"]["resultCode"]
    # 03: 자료 없음, 10: 아직 오지 않은 발표 시각
    if code in ("03", "10"):
        raise NoData
    if code != "00":
        raise ApiError(code)
    return response["body"]


def describe(error):
    # 응답이나 주소에 인증키가 섞여 있을 수 있어 정해진 정보만 남긴다.
    if isinstance(error, HTTPError):
        return f"HTTP {error.code}"
    if isinstance(error, ApiError):
        return f"코드 {error.code}"
    return type(error).__name__
