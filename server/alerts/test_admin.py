from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase
from django.utils import timezone

from . import kma_warnings, warning_map
from .models import SourceCheck, WarningReport
from .zones import ZONES

Kind, Level, Action = WarningReport.Kind, WarningReport.Level, WarningReport.Action


class DashboardTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.user = get_user_model().objects.create_superuser("tester")
        self.client.force_login(self.user)

    def report(self, zone, level=Level.ADVISORY, starts=-1, **more):
        return WarningReport.objects.create(
            zone=zone,
            zone_name=f"구역 {zone}",
            kind=Kind.COLD_WAVE,
            level=level,
            action=Action.ISSUED,
            issued_at=self.now - timedelta(hours=2),
            number=1,
            starts_at=self.now + timedelta(hours=starts),
            **more,
        )

    def checked(self, minutes):
        SourceCheck.objects.create(
            source=kma_warnings.SOURCE, checked_at=self.now - timedelta(minutes=minutes)
        )

    def summary(self):
        response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 200)
        return response.context["warnings"]

    def test_counts_current_and_upcoming_separately(self):
        self.report("A")
        self.report("B", Level.WARNING)
        self.report("C", Level.SEVERE)
        self.report("D", starts=3)
        self.report("E", cancelled=True)
        self.checked(1)
        summary = self.summary()
        self.assertEqual(
            (summary["warnings"], summary["advisories"], summary["upcoming"]), (2, 1, 1)
        )
        self.assertEqual(
            summary["kinds"],
            [{"kind": "cold_wave", "warnings": 2, "advisories": 1, "label": "한파"}],
        )

    def test_card_links_show_the_same_reports(self):
        self.report("A")
        self.report("B", Level.WARNING)
        self.report("C", Level.SEVERE)
        self.report("D", starts=3)
        url = "/admin/alerts/warningreport/"
        for query, count in (
            ("state=in_force&level__gte=2", 2),
            ("state=in_force&level__exact=1", 1),
            ("state=upcoming", 1),
            ("state=in_force&kind__exact=cold_wave", 3),
        ):
            with self.subTest(query):
                self.assertContains(self.client.get("/admin/"), query.replace("&", "&amp;"))
                response = self.client.get(f"{url}?{query}")
                self.assertEqual(response.context["cl"].result_count, count)

    def states(self):
        return [check["state"] for check in self.client.get("/admin/").context["checks"]]

    def test_says_when_checks_are_late_or_turned_off(self):
        self.assertEqual(self.states(), ["late"] * 3)
        self.checked(1)
        SourceCheck.objects.create(source=SourceCheck.Source.EARTHQUAKES, interval=0)
        SourceCheck.objects.create(
            source=SourceCheck.Source.TSUNAMIS, checked_at=self.now - timedelta(minutes=6)
        )
        self.assertEqual(self.states(), ["ok", "off", "late"])
        response = self.client.get("/admin/")
        self.assertContains(response, "지진해일 확인이 늦어지고 있습니다")
        self.assertNotContains(response, "기상특보 확인이 늦어지고 있습니다")
        self.assertContains(response, "이 서버에서는 꺼짐")

    def test_hides_what_the_user_may_not_see(self):
        self.client.force_login(get_user_model().objects.create_user("limited", is_staff=True))
        response = self.client.get("/admin/")
        self.assertNotIn("warnings", response.context)
        self.assertNotContains(response, "/admin/alerts/")
        self.assertNotContains(response, "/admin/accounts/user/")

    def test_shows_menu_for_given_permission(self):
        user = get_user_model().objects.create_user("viewer", is_staff=True)
        user.user_permissions.add(Permission.objects.get(codename="view_warningreport"))
        self.client.force_login(user)
        response = self.client.get("/admin/")
        self.assertContains(response, "/admin/alerts/warningreport/")
        self.assertNotContains(response, "/admin/alerts/sourcecheck/")

    def test_every_page_opens(self):
        report = self.report("A", Level.WARNING, cancelled=True)
        self.checked(1)
        for path in (
            "alerts/warningreport/",
            f"alerts/warningreport/{report.pk}/change/",
            "alerts/sourcecheck/",
            "alerts/earthquakereport/",
            "alerts/tsunamireport/",
            "accounts/user/",
            "accounts/user/add/",
            f"accounts/user/{self.user.pk}/change/",
            f"accounts/user/{self.user.pk}/password/",
            "auth/group/",
            "auth/group/add/",
            "password_change/",
        ):
            with self.subTest(path):
                self.assertEqual(self.client.get(f"/admin/{path}").status_code, 200)

    def test_translates_the_design_package(self):
        self.client.logout()
        self.assertContains(self.client.get("/admin/login/"), "다시 오신 것을 환영합니다")


class WarningMapTests(TestCase):
    def setUp(self):
        self.now = timezone.now()

    def report(self, zone="L1013730", kind=Kind.DRY, level=Level.ADVISORY, issued=-10, **more):
        return WarningReport.objects.create(
            zone=zone,
            zone_name=ZONES[zone].name,
            kind=kind,
            level=level,
            issued_at=self.hours(issued),
            number=1,
            **{"action": Action.ISSUED, "starts_at": self.hours(issued), **more},
        )

    def lift(self, hours, **more):
        return self.report(
            issued=hours, action=Action.LIFTED, starts_at=None, ends_at=self.hours(hours), **more
        )

    def hours(self, hours):
        return self.now + timedelta(hours=hours)

    def zone(self, code="L1013730", kind=None):
        built = warning_map.build(self.now, kind)
        return next(zone for zone in built["zones"] if zone["code"] == code)

    def test_every_zone_has_a_shape(self):
        self.assertEqual(set(warning_map.SHAPES["zones"]), set(ZONES))
        self.assertTrue(all(warning_map.SHAPES["zones"].values()))

    def test_paints_the_strongest_and_overlays_the_upcoming(self):
        self.report()
        self.report(kind=Kind.STRONG_WIND, level=Level.WARNING)
        self.report(kind=Kind.COLD_WAVE, starts_at=self.hours(3))
        zone = self.zone()
        self.assertEqual((zone["fill"], zone["upcoming"]), ("warning", True))
        self.assertEqual(len(zone["lines"]), 3)
        self.assertIn("발효 예정", zone["lines"][2])
        zone = self.zone(kind=Kind.DRY)
        self.assertEqual((zone["fill"], zone["upcoming"]), ("advisory", False))

    def test_shows_lifted_only_for_a_while(self):
        self.report()
        lifted = self.lift(-5)
        self.assertEqual(self.zone()["fill"], "lifted")
        WarningReport.objects.filter(pk=lifted.pk).update(ends_at=self.hours(-7))
        self.assertIsNone(self.zone()["fill"])

    def test_changed_level_is_not_lifted(self):
        self.report(level=Level.WARNING)
        self.lift(-1, level=Level.WARNING)
        self.report(issued=-1)
        self.assertEqual(self.zone()["fill"], "advisory")
        self.assertEqual(len(self.zone()["lines"]), 1)

    def test_ignores_unknown_kind_and_escapes_it(self):
        self.report()
        self.client.force_login(get_user_model().objects.create_superuser("tester"))
        response = self.client.get("/admin/", {"kind": '"><script>x'})
        self.assertIsNone(response.context["map"]["kind"])
        self.assertNotContains(response, "<script>x")
        self.assertContains(response, "?zone__exact=L1013730")
        link = self.client.get("/admin/alerts/warningreport/?zone__exact=L1013730")
        self.assertEqual(link.context["cl"].result_count, 1)
