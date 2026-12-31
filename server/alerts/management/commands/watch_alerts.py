"""기상특보를 1분마다 확인한다. 서버와 따로, 하나만 켜 둔다."""

import logging
import signal
from threading import Event

import prometheus_client
from django.core.management.base import BaseCommand
from django.db import Error, close_old_connections
from django.utils import timezone

from alerts import kma_warnings
from config import data_go_kr

logger = logging.getLogger(__name__)

# 하루 1,440번 정도로, 기상특보 API의 하루 한도 10,000번 안이다.
INTERVAL_SECONDS = 60
METRICS_PORT = 9100

CHECKS = prometheus_client.Counter("henry_alert_checks", "자료를 확인한 횟수", ["source", "result"])
LAST_CHECK = prometheus_client.Gauge(
    "henry_alert_last_check_seconds", "마지막으로 제대로 확인한 시각", ["source"]
)


class Command(BaseCommand):
    help = "기상특보를 1분마다 확인해 저장한다."

    def handle(self, *args, **options):
        stop = Event()
        for name in (signal.SIGTERM, signal.SIGINT):
            signal.signal(name, lambda *_: stop.set())
        for result in ("ok", "error"):
            CHECKS.labels(kma_warnings.SOURCE, result)
        prometheus_client.start_http_server(METRICS_PORT)
        logger.info("기상특보 확인을 시작합니다.")
        while not stop.is_set():
            # DB가 다시 켜졌을 때 끊어진 연결을 계속 쓰지 않게 한다.
            close_old_connections()
            check_warnings()
            stop.wait(INTERVAL_SECONDS)


def check_warnings():
    now = timezone.now()
    try:
        new = kma_warnings.check(now)
    # 한 번 실패해도 멈추지 않고 다음에 다시 확인한다.
    except (*data_go_kr.ERRORS, Error) as error:
        CHECKS.labels(kma_warnings.SOURCE, "error").inc()
        logger.warning("기상특보 확인 실패: %s", data_go_kr.describe(error))
        return
    CHECKS.labels(kma_warnings.SOURCE, "ok").inc()
    LAST_CHECK.labels(kma_warnings.SOURCE).set(now.timestamp())
    if new:
        logger.info("새 기상특보 %d건", new)
