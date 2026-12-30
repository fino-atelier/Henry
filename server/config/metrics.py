"""서버가 하는 일을 숫자로 센다. Prometheus가 읽어 가고, Grafana가 그래프로 보여준다."""

import os
from time import perf_counter

from django.http import HttpResponse
from prometheus_client import CONTENT_TYPE_LATEST, REGISTRY, CollectorRegistry, Histogram
from prometheus_client.exposition import generate_latest
from prometheus_client.multiprocess import MultiProcessCollector

# 클러스터 안에서만 접속하는 포트. 이용자가 쓰는 8000번에서는 숫자를 보여주지 않는다.
METRICS_PORT = "9100"
# 몇 초마다 저절로 오는 요청이라, 세면 이용자의 요청이 묻힌다.
IGNORED_ROUTES = {"healthz", "readyz"}
METHODS = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}

REQUESTS = Histogram(
    "henry_request_seconds",
    "요청을 처리하는 데 걸린 시간",
    ["route", "method", "status"],
    buckets=(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20),
)


class MetricsMiddleware:
    """맨 앞에 두어, 다른 단계에서 거절하거나 실패한 요청까지 센다."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/metrics" and request.META.get("SERVER_PORT") == METRICS_PORT:
            return HttpResponse(generate_latest(_registry()), content_type=CONTENT_TYPE_LATEST)

        start = perf_counter()
        response = self.get_response(request)
        # 주소 그대로 세면 종류가 끝없이 늘어나므로 'v1/weather/<str:region_id>'처럼 묶는다.
        match = request.resolver_match
        route = match.route if match else "없는 주소"
        if route not in IGNORED_ROUTES:
            method = request.method if request.method in METHODS else "기타"
            REQUESTS.labels(route, method, response.status_code).observe(perf_counter() - start)
        return response


def _registry():
    # gunicorn은 프로세스를 여러 개 띄우므로 각각 센 숫자를 합친다.
    if "PROMETHEUS_MULTIPROC_DIR" not in os.environ:
        return REGISTRY
    registry = CollectorRegistry()
    MultiProcessCollector(registry)
    return registry
