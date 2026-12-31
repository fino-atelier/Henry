import json
from datetime import datetime, timedelta
from io import BytesIO
from unittest.mock import patch
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from django.contrib.auth import get_user_model
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from . import kma_earthquakes
from .kma_warnings import KST
from .management.commands.watch_alerts import get_intervals, run_check
from .models import EarthquakeReport, SourceCheck, TsunamiReport

Source = SourceCheck.Source


def stamp(time, seconds=False):
    return int(f"{time.astimezone(KST):{'%Y%m%d%H%M%S' if seconds else '%Y%m%d%H%M'}}")


def quake(occurred, issued, number=1, type=3, **more):  # noqa: A002
    """기상청이 보내는 모양 그대로. 빈 값은 빈 글자로 온다."""
    return {
        "cnt": 1,
        "fcTp": type,
        "inT": "최대진도Ⅲ",
        "lat": 35.77,
        "lon": 129.19,
        "loc": "경북 경주시 남남서쪽 8km 지역",
        "mt": 3.4,
        "rem": "지진피해 없을 것으로 예상됨\n안전에 유의",
        "stnId": 108,
        "tmEqk": stamp(occurred, seconds=True),
        "tmFc": stamp(issued),
        "tmSeq": number,
        "dep": "",
        **more,
    }


def tsunami(issued, type, reg, **more):  # noqa: A002
    return {
        "ann": "지진해일 발생 가능성",
        "cnt": 0,
        "fcTp": type,
        "lat": 38.1,
        "lon": 137.2,
        "loc": "일본 노토반도",
        "mt": 7.6,
        "reg": reg,
        "rem": "안전한 곳으로 대피하시기 바랍니다.",
        "tmEf": stamp(issued),
        "tmEqk": stamp(issued),
        "tmFc": stamp(issued),
        **more,
    }


