#!/usr/bin/env python3
"""
Targeted GitHub discovery over the REST search API.

`crawl_github.py` sweeps broad topics through GraphQL. This script does the opposite: it runs the narrow
queries in data/sources_config.json -> "targeted_queries" (thin subfields, and history and politics words
in Chinese, Japanese, Korean, German, French, Spanish, Portuguese, Italian and other languages) and keeps
only repositories that the catalog does not have and that pass the same relevance gate as everything else.

Output: .cache/github_refresh.json, which `merge_all_platforms.py --mode weekly` overlays on the catalog.

  python3 -u scripts/discover_rest.py                 # all targeted queries
  python3 -u scripts/discover_rest.py --limit 20      # first 20 queries (smoke test)
  python3 -u scripts/discover_rest.py --seeds         # also (re)load every repository in data/seeds.json

Needs GITHUB_TOKEN / GH_TOKEN, or an authenticated `gh` CLI.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT_DIR / ".cache"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from http_utils import UnsafeURLError, read_response_bytes, safe_urlopen, write_json_atomic  # noqa: E402
from normalizers import normalize_homepage, normalize_language, normalize_license, truncate_description  # noqa: E402
from taxonomy import (  # noqa: E402
    DOMAIN_INDEX,
    GENERIC_SUBCATEGORIES,
    PLATFORM_INDEX,
    SOURCE_BIT,
    STRICT_DOMAIN_TOPICS,
    SUBCATEGORY_INDEX,
    classify_repo,
    compute_quality_and_flags,
    days_since,
    score_relevance,
)

SEARCH_INTERVAL = 2.2  # 30 search requests a minute
MAX_PAGES = 2


def rest_get(path: str, retries: int = 5) -> dict[str, Any] | None:
    """GET an api.github.com path with a token, or through the `gh` CLI when no token is set."""
    token = os.environ.get("CRAWLER_TOKEN") or os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    for attempt in range(retries):
        try:
            if token:
                req = urllib.request.Request(
                    f"https://api.github.com/{path}",
                    headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": "openhistpolindex"},
                )
                with safe_urlopen(req, timeout=60, allowed_hosts={"api.github.com"}) as resp:
                    return json.loads(read_response_bytes(resp).decode("utf-8"))
            res = subprocess.run(["gh", "api", path], capture_output=True, text=True, timeout=90)
            if res.returncode == 0:
                return json.loads(res.stdout)
            if "HTTP 422" in res.stderr or "HTTP 404" in res.stderr:
                return None
        except UnsafeURLError:
            return None
        except Exception:  # network hiccup or secondary rate limit: back off and try again
            pass
        time.sleep(min(60, 8 * (attempt + 1)))
    return None


def to_record(item: dict[str, Any], signals: set[str], seed: dict[str, Any] | None, orgs: set[str], now: datetime) -> dict[str, Any] | None:
    """REST search item -> catalog row dict, or None when it is a fork or fails the relevance gate."""
    full_name = str(item.get("full_name") or "")
    if "/" not in full_name or (item.get("fork") and seed is None):
        return None
    spdx = ((item.get("license") or {}).get("spdx_id") or "").replace("NOASSERTION", "")
    desc = " ".join(str(item.get("description") or "").split())
    topics = [str(t) for t in (item.get("topics") or [])][:10]
    repo = {
        "full_name": full_name, "platform": "github", "description": desc, "topics": topics,
        "stars": int(item.get("stargazers_count") or 0), "forks": int(item.get("forks_count") or 0),
        "language": normalize_language(item.get("language") or "", platform="github", url=f"https://github.com/{full_name}", topics=topics),
        "license": normalize_license(spdx), "is_archived": bool(item.get("archived")), "is_fork": bool(item.get("fork")),
        "release_tag": "",
    }
    if seed is None:
        # Narrow queries still return homework dumps: ask for a description and one sign of care
        if len(desc) < 15 or (repo["stars"] < 1 and len(topics) < 2):
            return None
    ok, relevance, _ = score_relevance(repo, signals, seed_entry=seed, domain_orgs=orgs)
    if not ok:
        return None
    primary, domains, subs, is_awesome = classify_repo(repo, signals, seed_entry=seed)
    if seed is None and not set(subs) - GENERIC_SUBCATEGORIES and not set(topics) & STRICT_DOMAIN_TOPICS:
        return None  # one stray word such as "历史" in a long description
    pushed, created = days_since(item.get("pushed_at"), now), days_since(item.get("created_at"), now)
    quality, flags = compute_quality_and_flags(repo, relevance, pushed, created, signals, is_awesome)
    src_mask = 0
    for s in signals:
        src_mask |= SOURCE_BIT.get(s, 0)
    return {
        "full_name": full_name, "desc": truncate_description(desc, max_len=280), "stars": repo["stars"], "forks": repo["forks"],
        "language": repo["language"], "license": repo["license"], "pushed_days": pushed,
        "created_date": str(item.get("created_at") or "")[:10], "flags": flags & ~32,
        "primary_dom_idx": DOMAIN_INDEX[primary], "dom_mask": sum(1 << DOMAIN_INDEX[d] for d in domains),
        "sub_idxs": [SUBCATEGORY_INDEX[s] for s in subs], "src_mask": src_mask, "topics": topics,
        "homepage": normalize_homepage(item.get("homepage") or ""), "release_tag": "", "release_date": "",
        "stars_delta": 0, "quality": quality, "platform": "github", "platform_idx": PLATFORM_INDEX["github"],
        "url": "", "install_cmd": "",
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int, default=0, help="run only the first N targeted queries")
    ap.add_argument("--seeds", action="store_true", help="also load every repository in data/seeds.json")
    ap.add_argument("--no-queries", action="store_true", help="skip the targeted queries")
    ap.add_argument("--out", type=Path, default=CACHE_DIR / "github_refresh.json")
    args = ap.parse_args()

    cfg = json.loads((ROOT_DIR / "data/sources_config.json").read_text(encoding="utf-8"))
    orgs = {str(o).lower() for o in cfg.get("domain_orgs") or []}
    seeds = {str(s["repo"]).lower(): s for s in json.loads((ROOT_DIR / "data/seeds.json").read_text(encoding="utf-8"))}
    rows = json.loads((ROOT_DIR / "public/data/repos.json").read_text(encoding="utf-8"))["rows"]
    known = {str(r[0]).lower() for r in rows}
    now = datetime.now(timezone.utc)

    raw_path = CACHE_DIR / "discover_raw.json"  # every item seen, so a rerun after a taxonomy change needs no network
    raw: dict[str, dict[str, Any]] = json.loads(raw_path.read_text(encoding="utf-8")) if raw_path.exists() else {}
    done: set[str] = set(raw.pop("__done__", {}).get("queries", []))

    def save() -> None:
        write_json_atomic(raw_path, {**raw, "__done__": {"queries": sorted(done)}}, compact=True)

    def keep(item: dict[str, Any]) -> None:
        fields = ("full_name", "description", "stargazers_count", "forks_count", "language", "topics", "homepage", "archived", "fork", "created_at", "pushed_at")
        raw[str(item["full_name"]).lower()] = {**{k: item.get(k) for k in fields}, "license": {"spdx_id": (item.get("license") or {}).get("spdx_id")}}

    CACHE_DIR.mkdir(exist_ok=True)
    if args.seeds:
        todo = [s["repo"] for k, s in seeds.items() if k not in raw]
        for i in range(0, len(todo), 6):
            q = " ".join(f"repo:{r}" for r in todo[i:i + 6]) + " fork:true"
            res = rest_get(f"search/repositories?per_page=30&q={urllib.parse.quote(q)}")
            for item in (res or {}).get("items") or []:
                keep(item)
            time.sleep(SEARCH_INTERVAL)
        save()
        print("seeds not found:", sorted(s["repo"] for k, s in seeds.items() if k not in raw))

    queries = [] if args.no_queries else [str(q) for q in cfg.get("targeted_queries") or []]
    queries = [q for q in queries[: args.limit or None] if q not in done]
    pace, store = threading.Lock(), threading.Lock()

    def run(q: str) -> tuple[str, list[dict[str, Any]]]:
        found: list[dict[str, Any]] = []
        for page in range(1, MAX_PAGES + 1):
            with pace:  # one shared clock keeps all workers under 30 searches a minute
                time.sleep(SEARCH_INTERVAL)
            res = rest_get(f"search/repositories?per_page=100&page={page}&q={urllib.parse.quote(q + ' fork:false')}")
            items = (res or {}).get("items") or []
            found += items
            if len(items) < 100:
                break
        return q, found

    with ThreadPoolExecutor(max_workers=4) as pool:
        for n, (q, found) in enumerate(pool.map(run, queries), start=1):
            with store:
                for item in found:
                    keep(item)
                done.add(q)
                if n % 10 == 0:
                    save()
            print(f"[{n}/{len(queries)}] {q!r}: {len(found)}", flush=True)
    save()

    out = []
    for key, item in raw.items():
        seed = seeds.get(key)
        if key in known:
            continue  # the catalog row is richer (release, install command, star history)
        rec = to_record(item, {"seed"} if seed else {"topic"}, seed, orgs, now)
        if rec:
            out.append(rec)
    write_json_atomic(args.out, out, compact=True)
    print(f"Seen {len(raw)} repositories, {len(out)} new records -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
