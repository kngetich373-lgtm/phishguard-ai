import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import RequestTracingMiddleware, normalize_request_id


class RequestTracingTests(unittest.TestCase):
    def test_valid_request_id_is_preserved(self):
        self.assertEqual(normalize_request_id("trace-123.A"), "trace-123.A")

    def test_invalid_or_missing_request_id_is_replaced(self):
        for value in (None, "", "has spaces", "bad\\r\\nheader", "x" * 65):
            result = normalize_request_id(value)
            self.assertRegex(result, r"^[0-9a-f-]{36}$")

    def test_middleware_returns_request_id_header(self):
        app = FastAPI()
        app.add_middleware(RequestTracingMiddleware)

        @app.get("/ping")
        async def ping():
            return {"status": "ok"}

        with TestClient(app) as client:
            response = client.get("/ping", headers={"X-Request-ID": "trace-abc-123"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["x-request-id"], "trace-abc-123")

    def test_middleware_generates_request_id_for_invalid_input(self):
        app = FastAPI()
        app.add_middleware(RequestTracingMiddleware)

        @app.get("/ping")
        async def ping():
            return {"status": "ok"}

        with TestClient(app) as client:
            response = client.get("/ping", headers={"X-Request-ID": "invalid request id"})
        self.assertRegex(response.headers["x-request-id"], r"^[0-9a-f-]{36}$")


if __name__ == "__main__":
    unittest.main()
