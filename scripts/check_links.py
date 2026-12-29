#!/usr/bin/env python3
"""Check that the hand-picked project websites in data/non_github_seeds.json still answer.

Only a clear "gone" counts as broken: the host does not resolve, or the page answers 404 or 410. Many
university and government servers block robots (403, 429), are slow, or use certificates that a CI runner does
not know; those are listed as "unclear" and never fail the check.

    python3 scripts/check_links.py            # exit code 1 when a link is gone
"""

from __future__ import annotations

import json
import socket
import ssl
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from http_utils import UnsafeURLError, safe_urlopen  # noqa: E402

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; OpenHistPolIndex link check; +https://github.com/FelixJiashengFu/open-histpol-index)",
    "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
}


def classify(status: int | None, error: BaseException | None) -> str:
    """-> "ok", "gone" or "unclear"."""
    if status is not None:
        return "ok" if status < 400 else "gone" if status in (404, 410) else "unclear"
    reason = getattr(error, "reason", error)
    if isinstance(reason, socket.gaierror) and reason.errno in (socket.EAI_NONAME, getattr(socket, "EAI_NODATA", socket.EAI_NONAME)):
        return "gone"
    return "unclear"


def probe(url: str) -> tuple[str, str, str]:
    """-> (verdict, detail, final URL)"""
    last: tuple[str, str, str] = ("unclear", "no answer", url)
    for _ in range(2):
        try:
            with safe_urlopen(urllib.request.Request(url, headers=HEADERS), timeout=25, allow_http=True) as res:
                return classify(res.status, None), str(res.status), res.geturl()
        except UnsafeURLError as err:
            return "unclear", str(err)[:120], url
        except urllib.error.HTTPError as err:
            last = (classify(err.code, None), f"HTTP {err.code}", err.geturl() or url)
        except (urllib.error.URLError, OSError, ssl.SSLError, ValueError) as err:
            last = (classify(None, err), str(getattr(err, "reason", err))[:120], url)
        except Exception as err:  # a malformed reply from the server
            last = ("unclear", type(err).__name__, url)
    return last


def main() -> int:
    seeds = json.loads((ROOT_DIR / "data/non_github_seeds.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(lambda s: probe(s["url"]), seeds))
    count = {"ok": 0, "gone": 0, "unclear": 0}
    for seed, (verdict, detail, final) in zip(seeds, results):
        count[verdict] += 1
        if verdict != "ok":
            print(f"{verdict.upper():8} {seed['full_name']}: {seed['url']} ({detail})")
        elif final.rstrip("/").split("://")[-1] != seed["url"].rstrip("/").split("://")[-1]:
            print(f"moved    {seed['full_name']}: {seed['url']} -> {final}")
    print(f"{len(seeds)} links: {count['ok']} ok, {count['gone']} gone, {count['unclear']} unclear")
    return 1 if count["gone"] else 0


if __name__ == "__main__":
    sys.exit(main())
