import os
import secrets
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

from app.config import Settings


class SettingsTests(unittest.TestCase):
    def settings(self, **overrides):
        values = {"secret_key": secrets.token_hex(32), "email_verification_required": False}
        values.update(overrides)
        with patch.dict(os.environ, {}, clear=True):
            return Settings(_env_file=None, **values)

    def test_sqlite_development_defaults_and_optional_integrations(self):
        settings = self.settings()

        self.assertEqual(settings.database_url, "sqlite+aiosqlite:///./phishguard.db")
        self.assertEqual(settings.anthropic_api_key, "")
        self.assertEqual(settings.google_client_id, "")

    def test_postgresql_production_configuration_is_valid(self):
        settings = self.settings(
            environment="production",
            database_url="postgresql+asyncpg://user:pass@db.example.com:5432/phishguard",
            redis_url="redis://:test-password@cache.example.com:6379/0",
            frontend_url="https://app.example.com",
            cors_origins="https://app.example.com",
            forwarded_allow_ips="172.30.0.10",
            email_verification_required=True,
            smtp_host="smtp.example.test",
            smtp_from_email="noreply@example.test",
        )

        self.assertEqual(settings.environment, "production")
        self.assertEqual(settings.cors_origin_list, ["https://app.example.com"])
        self.assertEqual(settings.forwarded_allow_ips, "172.30.0.10")

    def test_production_rejects_sqlite_and_local_cors(self):
        with self.assertRaisesRegex(ValidationError, "Production requires PostgreSQL"):
            self.settings(
                environment="production",
                frontend_url="https://app.example.com",
                cors_origins="https://app.example.com",
                email_verification_required=True,
                smtp_host="smtp.example.test",
                smtp_from_email="noreply@example.test",
            )

        with self.assertRaisesRegex(ValidationError, "explicit non-local origins"):
            self.settings(
                environment="production",
                database_url="postgresql+asyncpg://user:pass@db.example.com:5432/phishguard",
                redis_url="redis://:test-password@cache.example.com:6379/0",
                email_verification_required=True,
                smtp_host="smtp.example.test",
                smtp_from_email="noreply@example.test",
            )

    def test_trusted_proxy_allowlist_requires_explicit_ip_addresses(self):
        settings = self.settings(forwarded_allow_ips="172.30.0.10,10.20.0.0/16")
        self.assertEqual(settings.forwarded_allow_ips, "172.30.0.10,10.20.0.0/16")

        with self.assertRaisesRegex(ValidationError, "must not use a wildcard"):
            self.settings(forwarded_allow_ips="*")

        with self.assertRaisesRegex(ValidationError, "valid IP addresses or CIDR"):
            self.settings(forwarded_allow_ips="frontend.internal")

        with self.assertRaisesRegex(ValidationError, "must contain explicit trusted proxy"):
            self.settings(forwarded_allow_ips="")

    def test_missing_or_placeholder_secrets_are_rejected(self):
        with self.assertRaisesRegex(ValidationError, "SECRET_KEY is required"):
            self.settings(secret_key="")

        with self.assertRaisesRegex(ValidationError, "non-placeholder"):
            self.settings(secret_key="REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS")

    def test_trusted_proxy_allowlist_accepts_ips_and_cidrs_and_rejects_wildcards(self):
        settings = self.settings(
            forwarded_allow_ips="172.30.0.10,172.30.1.0/24",
        )
        self.assertEqual(
            settings.forwarded_allow_ips,
            "172.30.0.10,172.30.1.0/24",
        )
        with self.assertRaisesRegex(ValidationError, "must not use a wildcard"):
            self.settings(forwarded_allow_ips="*")

    def test_unsupported_database_url_is_rejected(self):
        with self.assertRaisesRegex(ValidationError, "sqlite\\+aiosqlite or postgresql\\+asyncpg"):
            self.settings(database_url="postgresql://user:pass@db.example.com/phishguard")

    def test_dotenv_values_load_and_process_values_override_them(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            env_file = Path(temp_dir) / ".env"
            env_file.write_text(
                "SECRET_KEY=" + secrets.token_hex(32) + "\n"
                "APP_ENV=test\n"
                "EMAIL_VERIFICATION_REQUIRED=false\n"
                "PORT=8123\n",
                encoding="utf-8",
            )
            with patch.dict(os.environ, {}, clear=True):
                settings = Settings(_env_file=env_file, port=8124)

        self.assertEqual(settings.environment, "test")
        self.assertEqual(settings.port, 8124)


    def test_data_retention_is_disabled_by_default_and_validated(self):
        self.assertEqual(self.settings().data_retention_days, 0)
        self.assertEqual(self.settings(data_retention_days=90).data_retention_days, 90)
        with self.assertRaises(ValidationError):
            self.settings(data_retention_days=-1)
        with self.assertRaises(ValidationError):
            self.settings(data_retention_days=3651)

    def test_metrics_are_disabled_by_default_and_require_a_strong_token(self):
        self.assertFalse(self.settings().metrics_enabled)
        enabled = self.settings(metrics_enabled=True, metrics_token="m" * 32)
        self.assertTrue(enabled.metrics_enabled)
        with self.assertRaisesRegex(ValidationError, "METRICS_TOKEN must be at least 32 characters"):
            self.settings(metrics_enabled=True, metrics_token="too-short")

if __name__ == "__main__":
    unittest.main()
