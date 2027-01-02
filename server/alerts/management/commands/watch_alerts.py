"""기상특보, 지진, 지진해일을 정해진 간격으로 확인하고 알림을 보낸다.

서버와 따로, 하나만 켜 둔다.
"""

import logging
import signal
from threading import Event, Thread
from time import monotonic

import prometheus_client
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import Error, close_old_connections
from django.utils import timezone

from alerts import kma_earthquakes, kma_warnings
from alerts.models import SourceCheck
from config import data_go_kr
from notifications import auto, delivery

logger = logging.getLogger(__name__)

# 지진과 지진해일은 한 API라 하루 한도 10,000번을 나눠 쓴다. 기상특보의 한도는 따로다.
EARTHQUAKE_DAILY_LIMIT = 10_000
SECONDS_PER_DAY = 24 * 60 * 60
METRICS_PORT = 9100

CHECKS = prometheus_client.Counter("henry_alert_checks", "자료를 확인한 횟수", ["source", "result"])
LAST_CHECK = prometheus_client.Gauge(
    "henry_alert_last_check_seconds", "마지막으로 제대로 확인한 시각", ["source"]
)

Source = SourceCheck.Source
CHECKERS = {
    Source.EARTHQUAKES: kma_earthquakes.check_earthquakes,
    Source.TSUNAMIS: kma_earthquakes.check_tsunamis,
    Source.WARNINGS: kma_warnings.check,
}


class Command(BaseCommand):
    help = "기상특보, 지진, 지진해일을 확인해 저장하고 알림을 보낸다."

    def handle(self, *args, **options):
        intervals = get_intervals(settings.EARTHQUAKE_CHECK_SECONDS)
        stop = Event()
        for name in (signal.SIGTERM, signal.SIGINT):
            signal.signal(name, lambda *_: stop.set())
        due = {}
        for source, interval in intervals.items():
            SourceCheck.objects.update_or_create(source=source, defaults={"interval": interval})
            if not interval:
                logger.warning("%s 확인이 꺼져 있습니다.", source.label)
                continue
            logger.info("%s 확인을 %d초마다 합니다.", source.label, interval)
            due[source] = monotonic()
            for result in ("ok", "error"):
                CHECKS.labels(source, result)
        prometheus_client.start_http_server(METRICS_PORT)
        # 확인과 발송이 서로 기다리지 않게 따로 돌린다.
        sender = Thread(target=delivery.run, args=[stop], name="delivery", daemon=True)
        sender.start()

        while not stop.is_set():
            for source, time in due.items():
                if time > monotonic() or stop.is_set():
                    continue
                # 밀렸어도 몰아서 확인하지 않고, 지금부터 다시 간격을 둔다.
                due[source] = max(time, monotonic() - 1) + intervals[source]
                # DB가 다시 켜졌을 때 끊어진 연결을 계속 쓰지 않게 한다.
                close_old_connections()
                run_check(source)
                notify(source)
            stop.wait(max(0, min(due.values()) - monotonic()))
        # 보내던 것은 마치고 끈다.
        sender.join(timeout=20)


def get_intervals(earthquake_seconds):
    tsunami_seconds = max(60, earthquake_seconds) if earthquake_seconds else 0
    if earthquake_seconds < 0:
        raise CommandError("EARTHQUAKE_CHECK_SECONDS는 0 이상이어야 합니다.")
    if earthquake_seconds:
        calls = SECONDS_PER_DAY / earthquake_seconds + SECONDS_PER_DAY / tsunami_seconds
        if calls > EARTHQUAKE_DAILY_LIMIT:
            raise CommandError("EARTHQUAKE_CHECK_SECONDS가 너무 짧아 하루 한도를 넘습니다.")
    return {
        Source.EARTHQUAKES: earthquake_seconds,
        Source.TSUNAMIS: tsunami_seconds,
        Source.WARNINGS: 60,
    }


def run_check(source):
    now = timezone.now()
    try:
        new = CHECKERS[source](now)
    # 한 번 실패해도 멈추지 않고 다음에 다시 확인한다.
    except (*data_go_kr.ERRORS, Error) as error:
        CHECKS.labels(source, "error").inc()
        logger.warning("%s 확인 실패: %s", source.label, data_go_kr.describe(error))
        return
    CHECKS.labels(source, "ok").inc()
    LAST_CHECK.labels(source).set(now.timestamp())
    if new:
        logger.info("새 %s %d건", source.label, new)


def notify(source):
    """확인에 실패했어도 부른다. 지난번에 알림을 만들지 못한 통보문이 있을 수 있다."""
    try:
        count = auto.create(source, timezone.now())
    # 알림에 문제가 있어도 자료는 계속 확인하고, 다음에 다시 만든다.
    except Exception:
        logger.exception("%s 알림을 만들지 못했습니다.", source.label)
        return
    if count:
        logger.info("%s 알림 %d건을 만들었습니다.", source.label, count)
