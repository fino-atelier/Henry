import io
import json
from datetime import datetime, timedelta
from unittest.mock import patch
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from weather.regions import REGIONS

from . import kma_warnings
from .management.commands.watch_alerts import run_check
from .models import SourceCheck, WarningReport
from .zones import ZONES, ZONES_BY_REGION

FAKE_KEY = "fake-key"
PAJU = "KR-4148000000"
PAJU_SOUTH = "L1013730"
NOW = datetime(2026, 12, 31, 15, 0, tzinfo=kma_warnings.KST)


def item(command, tm_fc, zone=PAJU_SOUTH, kind=3, level=0, start=0, end=0, **more):
    """기상청이 보내는 모양 그대로. 숫자와 글자가 섞여 온다."""
    return {
        "areaCode": zone,
        "areaName": "기상청의 이름",
        "cancel": "0",
        "command": str(command),
        "tmFc": tm_fc,
        "tmSeq": tm_fc % 1_000_000 // 100,
        "warnVar": kind,
        "warnStress": level,
        "startTime": start,
        "endTime": end,
        "allEndTime": 0,
        **more,
    }


@override_settings(DATA_GO_KR_KEY=FAKE_KEY)
class WarningTests(TestCase):
    def setUp(self):
        self.items = []
        self.queries = []
        self.error = None
        patcher = patch("config.data_go_kr.urlopen", self.reply)
        patcher.start()
        self.addCleanup(patcher.stop)

    def reply(self, url, timeout):
        query = {name: values[0] for name, values in parse_qs(urlsplit(url).query).items()}
        self.queries.append(query)
        if self.error:
            raise self.error
        page, rows = int(query["pageNo"]), int(query["numOfRows"])
        items = self.items[(page - 1) * rows : page * rows]
        body = {"items": {"item": items}, "totalCount": len(self.items)}
        code = "00" if items else "03"
        reply = {"response": {"header": {"resultCode": code}, "body": body}}
        return io.BytesIO(json.dumps(reply).encode())

    def in_force(self, now=NOW):
        return [(report.zone, report.kind, report.level) for report in WarningReport.in_force(now)]

    def test_issued_then_lifted(self):
        self.items = [item(1, 202612301100, start=202612302100)]
        self.assertEqual(kma_warnings.check(NOW), 1)
        self.assertEqual(self.in_force(), [(PAJU_SOUTH, "cold_wave", 1)])

        self.items.append(item(2, 202612311400, end=202612311600))
        self.assertEqual(kma_warnings.check(NOW), 1)
        # 16시에 해제한다고 미리 발표했다.
        self.assertEqual(self.in_force(), [(PAJU_SOUTH, "cold_wave", 1)])
        self.assertEqual(self.in_force(NOW + timedelta(hours=1)), [])

    def test_upgrade_keeps_the_advisory_until_the_warning_starts(self):
        self.items = [
            item(1, 202612301100, start=202612302100),
            item(7, 202612311400, level=1, start=202612311700),
        ]
        kma_warnings.check(NOW)
        self.assertCountEqual(
            self.in_force(), [(PAJU_SOUTH, "cold_wave", 1), (PAJU_SOUTH, "cold_wave", 2)]
        )
        self.assertEqual(self.in_force(NOW + timedelta(hours=2)), [(PAJU_SOUTH, "cold_wave", 2)])

    def test_same_report_is_saved_once(self):
        # 구역 이름만 다른 같은 발표가 함께 오기도 한다.
        self.items = [
            item(1, 202612301100, start=202612302100),
            item(1, 202612301100, start=202612302100, areaName="다른 이름"),
        ]
        self.assertEqual(kma_warnings.check(NOW), 1)
        self.assertEqual(kma_warnings.check(NOW), 0)
        self.assertEqual(WarningReport.objects.get().zone_name, "파주남부")

    def test_cancelled_report_is_updated(self):
        self.items = [item(1, 202612301100, start=202612302100)]
        kma_warnings.check(NOW)
        self.items[0]["cancel"] = "1"
        self.assertEqual(kma_warnings.check(NOW), 0)
        self.assertEqual(self.in_force(), [])

    def test_sea_and_unknown_codes_do_not_stop_the_rest(self):
        self.items = [
            item(1, 202612301100, zone="S1252210", kind=6, start=202612302100),
            item(1, 202612301100, kind=99, start=202612302100),
            item(1, 202612301100, zone="L9999999", start=202612302100),
            item(1, 202612301100, start=202612302100),
        ]
        with self.assertLogs("alerts.kma_warnings", "ERROR") as logs:
            self.assertEqual(kma_warnings.check(NOW), 2)
        self.assertEqual(len(logs.output), 2)

    def test_reads_every_page_and_only_recent_days_next_time(self):
        zones = list(ZONES)
        self.items = [
            item(1, 202612301100, zone=zone, kind=kind, start=202612302100)
            for zone in zones
            for kind in (1, 2, 3, 4, 7)
        ]
        self.assertEqual(kma_warnings.check(NOW), len(self.items))
        self.assertEqual(self.queries[0]["fromTmFc"], "20261225")
        self.assertEqual(len(self.queries), 2)
        kma_warnings.check(NOW)
        self.assertEqual(self.queries[2]["fromTmFc"], "20261230")

    def test_no_data_counts_as_checked_but_failure_does_not(self):
        self.error = URLError("down")
        with self.assertLogs("alerts.management.commands.watch_alerts", "WARNING") as logs:
            run_check(SourceCheck.Source.WARNINGS)
        self.assertNotIn(FAKE_KEY, "".join(logs.output))
        self.assertFalse(SourceCheck.objects.exists())

        self.error = None
        run_check(SourceCheck.Source.WARNINGS)
        self.assertTrue(SourceCheck.objects.exists())


