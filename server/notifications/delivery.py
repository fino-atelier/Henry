"""대기 목록(Delivery)에 있는 알림을 휴대폰으로 보낸다. watch_alerts가 켠다.

보내다가 꺼져도 목록이 남아 이어서 보낸다. 받았는지 모르는 휴대폰에는 다시 보내는데,
push.message의 collapseId가 같아서 휴대폰에는 하나만 남는다.
"""

import logging
from collections import Counter
from datetime import timedelta
from urllib.error import HTTPError

import prometheus_client
from django.db import close_old_connections, transaction
from django.db.models import Case, Value, When
from django.utils import timezone

from . import push
from .models import Delivery, Device, Notification, Source

logger = logging.getLogger(__name__)

EXPIRES = timedelta(seconds=push.EXPIRES_SECONDS)
# 보내는 동안 다른 곳에서 같은 것을 집지 않게 하는 시간. 보내다가 꺼지면 이만큼 뒤에 다시 보낸다.
CLAIM = timedelta(minutes=1)
# Expo가 권하는 시간. 이때 Apple이 받았는지 확인한다.
CHECK_AFTER = timedelta(minutes=15)
CHECK_BATCH = 1000
# 이때까지 결과가 없으면 더 묻지 않는다.
CHECK_UNTIL = timedelta(hours=3)
TOO_FREQUENT = "MessageRateExceeded"

RESULTS = prometheus_client.Counter(
    "henry_notifications", "알림을 보낸 휴대폰 수", ["source", "result"]
)
WAITING = prometheus_client.Gauge("henry_notifications_waiting", "알림을 기다리는 휴대폰 수")


def run(stop):
    """stop이 켜질 때까지 계속 보낸다."""
    for source in Source.values:
        for result in ("sent", "failed"):
            RESULTS.labels(source, result)
    while not stop.is_set():
        pause = 1
        try:
            close_old_connections()
            # 보낼 것이 남았으면 쉬지 않고 이어서 보낸다.
            if send_next(timezone.now()):
                pause = 0
            else:
                check_next(timezone.now())
            WAITING.set(Delivery.objects.filter(ticket="").count())
        # 여기서 멈추면 모든 알림이 멈추므로, 어떤 오류든 기록하고 다시 한다.
        except Exception:
            logger.exception("알림을 보내다가 문제가 생겼습니다.")
            pause = 5
        stop.wait(pause)


def send_next(now):
    """한 묶음을 보낸다. 보낼 것이 없으면 False."""
    with transaction.atomic():
        # 지진과 지진해일을 기상특보보다 먼저 보낸다.
        urgency = Case(When(notification__source=Source.WARNINGS, then=Value(1)), default=Value(0))
        due = list(
            Delivery.objects.filter(ticket="", next_at__lte=now)
            .select_related("notification", "device")
            .select_for_update(of=["self"], skip_locked=True)
            .order_by(urgency, "notification_id", "pk")[: push.BATCH]
        )
        if not due:
            return False
        notification = due[0].notification
        batch = [row for row in due if row.notification_id == notification.pk]
        if now >= notification.created_at + EXPIRES:
            _finish(notification, failed=[(row, "한 시간 안에 보내지 못함") for row in batch])
            return True
        for row in batch:
            row.attempts += 1
            row.next_at = now + CLAIM
        Delivery.objects.bulk_update(batch, ["attempts", "next_at"])
    _send(notification, batch, now)
    return True


