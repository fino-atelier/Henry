import io
import json
from datetime import datetime
from unittest.mock import patch
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from django.core.cache import cache
from django.test import TestCase, override_settings

from . import kma
from .regions import REGIONS

SEOUL = REGIONS["KR-1111000000"]
FAKE_KEY = "fake-key"


def at(text):
    return datetime.fromisoformat(text).replace(tzinfo=kma.KST)


def forecast(date, time, **values):
    return [
        {"category": category, "fcstDate": date, "fcstTime": time, "fcstValue": value}
        for category, value in values.items()
    ]


class FakeKma:
    """기상청 대신 응답한다. replies의 열쇠는 '발표일자 발표시각'이다."""

    def __init__(self, observations=None, forecasts=None):
        self.replies = {
            "getUltraSrtNcst": observations or {},
            "getVilageFcst": forecasts or {},
        }
        self.calls = []
        self.error = None

    def __call__(self, url, timeout):
        parts = urlsplit(url)
        query = {name: values[0] for name, values in parse_qs(parts.query).items()}
        operation = parts.path.rsplit("/", 1)[1]
        base = f"{query['base_date']} {query['base_time']}"
        self.calls.append((operation, base))
        if isinstance(self.error, Exception):
            raise self.error
        if self.error is not None:
            return io.BytesIO(self.error)
        items = self.replies[operation].get(base)
        code = "00" if items is not None else "03"
        reply = {"header": {"resultCode": code}, "body": {"items": {"item": items}}}
        return io.BytesIO(json.dumps({"response": reply}).encode())


def observed(temperature):
    return [
        {"category": "T1H", "obsrValue": temperature},
        {"category": "PTY", "obsrValue": "0"},
        {"category": "WSD", "obsrValue": "-998.9"},
    ]


@override_settings(DATA_GO_KR_KEY=FAKE_KEY)
class WeatherTests(TestCase):
    def setUp(self):
        cache.clear()
        self.kma = FakeKma(
            observations={"20261230 1400": observed("3.9")},
            forecasts={
                "20261229 2300": [
                    *forecast("20261230", "0600", TMN="-6.0"),
                    *forecast("20261230", "1500", TMX="5.0"),
                    *forecast("20261231", "0600", TMN="-2.0"),
                ],
                "20261230 1400": [
                    *forecast("20261230", "1500", TMP="4", SKY="1", PTY="0", POP="0"),
                    *forecast("20261230", "1600", TMP="3", SKY="4", PTY="3", POP="60"),
                    *forecast("20261231", "0600", TMP="-3", TMN="-3.0", SKY="1", PTY="0", POP="0"),
                    *forecast("20261231", "1500", TMP="3", TMX="3.0", SKY="1", PTY="0", POP="10"),
                    *forecast("20270101", "0000", TMP="-5", SKY="1", PTY="0", POP="0"),
                ],
            },
        )
        patcher = patch("config.data_go_kr.urlopen", self.kma)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_current_weather_treats_missing_observation_as_none(self):
        current = kma.get_weather(SEOUL, at("2026-12-30T15:05"))["current"]
        self.assertEqual(current["temperature"], 3.9)
        self.assertEqual(current["observedAt"], "2026-12-30T14:00:00+09:00")
        self.assertIsNone(current["windSpeed"])
        self.assertEqual(current["sky"], "overcast")

    def test_hours_start_after_now(self):
        hours = kma.get_weather(SEOUL, at("2026-12-30T15:05"))["hours"]
        self.assertEqual(hours[0]["time"], "2026-12-30T16:00:00+09:00")
        self.assertEqual(hours[0]["precipitation"], "snow")

    def test_days_fill_today_from_yesterday_and_prefer_the_new_forecast(self):
        days = kma.get_weather(SEOUL, at("2026-12-30T15:05"))["days"]
        self.assertEqual(
            [(day["date"], day["low"], day["high"]) for day in days],
            [("2026-12-30", -6.0, 5.0), ("2026-12-31", -3.0, 3.0)],
        )
        self.assertEqual(days[0]["precipitation"], "snow")
        self.assertEqual(days[0]["precipitationChance"], 60.0)

    def test_second_request_uses_the_cache(self):
        kma.get_weather(SEOUL, at("2026-12-30T15:05"))
        count = len(self.kma.calls)
        kma.get_weather(SEOUL, at("2026-12-30T15:06"))
        self.assertEqual(len(self.kma.calls), count)

    def test_uses_the_previous_hour_until_the_new_one_is_published(self):
        current = kma.get_weather(SEOUL, at("2026-12-30T15:12"))["current"]
        self.assertIn(("getUltraSrtNcst", "20261230 1500"), self.kma.calls)
        self.assertEqual(current["observedAt"], "2026-12-30T14:00:00+09:00")

    def test_outage_shows_recent_weather_without_asking_repeatedly(self):
        kma.get_weather(SEOUL, at("2026-12-30T15:05"))
        self.kma.calls.clear()
        self.kma.error = URLError("down")
        with self.assertLogs("weather.kma", "WARNING"):
            current = kma.get_weather(SEOUL, at("2026-12-30T15:12"))["current"]
        self.assertEqual(current["temperature"], 3.9)
        kma.get_weather(SEOUL, at("2026-12-30T15:12"))
        self.assertEqual(len(self.kma.calls), 1)

    def test_outage_without_saved_weather_is_503(self):
        self.kma.error = TimeoutError()
        with self.assertLogs("weather.kma", "WARNING"):
            response = self.client.get("/v1/weather/KR-1111000000")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"error": "weather_unavailable"})

    def test_key_is_not_logged(self):
        # 인증키 문제가 있으면 JSON이 아닌 응답이 오기도 한다.
        self.kma.error = f"<error>{FAKE_KEY}</error>".encode()
        with self.assertLogs("weather.kma", "WARNING") as logs:
            response = self.client.get("/v1/weather/KR-1111000000")
        self.assertEqual(response.status_code, 503)
        self.assertNotIn(FAKE_KEY, "".join(logs.output) + response.content.decode())

    def test_unknown_region_is_404_without_calling_kma(self):
        self.assertEqual(self.client.get("/v1/weather/KR-0").status_code, 404)
        self.assertEqual(self.kma.calls, [])

    def test_regions(self):
        regions = self.client.get("/v1/regions").json()["regions"]
        self.assertEqual(len(regions), 256)
        names = [(region["province"], region["name"]) for region in regions]
        self.assertEqual(len(set(names)), len(names))
        self.assertIn(
            {"id": "KR-3600000000", "province": "세종특별자치시", "name": "세종특별자치시"},
            regions,
        )
