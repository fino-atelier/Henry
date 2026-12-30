"""로그를 한 줄에 하나씩 JSON으로 남긴다. Loki가 모으고, Grafana에서 검색한다."""

import json
import logging
from datetime import UTC, datetime
from time import perf_counter

from .metrics import IGNORED_ROUTES

logger = logging.getLogger("henry.request")


class JsonFormatter(logging.Formatter):
    def format(self, record):
        entry = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname.lower(),
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        # JSON으로 바꾸면 줄바꿈도 글자로 바뀌어, 요청에 섞인 값으로 가짜 로그를 만들 수 없다.
        return json.dumps(entry, ensure_ascii=False)


class RequestLogMiddleware:
    """요청마다 한 줄을 남긴다. IP 주소, 쿠키, 주소의 ? 뒤에 붙는 값은 남기지 않는다."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = perf_counter()
        response = self.get_response(request)
        match = request.resolver_match
        if match and match.route in IGNORED_ROUTES:
            return response
        status = response.status_code
        level = logging.INFO
        if status >= 500:
            level = logging.ERROR
        elif status >= 400:
            level = logging.WARNING
        elapsed = round((perf_counter() - start) * 1000)
        logger.log(level, "%s %s %s %dms", request.method, request.path[:200], status, elapsed)
        return response
