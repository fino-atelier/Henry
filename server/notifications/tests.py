from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from alerts.management.commands.watch_alerts import notify
from alerts.models import EarthquakeReport, TsunamiReport, WarningReport
from alerts.zones import ZONES, Zone

from . import auto, push
from .actions import EARTHQUAKE_ACTION, TSUNAMI_ACTION, WARNING_ACTIONS, for_warning
from .models import AutoSend, Delivery, Device, Notification, Source
from .wording import TEMPLATES, write

Action, Level = WarningReport.Action, WarningReport.Level
Trigger = Notification.Trigger
ZONE, OTHER_ZONE = [zone for zone in ZONES.values() if zone.regions][:2]


def device(**more):
    return Device.objects.create(token=str(uuid4()), **more)


class AutoTests(TestCase):
    def setUp(self):
        self.now = timezone.now()

    def ago(self, minutes):
        return self.now - timedelta(minutes=minutes)

    def warning(self, zone=ZONE, minutes=5, **more):
        values = {
            "zone": zone.code,
            "zone_name": zone.name,
            "kind": WarningReport.Kind.COLD_WAVE,
            "level": Level.ADVISORY,
            "action": Action.ISSUED,
            "issued_at": self.ago(minutes),
            "number": 1,
            "starts_at": self.ago(minutes),
        }
        return WarningReport.objects.create(**{**values, **more})

    def quake(self, magnitude=3.4, issued=4, **more):
        values = {
            "type": EarthquakeReport.Type.DOMESTIC,
            "issued_at": self.ago(issued),
            "number": 1,
            "occurred_at": self.ago(5),
            "latitude": 35.77,
            "longitude": 129.19,
            "place": "경북 경주시",
            "magnitude": magnitude,
        }
        return EarthquakeReport.objects.create(**{**values, **more})

    def tsunami(self, **more):
        values = {
            "type": TsunamiReport.Type.WARNING,
            "issued_at": self.ago(3),
            "number": 1,
            "area": "강원(속초, 고성)",
            "starts_at": self.ago(3),
            "occurred_at": self.ago(9),
        }
        return TsunamiReport.objects.create(**{**values, **more})

    def create(self, source):
        return auto.create(source, self.now)

    def test_warning_goes_once_to_its_regions(self):
        inside = device(region=ZONE.regions[0])
        device(region=ZONE.regions[0], warnings=False)
        device(region="")
        device(region="KR-0")
        self.warning()
        self.assertEqual(self.create(Source.WARNINGS), 1)
        self.assertEqual(self.create(Source.WARNINGS), 0)
        notification = Notification.objects.get()
        self.assertEqual(notification.title, "한파주의보")
        self.assertIn("지금 발효 중", notification.body)
        self.assertIn("따뜻하게 입으세요", notification.body)
        self.assertEqual(list(notification.devices()), [inside])
        self.assertEqual(notification.recipients, 1)
        self.assertEqual(Delivery.objects.get().device, inside)

    def test_warning_groups_zones_and_adds_only_late_ones(self):
        self.warning()
        self.create(Source.WARNINGS)
        self.warning(OTHER_ZONE)
        self.assertEqual(self.create(Source.WARNINGS), 1)
        late, first = Notification.objects.all()
        self.assertEqual(set(first.regions), set(ZONE.regions))
        self.assertEqual(set(late.regions), set(OTHER_ZONE.regions) - set(ZONE.regions))

    def test_ignores_warnings_that_need_no_notification(self):
        self.warning(minutes=31)
        self.warning(OTHER_ZONE, cancelled=True)
        self.warning(OTHER_ZONE, number=2, action=Action.EXTENDED)
        self.warning(Zone("L9999999", "모르는 구역", ("KR-1111000000",)), number=3)
        self.assertEqual(self.create(Source.WARNINGS), 0)

    def test_upcoming_warning_tells_when_it_starts(self):
        self.warning(level=Level.WARNING, starts_at=self.now + timedelta(hours=3))
        self.create(Source.WARNINGS)
        notification = Notification.objects.get()
        self.assertEqual(notification.title, "한파경보")
        self.assertIn("부터 발효돼요", notification.body)

    def test_earthquake_respects_magnitude(self):
        two, three = device(min_magnitude=2), device(min_magnitude=3)
        device(min_magnitude=4)
        device(min_magnitude=2, earthquakes=False)
        self.quake()
        self.assertEqual(self.create(Source.EARTHQUAKES), 1)
        self.assertCountEqual(Notification.objects.get().devices(), [two, three])

    def test_revised_earthquake_goes_only_to_those_not_told(self):
        device(min_magnitude=3)
        four = device(min_magnitude=4)
        self.quake(3.4, type=EarthquakeReport.Type.FLASH)
        self.create(Source.EARTHQUAKES)
        self.quake(3.6, issued=3)
        self.assertEqual(self.create(Source.EARTHQUAKES), 0)
        self.quake(4.1, issued=2)
        self.assertEqual(self.create(Source.EARTHQUAKES), 1)
        self.assertEqual(list(Notification.objects.first().devices()), [four])

    def test_unknown_magnitude_goes_to_everyone_once(self):
        device(min_magnitude=5)
        self.quake(None, type=EarthquakeReport.Type.ON_SITE)
        self.create(Source.EARTHQUAKES)
        self.assertEqual(Notification.objects.get().recipients, 1)
        self.quake(5.2, issued=2)
        self.assertEqual(self.create(Source.EARTHQUAKES), 0)

    def test_ignores_small_old_and_overseas_earthquakes(self):
        self.quake(1.9)
        self.quake(4, number=2, occurred_at=self.ago(31))
        self.quake(7, number=3, latitude=10, type=EarthquakeReport.Type.OVERSEAS)
        self.assertEqual(self.create(Source.EARTHQUAKES), 0)

    def test_tsunami_goes_to_everyone_and_tells_when_lifted(self):
        device(min_magnitude=5)
        device(tsunamis=False)
        self.tsunami()
        self.create(Source.TSUNAMIS)
        notification = Notification.objects.get()
        self.assertEqual((notification.title, notification.recipients), ("지진해일경보", 1))
        self.assertIn("강원(속초, 고성)", notification.body)
        self.tsunami(type=TsunamiReport.Type.LIFTED, issued_at=self.ago(1))
        self.assertEqual(self.create(Source.TSUNAMIS), 1)
        self.assertEqual(Notification.objects.first().title, "지진해일 해제")

    def test_long_text_is_cut_after_the_action(self):
        self.tsunami(area="나" * 2000, remarks="가" * 2000)
        self.create(Source.TSUNAMIS)
        body = Notification.objects.get().body
        self.assertEqual(len(body), 300)
        self.assertIn(TSUNAMI_ACTION, body)

    def test_can_be_turned_off_for_each_source(self):
        AutoSend.objects.filter(source=Source.EARTHQUAKES).update(enabled=False)
        self.quake()
        self.tsunami()
        self.assertEqual(self.create(Source.EARTHQUAKES), 0)
        self.assertEqual(self.create(Source.TSUNAMIS), 1)

    def test_problem_does_not_stop_the_checks(self):
        with (
            patch.object(auto, "create", side_effect=KeyError("x")),
            self.assertLogs(level="ERROR"),
        ):
            notify(Source.EARTHQUAKES)


