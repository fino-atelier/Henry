from django.test import TestCase, override_settings
from prometheus_client import REGISTRY


def count(**labels):
    return REGISTRY.get_sample_value("henry_request_seconds_count", labels) or 0


class MetricsTests(TestCase):
    def test_counts_by_route_instead_of_address(self):
        labels = {"route": "v1/weather/<str:region_id>", "method": "GET", "status": "404"}
        before = count(**labels)
        self.client.get("/v1/weather/KR-0")
        self.client.get("/v1/weather/KR-1")
        self.assertEqual(count(**labels), before + 2)

    def test_counts_unknown_addresses_together(self):
        labels = {"route": "없는 주소", "method": "GET", "status": "404"}
        before = count(**labels)
        self.client.get("/a")
        self.client.get("/b")
        self.assertEqual(count(**labels), before + 2)

    def test_does_not_count_health_checks(self):
        self.client.get("/healthz")
        self.assertEqual(count(route="healthz", method="GET", status="200"), 0)

    @override_settings(ALLOWED_HOSTS=["localhost"])
    def test_metrics_are_served_only_on_the_internal_port(self):
        # Prometheus는 Pod의 IP 주소로 접속한다.
        inside = self.client.get("/metrics", SERVER_PORT="9100", headers={"host": "10.1.0.5:9100"})
        self.assertContains(inside, "henry_request_seconds")
        outside = self.client.get("/metrics", headers={"host": "localhost"})
        self.assertEqual(outside.status_code, 404)
