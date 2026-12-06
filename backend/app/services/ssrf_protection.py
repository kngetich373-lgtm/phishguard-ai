"""SSRF-safe, DNS-pinned HTTP redirect inspection.

This module deliberately supports only HTTP(S) on their standard ports. It
resolves each redirect target, rejects the entire answer set if any address
is not globally routable, and connects to a selected validated IP directly.
The original hostname is retained for the HTTP Host header and TLS SNI/cert
verification, closing the usual DNS-rebinding validation/connection gap.
"""
from __future__ import annotations

import http.client
import ipaddress
import socket
import ssl
from urllib.parse import urljoin, urlsplit, urlunsplit


_REDIRECT_STATUSES = {301, 302, 303, 307, 308}
_MAX_LOCATION_LENGTH = 2048
_USER_AGENT = "PhishGuardAI-URL-Inspector/1.0"


class SSRFBlocked(ValueError):
    """Raised when a URL resolves to a non-public or unsupported target."""


def _is_public_address(value: str) -> bool:
    try:
        address = ipaddress.ip_address(value.split("%", 1)[0])
    except ValueError:
        return False
    # is_global excludes private, loopback, link-local, multicast, reserved,
    # unspecified, documentation and shared address space.
    return address.is_global and not address.is_multicast


def resolve_public_addresses(host: str, port: int) -> list[str]:
    """Resolve host once and return validated addresses or reject the target."""
    try:
        literal = ipaddress.ip_address(host)
    except ValueError:
        literal = None

    if literal is not None:
        if not _is_public_address(str(literal)):
            raise SSRFBlocked("Non-public IP destinations are not allowed")
        return [str(literal)]

    try:
        answers = socket.getaddrinfo(
            host, port, family=socket.AF_UNSPEC, type=socket.SOCK_STREAM
        )
    except (OSError, socket.gaierror) as exc:
        raise SSRFBlocked("Destination hostname could not be resolved") from exc

    addresses = list(dict.fromkeys(item[4][0] for item in answers))
    if not addresses:
        raise SSRFBlocked("Destination hostname has no addresses")
    # Reject mixed public/private DNS answers too; do not silently select
    # only the public answer because the private answer may be used by a
    # different resolver or during a later connection.
    if any(not _is_public_address(address) for address in addresses):
        raise SSRFBlocked("Destination resolves to a non-public IP address")
    return addresses


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    """HTTPS connection that dials a prevalidated IP but verifies host TLS."""

    def __init__(self, hostname: str, address: str, port: int, timeout: float):
        super().__init__(hostname, port=port, timeout=timeout, context=ssl.create_default_context())
        self._pinned_address = address

    def connect(self) -> None:
        raw_socket = socket.create_connection(
            (self._pinned_address, self.port), self.timeout, self.source_address
        )
        if self._tunnel_host:
            self.sock = raw_socket
            self._tunnel()
        self.sock = self._context.wrap_socket(
            raw_socket, server_hostname=self.host
        )


class _PinnedHTTPConnection(http.client.HTTPConnection):
    """HTTP connection that dials a prevalidated IP without re-resolving."""

    def __init__(self, hostname: str, address: str, port: int, timeout: float):
        super().__init__(hostname, port=port, timeout=timeout)
        self._pinned_address = address

    def connect(self) -> None:
        self.sock = socket.create_connection(
            (self._pinned_address, self.port), self.timeout, self.source_address
        )


def _validated_url(raw_url: str):
    parsed = urlsplit(raw_url)
    scheme = parsed.scheme.lower()
    if scheme not in {"http", "https"}:
        raise SSRFBlocked("Only HTTP and HTTPS destinations are allowed")
    if not parsed.hostname or parsed.username is not None or parsed.password is not None:
        raise SSRFBlocked("URL must contain a hostname and no embedded credentials")
    try:
        port = parsed.port
    except ValueError as exc:
        raise SSRFBlocked("URL contains an invalid port") from exc
    expected_port = 443 if scheme == "https" else 80
    if port not in (None, expected_port):
        raise SSRFBlocked("Only standard HTTP and HTTPS ports are allowed")
    hostname = parsed.hostname.rstrip(".")
    if not hostname or hostname.lower() == "localhost" or hostname.lower().endswith(".localhost"):
        raise SSRFBlocked("Localhost destinations are not allowed")
    # Reject control characters and malformed authority/path data.
    if any(ord(char) < 32 or ord(char) == 127 for char in raw_url):
        raise SSRFBlocked("URL contains control characters")
    return parsed, scheme, hostname, port or expected_port


def safe_fetch_final_url(
    raw_url: str, *, timeout: float = 6.0, max_redirects: int = 5
) -> str | None:
    """Fetch response headers only, following a small safe redirect chain.

    Each hop is resolved and pinned independently. The response body is
    never consumed. Returns the final URL, or None when no safe response is
    available. Callers should treat None as an unavailable signal.
    """
    current = raw_url
    for hop in range(max_redirects + 1):
        parsed, scheme, hostname, port = _validated_url(current)
        addresses = resolve_public_addresses(hostname, port)
        address = addresses[0]

        path = parsed.path or "/"
        if parsed.query:
            path += "?" + parsed.query
        # Host header preserves the user-visible hostname; standard ports
        # are omitted as required by HTTP authority formatting.
        host_header = f"[{hostname}]" if ":" in hostname else hostname

        if scheme == "https":
            connection = _PinnedHTTPSConnection(hostname, address, port, timeout)
        else:
            connection = _PinnedHTTPConnection(hostname, address, port, timeout)

        try:
            connection.request(
                "GET",
                path,
                headers={
                    "Host": host_header,
                    "User-Agent": _USER_AGENT,
                    "Accept": "*/*",
                    "Connection": "close",
                    "Range": "bytes=0-0",
                },
            )
            response = connection.getresponse()
            location = response.getheader("Location")
            status = response.status
        finally:
            connection.close()

        if status not in _REDIRECT_STATUSES:
            return current
        if not location or len(location) > _MAX_LOCATION_LENGTH:
            return None
        if hop >= max_redirects:
            return None
        next_url = urljoin(current, location)
        # Validate scheme/authority now; DNS is resolved again immediately
        # before the next pinned connection.
        _validated_url(next_url)
        current = urlunsplit(urlsplit(next_url))

    return None