def _send(notification, batch, now):
    left = notification.created_at + EXPIRES - now
    message = push.message(notification, max(1, int(left.total_seconds())))
    try:
        tickets = push.post("send", [{**message, "to": [row.device.token for row in batch]}])
        results = [
            (row, ticket["id"] if ticket["status"] == "ok" else "", ticket)
            for row, ticket in zip(batch, tickets, strict=True)
        ]
    except push.ERRORS as error:
        reason = push.describe(error)
        if isinstance(error, HTTPError) and error.code == 400:
            # 잘못된 주소가 하나만 섞여도 묶음 전체를 거절하므로, 나눠 보내서 그 주소만 뺀다.
            if len(batch) > 1:
                middle = len(batch) // 2
                _send(notification, batch[:middle], now)
                _send(notification, batch[middle:], now)
            else:
                _finish(notification, failed=[(batch[0], reason)])
            return
        logger.warning("알림 %d대 보내기 실패, 다시 보냅니다: %s", len(batch), reason)
        _retry(batch)
        return

    sent, failed, again = [], [], []
    for row, ticket_id, ticket in results:
        if ticket_id:
            row.ticket, row.next_at = ticket_id, now + CHECK_AFTER
            sent.append(row)
        elif (reason := push.reason(ticket)) == TOO_FREQUENT:
            again.append(row)
        else:
            failed.append((row, reason))
    _retry(again)
    _finish(notification, sent, failed)


def check_next(now):
    """보낸 알림을 Apple이 받았는지 확인한다."""
    with transaction.atomic():
        due = list(
            Delivery.objects.exclude(ticket="")
            .filter(next_at__lte=now)
            .select_related("notification", "device")
            .select_for_update(of=["self"], skip_locked=True)
            .order_by("next_at")[:CHECK_BATCH]
        )
        if not due:
            return
        # 답을 받지 못하면 이때 다시 묻는다.
        Delivery.objects.filter(pk__in=[row.pk for row in due]).update(next_at=now + CHECK_AFTER)
    try:
        receipts = push.post("getReceipts", {"ids": [row.ticket for row in due]})
        failed = {}
        done = []
        for row in due:
            receipt = receipts.get(row.ticket)
            if receipt and receipt["status"] != "ok":
                failed.setdefault(row.notification, []).append((row, push.reason(receipt)))
            elif receipt or now >= row.notification.created_at + CHECK_UNTIL:
                done.append(row.pk)
    except push.ERRORS as error:
        logger.warning("알림 결과 확인 실패: %s", push.describe(error))
        # 계속 답이 없을 때 목록에 영원히 남지 않게 한다.
        old = [r.pk for r in due if now >= r.notification.created_at + CHECK_UNTIL]
        Delivery.objects.filter(pk__in=old).delete()
        return
    Delivery.objects.filter(pk__in=done).delete()
    for notification, rows in failed.items():
        _finish(notification, failed=rows, took_back=len(rows))


def _retry(batch):
    """5초, 10초, 20초, 40초, 1분으로 간격을 늘려 가며 다시 보낸다."""
    now = timezone.now()
    for row in batch:
        row.next_at = now + timedelta(seconds=min(60, 5 * 2 ** min(row.attempts - 1, 4)))
    Delivery.objects.bulk_update(batch, ["next_at"])


def _finish(notification, sent=(), failed=(), took_back=0):
    """결과를 발송 기록에 더한다. took_back은 보냈다고 셌지만 Apple이 거절한 수."""
    with transaction.atomic():
        Delivery.objects.bulk_update(sent, ["ticket", "next_at"])
        Delivery.objects.filter(pk__in=[row.pk for row, _ in failed]).delete()
        # 앱을 지웠거나 알림을 끈 휴대폰이다. Apple은 더 보내지 말라고 한다.
        gone = [row.device_id for row, reason in failed if reason == push.GONE]
        Device.objects.filter(pk__in=gone).delete()
        record = Notification.objects.select_for_update().get(pk=notification.pk)
        record.delivered += len(sent) - took_back
        reasons = Counter(record.failures)
        reasons.update(reason for _, reason in failed)
        record.failures = dict(reasons)
        record.error = push.summarize(reasons)
        if sent and not record.sent_at:
            record.sent_at = timezone.now()
        record.save(update_fields=["delivered", "failures", "error", "sent_at"])
    RESULTS.labels(notification.source, "sent").inc(len(sent))
    RESULTS.labels(notification.source, "failed").inc(len(failed))
