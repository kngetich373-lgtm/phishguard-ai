import unittest
from unittest.mock import patch

from app.services.ssrf_protection import (
    SSRFBlocked,
    _is_public_address,
    resolve_public_addresses,
    _validated_url,
)


class SSRFProtectionTests(unittest.TestCase):
    def test_public_ip_is_accepted(self):
        self.assertTrue(_is_public_address("1.1.1.1"))
        self.assertTrue(_is_public_address("2606:4700:4700::1111"))

    def test_non_public_and_special_ip_ranges_are_rejected(self):
        for address in (
            "127.0.0.1",
            "10.0.0.1",
            "172.16.0.1",
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "::1",
            "fc00::1",
            "fe80::1",
            "224.0.0.1",
            "ff02::1",
        ):
            with self.subTest(address=address):
                self.assertFalse(_is_public_address(address))

    def test_rejects_localhost_and_non_http_schemes(self):
        for url in (
            "http://localhost/",
            "https://service.localhost/",
            "file:///etc/passwd",
            "ftp://example.com/",
            "http://user:pass@example.com/",
        ):
            with self.subTest(url=url), self.assertRaises(SSRFBlocked):
                _validated_url(url)

    def test_rejects_non_standard_ports_and_control_characters(self):
        with self.assertRaises(SSRFBlocked):
            _validated_url("http://example.com:8080/")
        with self.assertRaises(SSRFBlocked):
            _validated_url("https://example.com/\nHost: localhost")

    def test_literal_non_public_and_multicast_addresses_are_rejected(self):
        for address in ("169.254.169.254", "224.0.0.1", "ff02::1"):
            with self.subTest(address=address), self.assertRaises(SSRFBlocked):
                resolve_public_addresses(address, 80)

    @patch("app.services.ssrf_protection.socket.getaddrinfo")
    def test_mixed_public_and_private_dns_answers_are_rejected(self, getaddrinfo):
        getaddrinfo.return_value = [
            (2, 1, 6, "", ("1.1.1.1", 80)),
            (2, 1, 6, "", ("127.0.0.1", 80)),
        ]
        with self.assertRaises(SSRFBlocked):
            resolve_public_addresses("attacker.example", 80)

    @patch("app.services.ssrf_protection.socket.getaddrinfo")
    def test_public_dns_answers_are_deduplicated(self, getaddrinfo):
        answer = (2, 1, 6, "", ("1.1.1.1", 80))
        getaddrinfo.return_value = [answer, answer]
        self.assertEqual(resolve_public_addresses("example.com", 80), ["1.1.1.1"])


if __name__ == "__main__":
    unittest.main()