class EarthquakeTests(TestCase):
    def setUp(self):
        self.now = timezone.now()
        self.items = []
        self.queries = []
        self.error = None
        patcher = patch("config.data_go_kr.urlopen", self.reply)
        patcher.start()
        self.addCleanup(patcher.stop)

    def reply(self, url, timeout):
        self.queries.append(parse_qs(urlsplit(url).query))
        if self.error:
            raise self.error
        header = {"resultCode": "00" if self.items else "03"}
        body = {"items": {"item": self.items}, "totalCount": len(self.items)}
        return BytesIO(json.dumps({"response": {"header": header, "body": body}}).encode())

    def ago(self, **delta):
        return self.now - timedelta(**delta)

    def get(self):
        return self.client.get("/v1/earthquakes").json()

    def test_saves_once_and_updates_changed_content(self):
        self.items = [quake(self.ago(minutes=5), self.ago(minutes=3))]
        self.assertEqual(kma_earthquakes.check_earthquakes(self.now), 1)
        self.assertEqual(kma_earthquakes.check_earthquakes(self.now), 0)
        self.items[0]["mt"] = 3.5
        self.assertEqual(kma_earthquakes.check_earthquakes(self.now), 0)
        report = EarthquakeReport.objects.get()
        self.assertEqual((report.magnitude, report.depth), (3.5, None))
        self.assertEqual(report.remarks, "지진피해 없을 것으로 예상됨 안전에 유의")

    def test_asks_only_for_the_days_kma_keeps(self):
        kma_earthquakes.check_earthquakes(datetime(2027, 1, 1, 0, 0, 5, tzinfo=KST))
        self.assertEqual(self.queries[0]["fromTmFc"], ["20261230"])
        self.assertEqual(self.queries[0]["toTmFc"], ["20270101"])

    def test_shows_the_latest_report_of_each_domestic_quake(self):
        first, second = self.ago(minutes=30), self.ago(minutes=10)
        self.items = [
            quake(first, first, 1, type=14, mt=4.0, lat=35.9),
            quake(first + timedelta(seconds=2), self.ago(minutes=26), 2),
            quake(second, self.ago(minutes=9), 3, type=11, mt=""),
            quake(self.ago(minutes=20), self.ago(minutes=5), 4, type=2),
            quake(self.ago(hours=25), self.ago(hours=25), 5),
        ]
        kma_earthquakes.check_earthquakes(self.now)
        found = self.get()["earthquakes"]
        self.assertEqual(
            [(item["magnitude"], item["preliminary"]) for item in found],
            [(None, True), (3.4, False)],
        )

    def test_unreadable_report_does_not_hide_the_others(self):
        good = quake(self.ago(minutes=5), self.ago(minutes=3))
        self.items = [{**good, "fcTp": 77}, {**good, "tmEqk": "?", "tmSeq": 2}, good]
        with self.assertLogs("alerts.kma_earthquakes", "ERROR") as logs:
            self.assertEqual(kma_earthquakes.check_earthquakes(self.now), 1)
        self.assertEqual(len(logs.output), 2)

    def test_tsunami_stays_until_lifted_in_that_area(self):
        self.items = [
            tsunami(self.ago(hours=3), 1, "강원(속초, 고성), 경북북부"),
            tsunami(self.ago(hours=2), 2, "경북북부"),
        ]
        kma_earthquakes.check_tsunamis(self.now)
        self.assertEqual(
            [(item["label"], item["areas"]) for item in self.get()["tsunamis"]],
            [("지진해일경보", ["경북북부"]), ("지진해일주의보", ["강원(속초, 고성)"])],
        )
        self.items.append(tsunami(self.ago(hours=1), 3, "경북북부"))
        kma_earthquakes.check_tsunamis(self.now)
        self.assertEqual([item["level"] for item in self.get()["tsunamis"]], [1])
        # 지역을 적지 않은 해제는 모두 해제한 것이다.
        self.items.append(tsunami(self.ago(minutes=1), 3, ""))
        kma_earthquakes.check_tsunamis(self.now)
        self.assertEqual(self.get()["tsunamis"], [])
        self.assertEqual(TsunamiReport.objects.count(), 4)

    @override_settings(DATA_GO_KR_KEY="fake-key")
    def test_tells_when_it_could_not_check(self):
        self.assertEqual((self.get()["late"], self.get()["checkedAt"]), (True, None))
        run_check(Source.EARTHQUAKES)
        self.assertTrue(self.get()["late"])
        run_check(Source.TSUNAMIS)
        self.assertFalse(self.get()["late"])
        SourceCheck.objects.filter(source=Source.EARTHQUAKES).update(
            interval=15, checked_at=self.ago(minutes=3)
        )
        self.assertTrue(self.get()["late"])
        self.error = URLError("down")
        with self.assertLogs("alerts.management.commands.watch_alerts", "WARNING") as logs:
            run_check(Source.EARTHQUAKES)
        self.assertNotIn("fake-key", "".join(logs.output))
        self.assertTrue(self.get()["late"])

    def test_admin_shows_tsunami_and_quake_count(self):
        self.items = [quake(self.ago(minutes=5), self.ago(minutes=3))]
        kma_earthquakes.check_earthquakes(self.now)
        self.items = [tsunami(self.ago(hours=1), 2, "<b>동해안</b>")]
        kma_earthquakes.check_tsunamis(self.now)
        self.client.force_login(get_user_model().objects.create_superuser("tester"))
        response = self.client.get("/admin/")
        self.assertEqual(len(response.context["earthquakes"]), 1)
        self.assertContains(response, "지진해일경보 발효 중")
        self.assertNotContains(response, "<b>동해안")


class IntervalTests(SimpleTestCase):
    def test_off_unless_set(self):
        self.assertEqual(
            get_intervals(0), {Source.EARTHQUAKES: 0, Source.TSUNAMIS: 0, Source.WARNINGS: 60}
        )
        self.assertEqual(get_intervals(15)[Source.TSUNAMIS], 60)

    def test_refuses_to_exceed_the_daily_limit(self):
        for seconds in (5, -1):
            with self.subTest(seconds), self.assertRaises(CommandError):
                get_intervals(seconds)
