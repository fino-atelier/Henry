import json
import logging
import sys
from unittest.mock import patch

from django.test import TestCase

from .logs import JsonFormatter


class RequestLogTests(TestCase):
    def test_leaves_out_query_and_address(self):
        with self.assertLogs("henry.request", "INFO") as logs:
            self.client.get("/v1/regions?token=abc", REMOTE_ADDR="203.0.113.7")
        self.assertRegex(logs.output[0], r"^INFO:henry.request:GET /v1/regions 200 \d+ms$")

    def test_level_follows_the_status(self):
        with self.assertLogs("henry.request", "INFO") as logs:
            self.client.get("/v1/weather/KR-0")
        self.assertEqual(logs.records[0].levelname, "WARNING")

    def test_unexpected_error_is_logged_with_its_cause(self):
        self.client.raise_request_exception = False
        with (
            patch("weather.views.kma.get_weather", side_effect=RuntimeError("예상하지 못함")),
            self.assertLogs("django.request", "ERROR") as cause,
            self.assertLogs("henry.request", "ERROR"),
        ):
            response = self.client.get("/v1/weather/KR-1111000000")
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("예상하지 못함", response.content.decode())
        self.assertIn("예상하지 못함", cause.output[0])

    def test_does_not_log_health_checks(self):
        with self.assertNoLogs("henry.request", "INFO"):
            self.client.get("/healthz")


class JsonFormatterTests(TestCase):
    def test_keeps_one_line_even_with_line_breaks_and_errors(self):
        try:
            raise ValueError("a\nb")
        except ValueError:
            error = sys.exc_info()
        record = logging.LogRecord("x", logging.ERROR, "", 0, "줄\n바꿈", None, error)
        line = JsonFormatter().format(record)
        self.assertNotIn("\n", line)
        entry = json.loads(line)
        self.assertEqual((entry["level"], entry["message"]), ("error", "줄\n바꿈"))
        self.assertIn("ValueError", entry["exception"])
