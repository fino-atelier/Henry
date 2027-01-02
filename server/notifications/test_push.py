import json
from io import BytesIO
from unittest.mock import patch
from urllib.error import HTTPError

from django.test import TestCase

from . import push
from .models import Device, Notification, Source

TOKEN = "ExponentPushToken[abcdefghij-_0123456789]"  # noqa: S105


class DeviceApiTests(TestCase):
    def call(self, method="put", **more):
        data = {
            "token": TOKEN,
            "region": "KR-1111000000",
            "warnings": True,
            "earthquakes": False,
            "tsunamis": True,
            "minMagnitude": 4,
            **more,
        }
        return getattr(self.client, method)("/v1/device", data, content_type="application/json")

    def test_registers_and_updates_one_device(self):
        self.assertEqual(self.call().status_code, 204)
        Device.objects.update(is_tester=True)
        self.assertEqual(self.call(region="", warnings=False).status_code, 204)
        device = Device.objects.get()
        self.assertEqual((device.region, device.warnings, device.earthquakes), ("", False, False))
        self.assertEqual((device.min_magnitude, device.is_tester), (4, True))

    def test_app_cannot_choose_to_be_a_tester(self):
        self.call(is_tester=True, isTester=True)
        self.assertFalse(Device.objects.get().is_tester)

    def test_removes_device(self):
        self.call()
        for _ in range(2):
            self.assertEqual(self.call("delete").status_code, 204)
        self.assertFalse(Device.objects.exists())

    def test_refuses_wrong_values(self):
        for more in (
            {"token": "abc"},
            {"token": TOKEN + "\n"},
            {"token": None},
            {"token": f"ExponentPushToken[{'a' * 101}]"},
            {"region": "KR-0"},
            {"region": None},
            {"region": ["KR-1111000000"]},
            {"warnings": 1},
            {"tsunamis": None},
            {"minMagnitude": 1},
            {"minMagnitude": 3.0},
            {"minMagnitude": True},
            {"more": "가" * 1000},
        ):
            with self.subTest(more):
                self.assertEqual(self.call(**more).status_code, 400)
        for body in (b"", b"[]", b"\xff", b"[" * 900):
            with self.subTest(body):
                response = self.client.put("/v1/device", body, content_type="application/json")
                self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get("/v1/device").status_code, 405)
        self.assertFalse(Device.objects.exists())


class PushTests(TestCase):
    def setUp(self):
        for name in ("a", "b"):
            Device.objects.create(token=name, is_tester=True)
        Device.objects.create(token="c")  # noqa: S106
        self.test = Notification.objects.create(
            source=Source.WARNINGS, trigger=Notification.Trigger.TEST, title="제목", body="내용"
        )
        self.enterContext(patch.object(push.time, "sleep"))

    def replies(self, *replies):
        made = [r if isinstance(r, Exception) else BytesIO(json.dumps(r).encode()) for r in replies]
        return patch.object(push, "urlopen", side_effect=made)

    def test_sends_only_to_testers_with_the_right_sound(self):
        tickets = {"data": [{"status": "ok", "id": "1"}, {"status": "ok", "id": "2"}]}
        for alarm, sound in ((True, "warning.wav"), (False, "default")):
            self.test.alarm = alarm
            with self.replies(tickets) as urlopen:
                push.send(self.test)
            message = json.loads(urlopen.call_args.args[0].data)[0]
            self.assertCountEqual(message["to"], ["a", "b"])
            self.assertEqual((message["title"], message["sound"]), ("제목", sound))
        self.test.refresh_from_db()
        self.assertEqual((self.test.delivered, self.test.error), (2, ""))
        self.assertIsNotNone(self.test.sent_at)

    def test_only_urgent_alarms_break_through_focus(self):
        for source, alarm, level in (
            (Source.EARTHQUAKES, True, "time-sensitive"),
            (Source.TSUNAMIS, True, "time-sensitive"),
            (Source.TSUNAMIS, False, "active"),
            (Source.WARNINGS, True, "active"),
        ):
            self.test.source, self.test.alarm = source, alarm
            with self.subTest(source=source, alarm=alarm), self.replies({"data": []}) as urlopen:
                push.send(self.test)
                message = json.loads(urlopen.call_args.args[0].data)[0]
                self.assertEqual(message["interruptionLevel"], level)

    def test_forgets_devices_without_the_app(self):
        gone = {"status": "error", "message": "비밀", "details": {"error": "DeviceNotRegistered"}}
        with self.replies({"data": [{"status": "ok", "id": "1"}, gone]}):
            receipts = push.send(self.test)
        self.assertEqual((self.test.delivered, self.test.error), (1, "DeviceNotRegistered 1대"))
        with self.replies({"data": {}}, {"data": {"1": gone}}):
            self.assertEqual(push.confirm(self.test, receipts), 0)
        self.assertEqual(list(Device.objects.values_list("token", flat=True)), ["c"])
        self.assertEqual(self.test.delivered, 0)

    def test_records_failures_instead_of_raising(self):
        for reply, error in (
            (HTTPError("", 503, "", {}, None), "HTTP 503 2대"),
            (TimeoutError(), "TimeoutError 2대"),
            ({"data": []}, "ValueError 2대"),
            ({"errors": []}, "KeyError 2대"),
        ):
            with self.subTest(error), self.replies(reply):
                self.assertEqual(push.send(self.test), {})
                self.test.refresh_from_db()
                self.assertEqual(self.test.error, error)
                self.assertIsNone(self.test.sent_at)

    def test_tells_how_many_are_not_confirmed(self):
        with self.replies(*[{"data": {}}] * 4):
            self.assertEqual(push.confirm(self.test, {"1": "a"}), 1)
        with self.replies(TimeoutError()), self.assertLogs(level="WARNING"):
            self.assertEqual(push.confirm(self.test, {"1": "a"}), 1)
