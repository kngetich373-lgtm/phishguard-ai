import unittest

from pydantic import ValidationError

from app.schemas import EmailScanRequest, OneTimeTokenRequest, SMSScanRequest, UserCreate, UserLogin


class RequestValidationTests(unittest.TestCase):
    def test_sms_message_limit_is_enforced(self):
        self.assertEqual(len(SMSScanRequest(message="x" * 10_000).message), 10_000)
        with self.assertRaises(ValidationError):
            SMSScanRequest(message="x" * 10_001)
        with self.assertRaises(ValidationError):
            SMSScanRequest(message="")

    def test_sms_sender_limit_is_enforced(self):
        SMSScanRequest(message="A message", sender="s" * 320)
        with self.assertRaises(ValidationError):
            SMSScanRequest(message="A message", sender="s" * 321)

    def test_email_content_limits_are_enforced(self):
        EmailScanRequest(subject="s" * 998, body="b" * 100_000, sender="e" * 320)
        with self.assertRaises(ValidationError):
            EmailScanRequest(subject="s" * 999, body="message")
        with self.assertRaises(ValidationError):
            EmailScanRequest(body="b" * 100_001)
        with self.assertRaises(ValidationError):
            EmailScanRequest(body="message", sender="e" * 321)

    def test_passwords_respect_bcrypt_utf8_byte_limit(self):
        UserCreate(email="create@example.com", password="p" * 72)
        UserLogin(email="login@example.com", password="p" * 72)
        with self.assertRaises(ValidationError):
            UserCreate(email="create@example.com", password="p" * 73)
        with self.assertRaises(ValidationError):
            UserLogin(email="login@example.com", password="p" * 73)

        # Eighteen four-byte emoji occupy exactly bcrypt's 72-byte limit.
        UserCreate(email="unicode@example.com", password="🔐" * 18)
        with self.assertRaises(ValidationError):
            UserCreate(email="unicode@example.com", password="🔐" * 19)

    def test_password_reset_uses_the_same_bcrypt_limit(self):
        OneTimeTokenRequest(token="t" * 32, new_password="p" * 12)
        OneTimeTokenRequest(token="t" * 32, new_password="p" * 72)
        with self.assertRaises(ValidationError):
            OneTimeTokenRequest(token="t" * 32, new_password="p" * 73)


if __name__ == "__main__":
    unittest.main()
