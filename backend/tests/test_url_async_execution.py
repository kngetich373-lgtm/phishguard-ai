import asyncio
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from app.routers.url_scanner import scan_url
from app.schemas import URLScanRequest


class FakeScanDatabase:
    def __init__(self):
        self.added = []

    def add(self, record):
        self.added.append(record)

    async def commit(self):
        return None

    async def refresh(self, record):
        record.id = "scan-test-id"
        record.created_at = datetime.now(timezone.utc)


class UrlScanAsyncExecutionTests(unittest.TestCase):
    def test_blocking_validation_model_and_heuristics_run_in_threadpool(self):
        calls = []

        async def inline_threadpool(function, *args, **kwargs):
            calls.append(function.__name__)
            return function(*args, **kwargs)

        def fake_predict(_url, check_live_signals=True):
            self.assertTrue(check_live_signals)
            return None

        def fake_report(_url, reputation_factor, check_live_signals=True):
            self.assertIsNone(reputation_factor)
            self.assertTrue(check_live_signals)
            return {
                "risk_percentage": 0.0,
                "verdict": "safe",
                "factors": [],
                "summary": "No known indicators.",
            }

        with (
            patch("app.routers.url_scanner.run_in_threadpool", inline_threadpool),
            patch("app.routers.url_scanner.predict_url", fake_predict),
            patch("app.routers.url_scanner.generate_report_with_reputation", fake_report),
        ):
            response = asyncio.run(
                scan_url(
                    URLScanRequest(url="https://example.com"),
                    FakeScanDatabase(),
                    None,
                )
            )

        self.assertEqual(
            calls,
            [
                "normalize_and_validate_url",
                "fake_predict",
                "fake_report",
            ],
        )
        self.assertEqual(response.verdict, "safe")
        self.assertEqual(response.id, "scan-test-id")


if __name__ == "__main__":
    unittest.main()
