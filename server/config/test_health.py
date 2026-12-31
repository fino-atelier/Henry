from unittest.mock import patch

from django.db import OperationalError
from django.test import SimpleTestCase, TestCase, override_settings


class LiveTests(SimpleTestCase):
    # SimpleTestCase는 DB 접근을 막으므로, DB 없이 응답하는지도 함께 확인된다.
    def test_ok_without_database(self):
        response = self.client.get("/healthz")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_rejects_post(self):
        self.assertEqual(self.client.post("/healthz").status_code, 405)


class ReadyTests(TestCase):
    def test_ok_with_database(self):
        self.assertEqual(self.client.get("/readyz").status_code, 200)

    def test_unavailable_without_leaking_the_cause(self):
        error = OperationalError("password authentication failed for user henry")
        with (
            patch("config.health.connection.cursor", side_effect=error),
            self.assertLogs("config.health", "ERROR"),
        ):
            response = self.client.get("/readyz")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})


class AdminTests(TestCase):
    @override_settings(ROOT_URLCONF="config.urls")
    def test_missing_unless_turned_on(self):
        self.assertEqual(self.client.get("/admin/").status_code, 404)
        self.assertEqual(self.client.get("/admin/login/").status_code, 404)
        self.assertEqual(self.client.get("/healthz").status_code, 200)

    def test_requires_login(self):
        response = self.client.get("/admin/")
        self.assertRedirects(response, "/admin/login/?next=/admin/")
