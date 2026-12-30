import io
import os
import sys
import tempfile
import threading
import unittest
import urllib.request
from email.message import Message
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import check_links
import discover_rest
import http_utils


class _FakeProbeResponse:
    def __init__(self, status: int, final_url: str, body: bytes = b"ok"):
        self.status = status
        self._final_url = final_url
        self._buf = io.BytesIO(body)
        self.read_sizes: list[int | None] = []

    def geturl(self) -> str:
        return self._final_url

    def read(self, size: int = -1) -> bytes:
        self.read_sizes.append(size)
        return self._buf.read(size)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False


class CheckLinksSecurityTests(unittest.TestCase):
    def test_probe_blocks_loopback_redirect_and_file_uri(self):
        internal_hits: list[str] = []

        class _InternalHandler(BaseHTTPRequestHandler):
            def do_GET(self):
                internal_hits.append(self.path)
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"internal-secret")

            def log_message(self, format, *args):
                return

        internal_srv = HTTPServer(("127.0.0.1", 0), _InternalHandler)
        internal_port = internal_srv.server_address[1]

        class _RedirectHandler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(302)
                self.send_header("Location", f"http://127.0.0.1:{internal_port}/secret")
                self.end_headers()

            def log_message(self, format, *args):
                return

        redirect_srv = HTTPServer(("127.0.0.1", 0), _RedirectHandler)
        redirect_port = redirect_srv.server_address[1]

        t1 = threading.Thread(target=internal_srv.serve_forever, daemon=True)
        t2 = threading.Thread(target=redirect_srv.serve_forever, daemon=True)
        t1.start()
        t2.start()
        try:
            redirect_url = f"http://127.0.0.1:{redirect_port}/start"
            verdict, detail, final = check_links.probe(redirect_url)
            self.assertEqual(verdict, "unclear")
            self.assertEqual(final, redirect_url)
            self.assertIn("Disallowed", detail)
            self.assertEqual(internal_hits, [])

            with tempfile.TemporaryDirectory() as td:
                marker_file = Path(td) / "marker.txt"
                marker_file.write_text("CANARY", encoding="utf-8")
                file_uri = marker_file.as_uri()
                file_verdict, file_detail, file_final = check_links.probe(file_uri)
                self.assertEqual(file_verdict, "unclear")
                self.assertNotEqual(file_detail, "None")
                self.assertIn("Disallowed URL scheme", file_detail)
                self.assertEqual(file_final, file_uri)
        finally:
            redirect_srv.shutdown()
            internal_srv.shutdown()
            redirect_srv.server_close()
            internal_srv.server_close()

    def test_probe_rejects_private_and_link_local_targets_without_retry(self):
        targets = (
            "http://127.0.0.1/admin",
            "https://localhost/admin",
            "http://10.0.0.1/internal",
            "https://172.16.0.1/internal",
            "http://192.168.1.1/internal",
            "http://169.254.169.254/latest/meta-data/",
            "ftp://example.org/resource.txt",
        )
        for target in targets:
            with mock.patch.object(check_links, "safe_urlopen", wraps=check_links.safe_urlopen) as m_open:
                verdict, detail, final = check_links.probe(target)
            self.assertEqual(verdict, "unclear", msg=f"Expected unclear for {target}")
            self.assertEqual(final, target)
            self.assertIn("Disallowed", detail)
            self.assertEqual(m_open.call_count, 1, msg=f"UnsafeURLError should not be retried for {target}")

    def test_probe_blocks_https_to_http_downgrade_redirect(self):
        def _downgrade_open(req, timeout=25):
            handler = http_utils.SafeRedirectHandler(allow_http=True, resolve_dns=False)
            handler.redirect_request(
                req,
                None,
                302,
                "Found",
                Message(),
                "http://example.org/downgraded",
            )
            raise AssertionError("SafeRedirectHandler should have blocked HTTPS->HTTP downgrade")

        fake_opener = mock.Mock()
        fake_opener.open.side_effect = _downgrade_open

        with mock.patch("http_utils.validate_url"), mock.patch("http_utils.build_safe_opener", return_value=fake_opener):
            verdict, detail, final = check_links.probe("https://example.org/start")

        self.assertEqual(verdict, "unclear")
        self.assertIn("downgrade", detail.lower())
        self.assertEqual(final, "https://example.org/start")
        self.assertEqual(fake_opener.open.call_count, 1)

    def test_probe_blocks_redirect_from_public_host_to_loopback_listener(self):
        internal_hits: list[str] = []

        class _InternalHandler(BaseHTTPRequestHandler):
            def do_GET(self):
                internal_hits.append(self.path)
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"secret")

            def log_message(self, format, *args):
                return

        internal_srv = HTTPServer(("127.0.0.1", 0), _InternalHandler)
        internal_port = internal_srv.server_address[1]
        t = threading.Thread(target=internal_srv.serve_forever, daemon=True)
        t.start()
        try:
            def _redirect_to_loopback(req, timeout=25):
                handler = http_utils.SafeRedirectHandler(allow_http=True, resolve_dns=False)
                handler.redirect_request(
                    req,
                    None,
                    302,
                    "Found",
                    Message(),
                    f"http://127.0.0.1:{internal_port}/secret",
                )
                raise AssertionError("SafeRedirectHandler should have blocked redirect to loopback")

            fake_opener = mock.Mock()
            fake_opener.open.side_effect = _redirect_to_loopback

            orig_validate = http_utils.validate_url

            def _selective_validate(url, **kwargs):
                if url == "http://public.example.org/start":
                    return orig_validate(url, allow_http=kwargs.get("allow_http", False), resolve_dns=False)
                return orig_validate(url, **kwargs)

            with (
                mock.patch("http_utils.validate_url", side_effect=_selective_validate),
                mock.patch("http_utils.build_safe_opener", return_value=fake_opener),
            ):
                verdict, detail, final = check_links.probe("http://public.example.org/start")

            self.assertEqual(verdict, "unclear")
            self.assertIn("Disallowed IP address", detail)
            self.assertEqual(final, "http://public.example.org/start")
            self.assertEqual(internal_hits, [])
            self.assertEqual(fake_opener.open.call_count, 1)
        finally:
            internal_srv.shutdown()
            internal_srv.server_close()

    def test_probe_allows_public_http_and_https_via_safe_urlopen(self):
        for url in ("http://public.example.org/page", "https://public.example.org/page"):
            fake_resp = _FakeProbeResponse(200, url)
            with mock.patch.object(check_links, "safe_urlopen", return_value=fake_resp) as m_open:
                verdict, detail, final = check_links.probe(url)
            self.assertEqual((verdict, detail, final), ("ok", "200", url))
            m_open.assert_called_once()
            args, kwargs = m_open.call_args
            self.assertIsInstance(args[0], urllib.request.Request)
            self.assertEqual(args[0].full_url, url)
            self.assertEqual(kwargs.get("timeout"), 25)
            self.assertIs(kwargs.get("allow_http"), True)


