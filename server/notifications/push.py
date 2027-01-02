"""Expo 푸시 서비스로 알림을 보낸다. Expo가 Apple과 Google에 나눠 전달한다."""

import json
import logging
import time
from collections import Counter
from itertools import batched
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from django.utils import timezone

from .models import Device

logger = logging.getLogger(__name__)

BASE_URL = "https://exp.host/--/api/v2/push/"
TIMEOUT_SECONDS = 10
# Expo가 한 번에 받는 수
BATCH = 100
# 휴대폰이 꺼져 있어도 이 시간이 지나면 전달하지 않는다. 지난 경보가 늦게 울리지 않게 한다.
EXPIRES_SECONDS = 60 * 60
# 앱에 들어 있는 소리(mobile/app.json)
ALARM_SOUND = "warning.wav"
GONE = "DeviceNotRegistered"
ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError)


def message(notification, seconds=EXPIRES_SECONDS):
    return {
        "title": notification.title,
        "body": notification.body,
        "sound": ALARM_SOUND if notification.alarm else "default",
        "interruptionLevel": "time-sensitive" if notification.breaks_focus else "active",
        "priority": "high",
        "ttl": seconds,
        # 같은 알림이 두 번 가도 휴대폰에는 하나만 남는다.
        "collapseId": f"henry-{notification.pk}",
    }


def send(notification):
    """시험 발송. 바로 보내고 결과를 기록한다. 실패해도 오류를 던지지 않는다."""
    content = message(notification)
    receipts, failures = {}, []
    addresses = notification.devices().values_list("token", flat=True)
    for tokens in batched(addresses, BATCH, strict=False):
        try:
            tickets = post("send", [{**content, "to": tokens}])
            results = list(zip(tokens, tickets, strict=True))
        except ERRORS as error:
            failures += [describe(error)] * len(tokens)
            continue
        for token, ticket in results:
            if ticket["status"] == "ok":
                receipts[ticket["id"]] = token
            else:
                failures.append(_reject(token, ticket))
    notification.delivered = len(receipts)
    notification.error = summarize(failures)
    if receipts:
        notification.sent_at = timezone.now()
    notification.save(update_fields=["delivered", "error", "sent_at"])
    return receipts


def confirm(notification, receipts, attempts=4, wait=1):
    """Apple이 받았는지 잠깐 기다려 확인한다. 몇 대뿐인 시험 발송에만 쓴다."""
    waiting, failures = dict(receipts), []
    for _ in range(attempts):
        if not waiting:
            break
        time.sleep(wait)
        try:
            results = post("getReceipts", {"ids": list(waiting)})
            for id in waiting.keys() & results.keys():
                token = waiting.pop(id)
                if results[id]["status"] != "ok":
                    failures.append(_reject(token, results[id]))
        except ERRORS as error:
            # 보내기는 이미 끝났으므로 확인만 그만둔다.
            logger.warning("알림 결과 확인 실패: %s", describe(error))
            break
    if failures:
        notification.delivered -= len(failures)
        notification.error = summarize(failures)
        notification.save(update_fields=["delivered", "error"])
    return len(waiting)


def post(path, body):
    request = Request(  # noqa: S310
        BASE_URL + path,
        json.dumps(body).encode(),
        {"Content-Type": "application/json", "Accept": "application/json"},
    )
    with urlopen(request, timeout=TIMEOUT_SECONDS) as reply:  # noqa: S310
        return json.load(reply)["data"]


def reason(result):
    # message에는 알림용 주소가 들어 있어 정해진 오류 이름만 남긴다.
    return str((result.get("details") or {}).get("error") or "알 수 없는 오류")[:50]


def _reject(token, result):
    error = reason(result)
    if error == GONE:
        # 앱을 지웠거나 알림을 끈 휴대폰이다. Apple은 더 보내지 말라고 한다.
        Device.objects.filter(token=token).delete()
    return error


def describe(error):
    return f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__


def summarize(failures):
    return ", ".join(f"{name} {count}대" for name, count in Counter(failures).items())[:200]
