from datetime import timedelta
from threading import Event
from unittest.mock import patch
from urllib.error import HTTPError

from django.test import TestCase
from django.utils import timezone

from . import delivery, push
from .models import Delivery, Device, Notification, Source

GONE = {"status": "error", "message": "비밀", "details": {"error": "DeviceNotRegistered"}}


def http_error(code):
    return HTTPError("", code, "", {}, None)


class DeliveryTests(TestCase):
    def setUp(self):
        self.now = timezone.now() + timedelta(seconds=1)
        for token in ("a", "b", "c"):
            Device.objects.create(token=token)
        self.notification = self.issue("one")

    def issue(self, event, source=Source.WARNINGS):
        return Notification.issue(
            event, source=source, trigger="auto", title="제목", body="내용", nationwide=True
        )[0]

    def expo(self, *replies):
        return patch.object(push, "post", side_effect=replies)

    def tokens(self, post):
        return [call.args[1][0]["to"] for call in post.call_args_list]

    def send(self, *replies, later=0):
        with self.expo(*replies) as post:
            delivery.send_next(self.now + timedelta(seconds=later))
        self.notification.refresh_from_db()
        return post

    def check(self, *replies, later=16 * 60):
        with self.expo(*replies) as post:
            delivery.check_next(self.now + timedelta(seconds=later))
        self.notification.refresh_from_db()
        return post

    def ok(self, *ids):
        return [{"status": "ok", "id": id} for id in ids]

    def test_sends_to_everyone_once(self):
        post = self.send(self.ok("1", "2", "3"))
        self.assertEqual(self.tokens(post), [["a", "b", "c"]])
        self.assertEqual((self.notification.delivered, self.notification.error), (3, ""))
        self.assertIsNotNone(self.notification.sent_at)
        self.send(later=3000).assert_not_called()

        self.check(later=60).assert_not_called()
        self.check({id: {"status": "ok"} for id in "123"})
        self.assertFalse(Delivery.objects.exists())
        self.assertEqual(self.notification.delivered, 3)

    def test_tries_again_later_with_the_same_id(self):
        for error in (http_error(503), http_error(429), TimeoutError()):
            Delivery.objects.update(next_at=self.now, attempts=0)
            with self.subTest(error), self.assertLogs(level="WARNING"):
                first = self.send(error)
            self.send().assert_not_called()
            row = Delivery.objects.first()
            self.assertGreater(row.next_at, timezone.now() + timedelta(seconds=3))
        again = self.send(self.ok("1", "2", "3"), later=10)
        ids = [post.call_args.args[1][0]["collapseId"] for post in (first, again)]
        self.assertEqual(ids[0], ids[1])
        self.assertEqual((self.notification.delivered, self.notification.error), (3, ""))

    def test_waits_longer_each_time(self):
        row = Delivery.objects.first()
        waits = []
        for row.attempts in (1, 2, 5, 100):
            delivery._retry([row])
            waits.append(round((row.next_at - timezone.now()).total_seconds()))
        self.assertEqual(waits, [5, 10, 60, 60])

    def test_continues_after_stopping_while_sending(self):
        with self.assertRaises(SystemExit):
            self.send(SystemExit())
        self.send(later=30).assert_not_called()
        self.send(self.ok("1", "2", "3"), later=61)
        self.assertEqual(self.notification.delivered, 3)

    def test_gives_up_after_an_hour(self):
        self.send(later=3601).assert_not_called()
        self.assertEqual(self.notification.error, "한 시간 안에 보내지 못함 3대")
        self.assertFalse(Delivery.objects.exists())

    def test_late_message_expires_at_the_same_time(self):
        post = self.send(self.ok("1", "2", "3"), later=3000)
        self.assertLessEqual(post.call_args.args[1][0]["ttl"], 600)

    def test_one_refused_address_does_not_block_others(self):
        def refuse(_, messages):
            if "b" in messages[0]["to"]:
                raise http_error(400)
            return self.ok(*messages[0]["to"])

        with patch.object(push, "post", side_effect=refuse):
            delivery.send_next(self.now)
        self.notification.refresh_from_db()
        self.assertEqual(
            (self.notification.delivered, self.notification.error), (2, "HTTP 400 1대")
        )
        self.assertEqual(Delivery.objects.filter(ticket="").count(), 0)

    def test_removes_devices_without_the_app(self):
        self.send([*self.ok("1", "2"), GONE])
        self.assertEqual((self.notification.delivered, self.notification.recipients), (2, 3))
        self.check({"1": {"status": "ok"}, "2": GONE})
        self.assertEqual(list(Device.objects.values_list("token", flat=True)), ["a"])
        self.assertEqual(self.notification.delivered, 1)
        self.assertEqual(self.notification.error, "DeviceNotRegistered 2대")
        self.assertFalse(Delivery.objects.exists())

    def test_only_busy_devices_are_tried_again(self):
        busy = {"status": "error", "details": {"error": "MessageRateExceeded"}}
        self.send([*self.ok("1", "2"), busy])
        post = self.send(self.ok("3"), later=10)
        self.assertEqual(self.tokens(post), [["c"]])
        self.assertEqual(self.notification.delivered, 3)

    def test_stops_asking_for_missing_results(self):
        self.send(self.ok("1", "2", "3"))
        self.check({})
        with self.assertLogs(level="WARNING"):
            self.check(TimeoutError(), later=40 * 60)
        self.assertEqual(Delivery.objects.count(), 3)
        self.check({}, later=3 * 3600 + 1)
        self.assertFalse(Delivery.objects.exists())
        self.assertEqual(self.notification.delivered, 3)

    def test_earthquakes_go_first(self):
        quake = self.issue("two", Source.EARTHQUAKES)
        post = self.send(self.ok("1", "2", "3"))
        self.assertEqual(post.call_args.args[1][0]["collapseId"], f"henry-{quake.pk}")

    def test_same_event_is_not_queued_again(self):
        self.issue("one")
        self.assertEqual(Delivery.objects.count(), 3)

    def test_problem_does_not_stop_sending(self):
        stop = Event()

        def wait(_):
            if post.call_count == 2:
                stop.set()

        with (
            patch.object(delivery, "close_old_connections"),
            patch.object(delivery, "send_next", side_effect=[KeyError("x"), False]) as post,
            patch.object(stop, "wait", side_effect=wait),
            self.assertLogs(level="ERROR"),
        ):
            delivery.run(stop)
        self.assertEqual(post.call_count, 2)