class WarningViewTests(TestCase):
    def add(self, zone, kind="cold_wave", level=1, starts=-1, ends=None):
        now = timezone.now()
        lifting = ends is not None
        WarningReport.objects.create(
            zone=zone,
            zone_name=ZONES[zone].name,
            kind=kind,
            level=level,
            action="lifted" if lifting else "issued",
            issued_at=now - timedelta(hours=2),
            number=1,
            starts_at=None if lifting else now + timedelta(hours=starts),
            ends_at=now + timedelta(hours=ends) if lifting else None,
        )

    def get(self, region_id):
        response = self.client.get(f"/v1/warnings/{region_id}")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_groups_zones_of_one_region(self):
        self.add("L1013710")
        self.add("L1013730")
        self.add("L1013730", kind="heavy_snow", level=2, starts=3)
        self.add("L1100100")  # 다른 지역
        cold, snow = sorted(self.get(PAJU)["warnings"], key=lambda item: item["level"])
        self.assertEqual(cold["label"], "한파주의보")
        self.assertEqual(cold["zones"], ["파주남부", "파주동북부"])
        self.assertIsNone(cold["startsAt"])
        self.assertEqual(snow["label"], "대설경보")
        self.assertTrue(snow["startsAt"].endswith("+09:00"))

    def test_whole_region_has_no_zone_names(self):
        for zone in ZONES_BY_REGION[PAJU]:
            self.add(zone.code)
        self.assertEqual([item["zones"] for item in self.get(PAJU)["warnings"]], [[]])

    def test_tells_when_it_was_last_checked(self):
        self.assertIsNone(self.get(PAJU)["checkedAt"])
        SourceCheck.objects.create(source=kma_warnings.SOURCE, checked_at=NOW)
        self.assertEqual(self.get(PAJU)["checkedAt"], "2026-12-31T15:00:00+09:00")

    def test_tells_when_checks_are_late(self):
        self.assertTrue(self.get(PAJU)["late"])
        check = SourceCheck.objects.create(
            source=kma_warnings.SOURCE, checked_at=timezone.now() - timedelta(minutes=4)
        )
        self.assertFalse(self.get(PAJU)["late"])
        check.checked_at = timezone.now() - timedelta(minutes=6)
        check.save()
        self.assertTrue(self.get(PAJU)["late"])

    def test_unknown_region_is_404(self):
        self.assertEqual(self.client.get("/v1/warnings/KR-0").status_code, 404)


class ZoneTests(TestCase):
    def test_every_region_has_a_zone(self):
        self.assertEqual(set(ZONES_BY_REGION), set(REGIONS))


class AdminTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_superuser("admin", password=None)
        self.client.force_login(user)

    def test_list_is_read_only(self):
        url = "/admin/alerts/warningreport/"
        for query in ("", "?state=in_force", "?state=upcoming", "?q=파주"):
            self.assertEqual(self.client.get(url + query).status_code, 200)
        self.assertEqual(self.client.get(url + "add/").status_code, 403)