class WordingTests(SimpleTestCase):
    def test_every_template_fits_and_uses_a_real_kind(self):
        for name, template in TEMPLATES.items():
            with self.subTest(name):
                self.assertLessEqual(len(template.title), 50)
                self.assertLessEqual(len(" ".join(template.body)), 300)
                self.assertIn(template.source, ["", *Source.values])

    def test_every_warning_has_an_action(self):
        self.assertEqual(set(WARNING_ACTIONS), set(WarningReport.Kind))
        kind = WarningReport.Kind.HEAT_WAVE
        self.assertIn("지금 바로", for_warning(kind, Level.SEVERE))
        self.assertNotIn("지금 바로", for_warning(kind, Level.WARNING))

    def test_drops_sentences_without_a_value(self):
        values = {"규모": "3.4", "발생_시각": "12월 31일 14:03", "위치": "경북 경주시 지역"}
        text = write("earthquake", **values, 진도="")
        self.assertEqual(text["title"], "규모 3.4 지진")
        self.assertEqual(
            text["body"], f"12월 31일 14:03 경북 경주시 지역에서 지진이 났어요. {EARTHQUAKE_ACTION}"
        )
        text = write("earthquake_flash", **values, 진도="최대진도 [위치]")
        self.assertTrue(text["body"].endswith("바뀔 수 있어요. 최대진도 [위치]"))


