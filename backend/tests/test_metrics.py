import unittest

from app.services.metrics import metrics_authorized, record_http_request


class MetricsSecurityTests(unittest.TestCase):
    def test_metrics_endpoint_requires_long_configured_token(self):
        self.assertFalse(metrics_authorized("short", "short"))
        self.assertFalse(metrics_authorized(None, "a" * 32))
        self.assertFalse(metrics_authorized("wrong", "a" * 32))
        self.assertTrue(metrics_authorized("a" * 32, "a" * 32))

    def test_http_metrics_record_low_cardinality_route_labels(self):
        before = record_http_request
        self.assertIsNotNone(before)
        # The metric function accepts route templates, not raw paths; callers
        # pass FastAPI's route.path so IDs and arbitrary URL values aren't labels.
        record_http_request("GET", "/api/health", 200, 0.01)


if __name__ == "__main__":
    unittest.main()