class DiscoverRestSecurityTests(unittest.TestCase):
    def test_rest_get_delegates_to_safe_urlopen_with_allowed_hosts_and_bounded_read(self):
        fake_resp = _FakeProbeResponse(200, "https://api.github.com/search/repositories", b'{"items": []}')
        with (
            mock.patch.dict(os.environ, {"GITHUB_TOKEN": "test-token"}, clear=False),
            mock.patch.object(discover_rest, "safe_urlopen", return_value=fake_resp) as m_open,
            mock.patch.object(discover_rest, "read_response_bytes", wraps=http_utils.read_response_bytes) as m_read,
        ):
            data = discover_rest.rest_get("search/repositories?q=history", retries=2)

        self.assertEqual(data, {"items": []})
        m_open.assert_called_once()
        args, kwargs = m_open.call_args
        self.assertIsInstance(args[0], urllib.request.Request)
        self.assertEqual(args[0].full_url, "https://api.github.com/search/repositories?q=history")
        self.assertEqual(kwargs.get("timeout"), 60)
        self.assertEqual(kwargs.get("allowed_hosts"), {"api.github.com"})
        m_read.assert_called_once_with(fake_resp)
        self.assertEqual(fake_resp.read_sizes, [http_utils.DEFAULT_MAX_BYTES + 1])

    def test_rest_get_returns_none_immediately_on_unsafe_url_error(self):
        with (
            mock.patch.dict(os.environ, {"GITHUB_TOKEN": "test-token"}, clear=False),
            mock.patch.object(discover_rest, "safe_urlopen", side_effect=http_utils.UnsafeURLError("blocked")) as m_open,
            mock.patch("time.sleep") as m_sleep,
        ):
            data = discover_rest.rest_get("search/repositories?q=history", retries=5)

        self.assertIsNone(data)
        self.assertEqual(m_open.call_count, 1)
        m_sleep.assert_not_called()


if __name__ == "__main__":
    unittest.main()