class AdminTests(TestCase):
    url = "/admin/notifications/notification/add/"

    def setUp(self):
        self.user = get_user_model().objects.create_superuser("tester")
        self.client.force_login(self.user)
        self.data = {
            "template": "warning",
            "source": Source.WARNINGS,
            "title": "대설경보",
            "body": "눈이 많이 와요",
            "regions": ["KR-1111000000"],
            "key": str(uuid4()),
        }

    def post(self, step, **more):
        return self.client.post(self.url, {**self.data, "step": step, **more})

    def test_shows_count_before_sending(self):
        device(region="KR-1111000000")
        device(region="KR-1114000000")
        response = self.post("preview")
        self.assertContains(response, "1대에 보내기")
        self.assertFalse(Notification.objects.exists())
        response = self.post("preview", regions=["all:서울특별시"])
        self.assertContains(response, "2대에 보내기")
        self.assertEqual(response.context["preview_area"], "서울특별시 전체")

    def test_tells_whether_it_breaks_through_focus(self):
        quake = {"template": "free", "source": Source.EARTHQUAKES, "magnitude": 3}
        self.assertContains(self.post("preview", **quake, alarm="on"), "이때도 바로 보여줌")
        self.assertContains(self.post("preview", **quake), "경보음이 꺼져 있음")
        self.assertContains(self.post("preview", alarm="on"), "지진과 지진해일만 보여줌")

    def test_sends_once_even_if_pressed_twice(self):
        phone = device(region="KR-1111000000")
        device(region="KR-1114000000")
        for text in ("1대에 보내기 시작했습니다", "이미 보낸 알림이라"):
            response = self.post("send", alarm="on")
            self.assertContains(self.client.get(response.url), text)
            notification = Notification.objects.get()
            self.assertEqual(
                response.url, f"/admin/notifications/notification/{notification.pk}/change/"
            )
        self.assertEqual(notification.trigger, Trigger.MANUAL)
        self.assertEqual(notification.created_by, self.user)
        self.assertEqual(notification.regions, ["KR-1111000000"])
        self.assertTrue(notification.alarm)
        # 보내는 일은 watch_alerts가 하므로 대기 목록에만 넣는다.
        self.assertEqual(Delivery.objects.get().device, phone)
        self.assertContains(self.client.get("/admin/notifications/notification/"), "1대 보내는 중")

    def test_tells_when_nobody_receives(self):
        response = self.post("send")
        self.assertContains(self.client.get(response.url), "받을 휴대폰이 없어")

    def test_test_goes_only_to_testers(self):
        tester = device(is_tester=True, warnings=False)
        device(region="KR-1111000000")
        tickets = [{"status": "ok", "id": "1"}]
        with (
            patch.object(push.time, "sleep"),
            patch.object(push, "post", side_effect=[tickets, {"1": {"status": "ok"}}]) as post,
        ):
            self.assertContains(self.post("test"), "1대에 시험 알림을 보냈습니다.")
        self.assertEqual(post.call_args_list[0].args[1][0]["to"], (tester.token,))
        notification = Notification.objects.get()
        self.assertEqual(notification.trigger, Trigger.TEST)
        self.assertEqual(list(notification.devices()), [tester])

    def test_test_explains_problems(self):
        self.assertContains(self.post("test"), "시험용 휴대폰이 없습니다")
        device(is_tester=True)
        with patch.object(push, "post", side_effect=TimeoutError):
            self.assertContains(self.post("test"), "보내지 못했습니다. TimeoutError 1대")

    def test_includes_regions_hidden_from_the_list(self):
        device(region="KR-3611000000")
        self.assertContains(self.post("preview", regions=["all:세종특별자치시"]), "1대에 보내기")

    def test_asks_for_exactly_one_kind_of_area(self):
        for more in ({"regions": []}, {"nationwide": "on"}, {"regions": ["KR-0"]}):
            with self.subTest(more):
                response = self.post("send", **more)
                self.assertIn("regions", response.context["form"].errors)
        self.assertFalse(Notification.objects.exists())

    def test_earthquake_needs_a_magnitude(self):
        for magnitude in ("", "nan", "11"):
            response = self.post(
                "send", template="earthquake", source=Source.EARTHQUAKES, magnitude=magnitude
            )
            self.assertIn("magnitude", response.context["form"].errors)

    def test_refuses_blanks_and_wrong_kind(self):
        response = self.post("send", title="[특보]", body="[발효 시각]부터 [참고]")
        errors = response.context["form"].errors
        self.assertEqual(errors["title"], ["빈칸을 채우세요: [특보]"])
        self.assertEqual(errors["body"], ["빈칸을 채우세요: [발효 시각]"])
        response = self.post("send", template="tsunami")
        self.assertIn("source", response.context["form"].errors)
        response = self.post("send", template="")
        self.assertIn("template", response.context["form"].errors)
        self.assertFalse(Notification.objects.exists())

    def test_unknown_magnitude_goes_to_everyone(self):
        device(min_magnitude=5)
        response = self.post(
            "preview",
            template="earthquake_unknown",
            source=Source.EARTHQUAKES,
            regions=[],
            nationwide="on",
        )
        self.assertContains(response, "1대에 보내기")

    def test_general_templates_fit_every_kind(self):
        for template in ("correction", "free"):
            self.assertContains(self.post("preview", template=template), "0대에 보내기")

    def test_escapes_what_was_typed(self):
        response = self.post("preview", title='"><script>x')
        self.assertNotContains(response, "<script>x")

    def test_needs_permission_to_send(self):
        viewer = get_user_model().objects.create_user("viewer", is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename="view_notification"))
        self.client.force_login(viewer)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.post("send").status_code, 403)
        self.assertNotContains(self.client.get("/admin/"), self.url)

    def test_every_page_opens(self):
        self.post("send")
        phone = device(region="KR-1111000000")
        for path in (
            "notification/",
            "notification/add/",
            f"notification/{Notification.objects.get().pk}/change/",
            "autosend/",
            "device/",
            f"device/{phone.pk}/change/",
        ):
            with self.subTest(path):
                response = self.client.get(f"/admin/notifications/{path}")
                self.assertEqual(response.status_code, 200)
                self.assertNotContains(response, phone.token)

    def test_home_tells_when_auto_send_is_off(self):
        self.assertNotContains(self.client.get("/admin/"), "자동 발송이 꺼져 있습니다")
        AutoSend.objects.filter(source=Source.TSUNAMIS).update(enabled=False)
        self.assertContains(self.client.get("/admin/"), "지진해일 자동 발송이 꺼져 있습니다")
