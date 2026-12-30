"""
OpenHistPolIndex 8-Channel Exhaustive GitHub Crawler for history, digital humanities & political science.

Channels:
  1. Curated seeds (data/seeds.json)
  2. Curated + dynamically discovered Awesome Lists (REST README fetch)
  3. Domain organizations: DH infrastructures, archives, civic-tech & data projects, research groups (REST /users/{org}/repos + auto-org expansion)
  4. External registries: JOSS, crates.io, npm
  5. Preprint code links: arXiv papers (cs.DL, cs.CY, cs.SI, econ.GN, ...) whose abstract cites a GitHub repo
     (each repo gets an ``arxiv-<category>`` pseudo-topic used as a classification hint)
  6. Exhaustive GitHub GraphQL topic search (270 strict + 30 qualified ambiguous topics),
     recursively sharded by creation date whenever a query exceeds GitHub's 1,000-result cap
  7. Deep README & name/description precision search (zero-topic research code)
  8. Batched GraphQL hydration (40 repos/query) + weekly incremental diffing

Supports:
  --mode full    Full exhaustive crawl (recommended locally with `gh auth token`)
  --mode weekly  Fast weekly sync for GitHub Actions (incremental search + batched re-hydration)
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from collections.abc import Callable
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT_DIR / "data"
STATE_DIR = DATA_DIR / "state"
PUBLIC_DATA_DIR = ROOT_DIR / "public" / "data"
CACHE_DIR = ROOT_DIR / ".cache"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from normalizers import truncate_description  # noqa: E402
from taxonomy import (  # noqa: E402
    ARXIV_SUBCATEGORY,
    DOMAINS,
    DOMAIN_INDEX,
    MEGA_NON_DOMAIN_ORGS as TAXONOMY_MEGA_NON_DOMAIN_ORGS,
    SOURCES as TAXONOMY_SOURCES,
    SUBCATEGORY_INDEX,
    SUBCATEGORY_LIST,
    arxiv_topic,
    classify_repo,
    compute_quality_and_flags,
    days_since,
    normalize_source,
    score_relevance,
    weekly_new_sort_key,
)
from http_utils import (  # noqa: E402
    DEFAULT_USER_AGENT,
    ResponseTooLargeError,
    UnsafeURLError,
    read_response_bytes,
    safe_urlopen,
    write_json_atomic,
)
from normalizers import (  # noqa: E402
    normalize_homepage as canon_homepage,
    normalize_language as canon_language,
    normalize_license as canon_license,
)

VALID_SLUG_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")

GITHUB_URL_RE = re.compile(
    r"https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)",
    re.IGNORECASE,
)
# arXiv abstracts often drop the scheme: "github.com/owner/repo"
BARE_GITHUB_RE = re.compile(r"(?<![\w/.])github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", re.IGNORECASE)

NON_REPO_SEGMENTS = {
    "topics", "orgs", "users", "marketplace", "sponsors", "features", "enterprise",
    "pricing", "about", "login", "signup", "settings", "explore", "trending",
    "collections", "events", "security", "solutions", "apps", "search",
}

MEGA_NON_DOMAIN_ORGS = set(TAXONOMY_MEGA_NON_DOMAIN_ORGS) | {
    "scipy", "numpy", "pandas-dev", "matplotlib", "jupyter", "conda-forge",
    "github", "docker", "kubernetes", "rust-lang", "golang", "nodejs",
    "vercel", "netlify", "cloudflare", "oracle", "redhat", "canonical", "mozilla",
}

GRAPHQL_SEARCH_QUERY = """
query($q: String!, $cursor: String) {
  rateLimit { remaining resetAt }
  search(query: $q, type: REPOSITORY, first: 100, after: $cursor) {
    repositoryCount
    pageInfo { hasNextPage endCursor }
    nodes {
      ... on Repository {
        nameWithOwner
        description
        stargazerCount
        forkCount
        isArchived
        isFork
        createdAt
        pushedAt
        homepageUrl
        primaryLanguage { name }
        licenseInfo { spdxId }
        repositoryTopics(first: 15) { nodes { topic { name } } }
        latestRelease { tagName publishedAt }
      }
    }
  }
}
"""

# Full canonical source list: GitHub repos surfaced by SSH Open Marketplace/CRAN/Zenodo/... keep that provenance bit.
SOURCES = list(TAXONOMY_SOURCES)
SOURCE_BIT = {s: (1 << i) for i, s in enumerate(SOURCES)}

SEARCH_CAP = 1000          # GitHub search never returns more than 1,000 results per query
SHARD_TRIGGER = 980        # shard a bit below the cap to stay clear of count drift
GITHUB_EPOCH = date(2008, 1, 1)
# GraphQL search is billed in GraphQL points (not the 30/min REST search bucket); a few concurrent
# workers with a shared start-to-start pacing stay far below the 2,000 points/min secondary limit.
SEARCH_WORKERS = max(1, int(os.environ.get("CRAWLER_SEARCH_WORKERS", "4")))
SEARCH_INTERVAL = float(os.environ.get("CRAWLER_SEARCH_INTERVAL", "0.7"))
HYDRATE_WORKERS = max(1, int(os.environ.get("CRAWLER_HYDRATE_WORKERS", "4")))
HYDRATE_BATCH_SIZE = max(1, min(100, int(os.environ.get("CRAWLER_HYDRATE_BATCH_SIZE", "80"))))
DISCOVERY_WORKERS = max(1, int(os.environ.get("CRAWLER_DISCOVERY_WORKERS", "4")))

# Soft wall-clock budget for the discovery channels (minutes from crawler start). Once spent, the remaining
# search channels are skipped and the crawler moves straight to hydration and output, so a slow upstream API
# can never push the whole weekly job past its hard timeout and lose every result.
_DISCOVERY_DEADLINE: float | None = None
_DEADLINE_NOTED = [False]
_DEADLINE_LOCK = threading.Lock()


def set_discovery_budget(minutes: float) -> None:
    global _DISCOVERY_DEADLINE
    with _DEADLINE_LOCK:
        _DISCOVERY_DEADLINE = time.monotonic() + minutes * 60 if minutes > 0 else None
        _DEADLINE_NOTED[0] = False


def past_deadline() -> bool:
    if _DISCOVERY_DEADLINE is None or time.monotonic() < _DISCOVERY_DEADLINE:
        return False
    with _DEADLINE_LOCK:
        if not _DEADLINE_NOTED[0]:
            _DEADLINE_NOTED[0] = True
            print("::warning::Discovery budget spent; skipping remaining search channels and moving to hydration.", flush=True)
    return True


def get_github_token() -> str:
    for env_key in ("CRAWLER_TOKEN", "GH_PAT", "GITHUB_TOKEN"):
        val = os.environ.get(env_key, "").strip()
        if val:
            return val
    try:
        tok = subprocess.check_output(["gh", "auth", "token"], text=True, stderr=subprocess.DEVNULL).strip()
        if tok:
            return tok
    except Exception:
        pass
    raise RuntimeError("No GitHub token found in CRAWLER_TOKEN / GH_PAT / GITHUB_TOKEN or `gh auth token`.")


class HttpClient:
    def __init__(self, token: str):
        self.token = token
        self.gql_remaining = 5000
        self.gql_reset_at = ""
        self.search_calls = 0
        self._next_search_ts = 0.0
        self._pace_lock = threading.Lock()
        self._gql_lock = threading.Lock()
        self._gql_backoff_until = 0.0
        self._next_gql_ts = 0.0

    def search_pace(self, min_interval: float = SEARCH_INTERVAL) -> None:
        with self._pace_lock:
            now = time.monotonic()
            start = max(now, self._next_search_ts)
            self._next_search_ts = start + min_interval
            self.search_calls += 1
        if start > now:
            time.sleep(start - now)

    def _adaptive_gql_interval(self, remaining: int) -> float:
        if remaining >= 500:
            return 0.0
        if remaining >= 200:
            return 0.15
        if remaining >= 60:
            return 0.5
        return 1.0

    def wait_for_gql_budget(self) -> None:
        with self._gql_lock:
            now = time.monotonic()
            start = max(now, self._gql_backoff_until, self._next_gql_ts)
            interval = self._adaptive_gql_interval(self.gql_remaining)
            self._next_gql_ts = start + interval
        if start > now:
            time.sleep(start - now)

    def record_gql_backoff(self, wait_seconds: float, reason: str = "") -> float:
        wait_seconds = max(0.0, float(wait_seconds))
        log_msg = ""
        with self._gql_lock:
            now = time.monotonic()
            target = now + wait_seconds
            if target > self._gql_backoff_until:
                self._gql_backoff_until = target
                if reason:
                    log_msg = f"  [GraphQL] {reason}; pausing workers for {int(wait_seconds)}s..."
            effective_wait = max(0.0, self._gql_backoff_until - now)
        if log_msg:
            print(log_msg, flush=True)
        return effective_wait

    def update_gql_rate_limit(self, rl: dict[str, Any]) -> None:
        sleep_for = 0.0
        with self._gql_lock:
            if rl.get("remaining") is not None:
                self.gql_remaining = int(rl["remaining"])
            if rl.get("resetAt"):
                self.gql_reset_at = str(rl["resetAt"])
            remaining = self.gql_remaining
            reset_at = rl.get("resetAt")
        if remaining < 60 and reset_at:
            try:
                reset = datetime.strptime(str(reset_at), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
                wait = min(3700, max(5, int((reset - datetime.now(timezone.utc)).total_seconds()) + 5))
                sleep_for = self.record_gql_backoff(wait, f"point budget low ({remaining})")
            except ValueError:
                pass
        if sleep_for > 0:
            time.sleep(sleep_for)

    def request_raw(self, url: str, accept: str = "*/*", retries: int = 6, timeout: int = 60) -> str | None:
        headers = {"User-Agent": DEFAULT_USER_AGENT, "Accept": accept}
        for attempt in range(retries):
            req = urllib.request.Request(url, headers=headers)
            try:
                with safe_urlopen(req, timeout=timeout) as resp:
                    return read_response_bytes(resp).decode("utf-8", errors="replace")
            except (UnsafeURLError, ResponseTooLargeError):
                return None
            except urllib.error.HTTPError as e:
                if e.code in (404, 410, 451):
                    return None
                ra = e.headers.get("Retry-After") if e.headers else None
                wait = int(ra) + 1 if ra and ra.isdigit() else (30 * (attempt + 1) if e.code in (429, 503) else 5 * (attempt + 1))
                print(f"  [HTTP {e.code}] {urllib.parse.urlparse(url).netloc}: waiting {min(wait, 180)}s", flush=True)
                time.sleep(min(wait, 180))
            except Exception:
                time.sleep(min(30, 5 * (attempt + 1)))
        return None

    def request_json(
        self,
        url: str,
        method: str = "GET",
        body: dict[str, Any] | None = None,
        github_auth: bool = False,
        retries: int = 4,
    ) -> Any:
        headers = {"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"}
        if github_auth:
            headers["Authorization"] = f"Bearer {self.token}"
            headers["Accept"] = "application/vnd.github+json"
            headers["X-GitHub-Api-Version"] = "2022-11-28"
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        for attempt in range(retries):
            req = urllib.request.Request(url, data=data, headers=headers, method=method)
            try:
                with safe_urlopen(req, timeout=30) as resp:
                    raw = read_response_bytes(resp).decode("utf-8", errors="replace")
                    return json.loads(raw)
            except (UnsafeURLError, ResponseTooLargeError):
                return None
            except urllib.error.HTTPError as e:
                status = e.code
                if status in (404, 410, 451):
                    return None
                if status in (403, 429, 500, 502, 503, 504):
                    wait = min(20, 2 ** (attempt + 1))
                    if status in (403, 429):
                        retry_after = e.headers.get("Retry-After")
                        reset = e.headers.get("X-RateLimit-Reset")
                        remaining = e.headers.get("X-RateLimit-Remaining")
                        if retry_after and retry_after.isdigit():
                            wait = min(90, int(retry_after) + 1)
                        elif remaining == "0" and reset and reset.isdigit():
                            wait = max(5, min(900, int(reset) - int(time.time()) + 2))
                        else:
                            wait = 30
                    if github_auth and status in (403, 429) and url == "https://api.github.com/graphql":
                        wait = self.record_gql_backoff(wait, f"HTTP {status} rate limit")
                    print(f"  [HTTP {status}] waiting {int(wait)}s before retry ({attempt + 1}/{retries})...", flush=True)
                    time.sleep(wait)
                    continue
                return None
            except Exception:
                if attempt == retries - 1:
                    return None
                time.sleep(2 ** attempt)
        return None

    def graphql(self, query: str, variables: dict[str, Any] | None = None, is_search: bool = False) -> dict[str, Any]:
        payload: dict[str, Any] = {"query": query}
        if variables:
            payload["variables"] = variables
        for attempt in range(3):
            self.wait_for_gql_budget()
            if is_search:
                self.search_pace()
            res = self.request_json("https://api.github.com/graphql", method="POST", body=payload, github_auth=True)
            if not isinstance(res, dict):
                return {}
            errs = res.get("errors") or []
            if errs and not res.get("data") and any(
                "rate limit" in str(e.get("message", "")).lower() or "abuse" in str(e.get("message", "")).lower()
                for e in errs
            ):
                wait = self.record_gql_backoff(60.0, "secondary rate limit")
                if wait > 0:
                    time.sleep(wait)
                continue
            rl = (res.get("data") or {}).get("rateLimit")
            if rl and isinstance(rl, dict):
                self.update_gql_rate_limit(rl)
            return res
        return {}


def normalize_repo_node(node: dict[str, Any]) -> dict[str, Any] | None:
    if not node or not isinstance(node, dict):
        return None
    full_name = node.get("nameWithOwner")
    if not full_name or "/" not in full_name:
        return None
    topics = []
    rt = node.get("repositoryTopics") or {}
    for tnode in rt.get("nodes") or []:
        tname = ((tnode or {}).get("topic") or {}).get("name")
        if tname:
            topics.append(tname)
    rel = node.get("latestRelease") or {}
    lic = node.get("licenseInfo") or {}
    lang = node.get("primaryLanguage") or {}
    spdx = lic.get("spdxId") or ""
    if spdx == "NOASSERTION":
        spdx = ""
    return {
        "full_name": full_name,
        "description": (node.get("description") or "").strip(),
        "stars": int(node.get("stargazerCount") or 0),
        "forks": int(node.get("forkCount") or 0),
        "language": canon_language(lang.get("name") or ""),
        "license": canon_license(spdx),
        "is_archived": bool(node.get("isArchived")),
        "is_fork": bool(node.get("isFork")),
        "created_at": node.get("createdAt") or "",
        "pushed_at": node.get("pushedAt") or "",
        "homepage": canon_homepage(node.get("homepageUrl") or ""),
        "topics": topics,
        "release_tag": (rel.get("tagName") or "").strip(),
        "release_date": (rel.get("publishedAt") or "").strip(),
    }


def normalize_rest_repo(item: dict[str, Any]) -> dict[str, Any] | None:
    if not item or not isinstance(item, dict):
        return None
    full_name = item.get("full_name")
    if not full_name or "/" not in full_name:
        return None
    lic = item.get("license") or {}
    spdx = lic.get("spdx_id") or ""
    if spdx == "NOASSERTION":
        spdx = ""
    return {
        "full_name": full_name,
        "description": (item.get("description") or "").strip(),
        "stars": int(item.get("stargazers_count") or 0),
        "forks": int(item.get("forks_count") or 0),
        "language": canon_language(item.get("language") or ""),
        "license": canon_license(spdx),
        "is_archived": bool(item.get("archived")),
        "is_fork": bool(item.get("fork")),
        "created_at": item.get("created_at") or "",
        "pushed_at": item.get("pushed_at") or "",
        "homepage": canon_homepage(item.get("homepage") or ""),
        "topics": list(item.get("topics") or []),
        "release_tag": "",
        "release_date": "",
    }


def clean_repo_slug(owner: str, repo: str) -> str | None:
    owner = owner.strip()
    repo = repo.strip().rstrip(".,);:]}\"'")
    if repo.endswith(".git"):
        repo = repo[:-4]
    repo = repo.rstrip(".")
    if not owner or not repo:
        return None
    if owner.lower() in NON_REPO_SEGMENTS:
        return None
    if not re.match(r"^[A-Za-z0-9_.-]+$", owner) or not re.match(r"^[A-Za-z0-9_.-]+$", repo):
        return None
    if repo.lower() in {"issues", "pulls", "wiki", "releases", "actions", "blob", "tree"}:
        return None
    return f"{owner}/{repo}"


def extract_github_slugs(text: str) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for rx in (GITHUB_URL_RE, BARE_GITHUB_RE):
        for owner, repo in rx.findall(text or ""):
            slug = clean_repo_slug(owner, repo)
            if slug and slug.lower() not in seen:
                seen.add(slug.lower())
                out.append(slug)
    return out


class CrawlerState:
    def __init__(self) -> None:
        self.repos: dict[str, dict[str, Any]] = {}
        self.signals: dict[str, set[str]] = {}
        self.pending_slugs: dict[str, set[str]] = {}
        self.arxiv_cats: dict[str, set[str]] = {}
        # Renamed/transferred repos: old lower-cased slug -> canonical lower-cased slug. Written to
        # .cache/gh_aliases.json so the merge folds registry entries that still cite the old name.
        self.aliases: dict[str, str] = {}
        # Slugs GitHub returned nothing for (deleted, private, typo): not re-fetched on resume
        self.unresolved: set[str] = set()
        self.lock = threading.RLock()

    def add_repo(self, repo: dict[str, Any], signal: str) -> None:
        with self.lock:
            self._add_repo(repo, signal)

    def _add_repo(self, repo: dict[str, Any], signal: str) -> None:
        slug = repo["full_name"]
        key = slug.lower()
        existing = self.repos.get(key)
        if existing is None:
            self.repos[key] = repo
        else:
            # Prefer richer node (with release_tag or higher stars)
            if (repo.get("release_tag") and not existing.get("release_tag")) or (
                repo.get("stars", 0) > existing.get("stars", 0)
            ):
                if existing.get("readme_snippet") and not repo.get("readme_snippet"):
                    repo["readme_snippet"] = existing["readme_snippet"]
                self.repos[key] = repo
        self.signals.setdefault(key, set()).add(signal)

    def queue_slug(self, slug: str, signal: str) -> None:
        key = slug.lower()
        with self.lock:
            canonical = self.aliases.get(key)
            if canonical:
                self.signals.setdefault(canonical, set()).add(signal)
                if canonical in self.repos:
                    return
            self.signals.setdefault(key, set()).add(signal)
            if key not in self.repos and key not in self.unresolved:
                self.pending_slugs.setdefault(key, set()).add(slug)

    def add_arxiv_cat(self, slug: str, cat: str) -> None:
        with self.lock:
            self.arxiv_cats.setdefault(slug.lower(), set()).add(cat)

    def mark_unresolved(self, slug: str) -> None:
        with self.lock:
            self.unresolved.add(slug.lower())

    def record_hydrated_repo(self, requested_slug: str, norm: dict[str, Any], default_signal: str | None = None) -> None:
        with self.lock:
            old_key = requested_slug.lower()
            sigs = set(self.signals.get(old_key, set()))
            new_key = norm["full_name"].lower()
            # Renamed/transferred repos: carry signals & arXiv hints to the canonical slug
            if new_key != old_key:
                self.aliases[old_key] = new_key
                self.signals.setdefault(new_key, set()).update(sigs)
                if old_key in self.arxiv_cats:
                    self.arxiv_cats.setdefault(new_key, set()).update(self.arxiv_cats[old_key])
            for sig in (sigs or {default_signal or "seed"}):
                self._add_repo(norm, sig)


# ---------------------------------------------------------------------------
# GraphQL search with recursive date sharding
# ---------------------------------------------------------------------------

def run_graphql_search_all(
    client: HttpClient,
    query: str,
    max_pages: int = 10,
    start_cursor: str | None = None,
) -> tuple[int, list[dict[str, Any]], str | None]:
    items: list[dict[str, Any]] = []
    cursor = start_cursor
    total_count = 0
    last_next_cursor: str | None = None
    for _ in range(max_pages):
        res = client.graphql(GRAPHQL_SEARCH_QUERY, {"q": query, "cursor": cursor}, is_search=True)
        search = (res.get("data") or {}).get("search")
        if not search:
            break
        total_count = int(search.get("repositoryCount") or 0)
        for node in search.get("nodes") or []:
            norm = normalize_repo_node(node)
            if norm:
                items.append(norm)
        page_info = search.get("pageInfo") or {}
        if not page_info.get("hasNextPage"):
            last_next_cursor = None
            break
        last_next_cursor = page_info.get("endCursor")
        cursor = last_next_cursor
    return total_count, items, last_next_cursor


def _created_window(lo: date, hi: date) -> str:
    return f"created:{lo.isoformat()}..{hi.isoformat()}"


def exhaustive_search(
    client: HttpClient,
    base_query: str,
    state: CrawlerState,
    signal: str,
    lo: date | None = None,
    hi: date | None = None,
    page_budget: int = 10,
    _depth: int = 0,
    probe: tuple[int, list[dict[str, Any]], str | None] | None = None,
) -> int:
    """
    Collect every result of ``base_query`` despite GitHub's 1,000-result cap.

    The first page is fetched to read ``repositoryCount``. When the count fits under the cap we
    page through it, reusing the first page. Otherwise the creation-date window is split in half
    and each half is searched recursively, so even 10,000+ repo topics are harvested completely.
    """
    lo = lo or GITHUB_EPOCH
    hi = hi or datetime.now(timezone.utc).date()
    q = base_query if _depth == 0 else f"{base_query} {_created_window(lo, hi)}"
    total, items, next_cursor = probe if probe is not None else run_graphql_search_all(client, q, max_pages=1)
    if total == 0:
        return 0
    if total <= SHARD_TRIGGER or (hi - lo).days < 1:
        got = list(items)
        if next_cursor:
            _, rest, _ = run_graphql_search_all(client, q, max_pages=page_budget - 1, start_cursor=next_cursor)
            got.extend(rest)
        for it in got:
            state.add_repo(it, signal)
        return len(got)

    # Too many: split the creation window. Items from this probe page are kept too.
    for it in items:
        state.add_repo(it, signal)
    mid = lo + timedelta(days=(hi - lo).days // 2)
    n = exhaustive_search(client, base_query, state, signal, lo, mid, page_budget, _depth + 1)
    n += exhaustive_search(client, base_query, state, signal, mid + timedelta(days=1), hi, page_budget, _depth + 1)
    return n


# ---------------------------------------------------------------------------
# Discovery Channels
# ---------------------------------------------------------------------------

def channel_seeds(seeds: list[dict[str, Any]], state: CrawlerState) -> None:
    print(f"[Channel 1] Queuing {len(seeds)} curated seeds...", flush=True)
    for s in seeds:
        state.queue_slug(s["repo"], "seed")


def channel_awesome_lists(client: HttpClient, cfg: dict[str, Any], state: CrawlerState) -> None:
    dynamic_lists: list[str] = []
    for q in cfg.get("awesome_search_queries", []):
        _, found, _ = run_graphql_search_all(client, q, max_pages=1)
        dynamic_lists.extend(r["full_name"] for r in found if r["stars"] >= 5)
    all_lists = list(dict.fromkeys(list(cfg.get("awesome_lists", [])) + dynamic_lists))
    print(f"[Channel 2] Parsing {len(all_lists)} Awesome Lists...", flush=True)
    extracted = 0
    for slug in all_lists:
        state.queue_slug(slug, "awesome")
        data = client.request_json(f"https://api.github.com/repos/{slug}/readme", github_auth=True)
        if not data or "content" not in data:
            continue
        try:
            md = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
        except Exception:
            continue
        for owner, repo in GITHUB_URL_RE.findall(md):
            cleaned = clean_repo_slug(owner, repo)
            if cleaned and cleaned.lower() != slug.lower():
                state.queue_slug(cleaned, "awesome")
                extracted += 1
        time.sleep(0.1)
    print(f"  -> Extracted {extracted} repo links from Awesome Lists", flush=True)


def channel_domain_orgs(client: HttpClient, orgs: list[str], state: CrawlerState, label: str = "history & political-science organizations") -> None:
    print(f"[Channel 3] Crawling {len(orgs)} {label}...", flush=True)
    count = 0
    for idx, org in enumerate(orgs, 1):
        page = 1
        while page <= 8:
            url = f"https://api.github.com/users/{urllib.parse.quote(org)}/repos?per_page=100&type=owner&page={page}"
            items = client.request_json(url, github_auth=True)
            if not isinstance(items, list) or not items:
                break
            for it in items:
                norm = normalize_rest_repo(it)
                if norm and not norm["is_fork"]:
                    state.add_repo(norm, "org")
                    count += 1
            if len(items) < 100:
                break
            page += 1
        if idx % 50 == 0:
            print(f"  [Org {idx}/{len(orgs)}] repos={count}", flush=True)
        time.sleep(0.05)
    print(f"  -> Discovered {count} repos from {label}", flush=True)


def channel_external_registries(client: HttpClient, cfg: dict[str, Any], state: CrawlerState) -> None:
    print("[Channel 4] Querying JOSS, crates.io, and npm registries...", flush=True)
    joss_count = 0
    for tag in cfg.get("joss_tags", []):
        for page in range(1, 25):
            url = f"https://joss.theoj.org/papers/tagged/{urllib.parse.quote(tag)}.json?page={page}"
            arr = client.request_json(url)
            if not isinstance(arr, list) or not arr:
                break
            for paper in arr:
                repo_url = paper.get("software_repository") or ""
                m = GITHUB_URL_RE.search(repo_url)
                if m:
                    cleaned = clean_repo_slug(m.group(1), m.group(2))
                    if cleaned:
                        state.queue_slug(cleaned, "joss")
                        joss_count += 1
            if len(arr) < 10:
                break
            time.sleep(0.12)

    crates_count = 0
    pkg_installs: dict[str, str] = {}
    for q in cfg.get("crates_queries", []):
        for page in range(1, 4):
            url = f"https://crates.io/api/v1/crates?q={urllib.parse.quote(q)}&per_page=100&page={page}"
            d = client.request_json(url)
            crates = (d or {}).get("crates") or []
            if not crates:
                break
            for c in crates:
                repo_url = c.get("repository") or ""
                crate_id = (c.get("id") or c.get("name") or "").strip()
                m = GITHUB_URL_RE.search(repo_url)
                if m:
                    cleaned = clean_repo_slug(m.group(1), m.group(2))
                    if cleaned:
                        state.queue_slug(cleaned, "crates")
                        if crate_id:
                            pkg_installs.setdefault(cleaned.lower(), f"cargo add {crate_id}")
                        crates_count += 1
            if len(crates) < 100:
                break
            time.sleep(1.0)  # crates.io asks for <= 1 req/s

    npm_count = 0
    for q in cfg.get("npm_queries", []):
        url = f"https://registry.npmjs.org/-/v1/search?text={urllib.parse.quote(q)}&size=250"
        d = client.request_json(url)
        objs = (d or {}).get("objects") or []
        for obj in objs:
            pkg_obj = (obj or {}).get("package") or {}
            links = pkg_obj.get("links") or {}
            pkg_name = (pkg_obj.get("name") or "").strip()
            repo_url = links.get("repository") or ""
            m = GITHUB_URL_RE.search(repo_url)
            if m:
                cleaned = clean_repo_slug(m.group(1), m.group(2))
                if cleaned:
                    state.queue_slug(cleaned, "npm")
                    if pkg_name:
                        pkg_installs.setdefault(cleaned.lower(), f"npm install {pkg_name}")
                    npm_count += 1
        time.sleep(0.15)

    if pkg_installs:
        write_json_atomic(CACHE_DIR / "ext_pkg_installs.json", pkg_installs, compact=True)

    print(f"  -> Queued JOSS={joss_count}, crates.io={crates_count}, npm={npm_count}", flush=True)


ATOM_NS = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom", "os": "http://a9.com/-/spec/opensearch/1.1/"}


def parse_arxiv_feed(xml_text: str) -> tuple[int, list[dict[str, Any]]]:
    """Parse an arXiv Atom feed into (total_results, [{id, primary, cats, slugs}])."""
    if not xml_text:
        return 0, []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return 0, []
    total_el = root.find("os:totalResults", ATOM_NS)
    total = int(total_el.text) if total_el is not None and (total_el.text or "").isdigit() else 0
    entries = []
    for e in root.findall("a:entry", ATOM_NS):
        abs_text = " ".join(
            (el.text or "") for el in (e.find("a:summary", ATOM_NS), e.find("arxiv:comment", ATOM_NS)) if el is not None
        )
        # Abstracts wrap long URLs across lines: re-join "github.com/ owner/repo" fragments
        abs_text = re.sub(r"(github\.com/)\s+", r"\1", abs_text, flags=re.IGNORECASE)
        for link in e.findall("a:link", ATOM_NS):
            abs_text += " " + (link.get("href") or "")
        prim = e.find("arxiv:primary_category", ATOM_NS)
        cats = [c.get("term") or "" for c in e.findall("a:category", ATOM_NS)]
        entries.append({
            "id": ((e.findtext("a:id", default="", namespaces=ATOM_NS) or "").rsplit("/", 1)[-1]),
            "primary": prim.get("term") if prim is not None else "",
            "cats": [c for c in cats if c],
            "slugs": extract_github_slugs(abs_text),
        })
    return total, entries


def channel_arxiv(client: HttpClient, cfg: dict[str, Any], state: CrawlerState, mode: str) -> None:
    cats = cfg.get("arxiv_categories", [])
    per_cat_cap = 200 if mode == "weekly" else 2000
    print(f"[Channel 5] Mining arXiv abstracts/comments for GitHub code in {len(cats)} categories...", flush=True)
    found = 0
    papers = 0
    for cat in cats:
        start = 0
        page = 200
        while start < per_cat_cap:
            q = f'cat:{cat} AND (all:github OR abs:"github.com" OR co:"github.com")'
            url = (
                "https://export.arxiv.org/api/query?search_query=" + urllib.parse.quote(q)
                + f"&start={start}&max_results={page}&sortBy=submittedDate&sortOrder=descending"
            )
            xml_text = client.request_raw(url, accept="application/atom+xml")
            time.sleep(3.1)  # arXiv API etiquette: one request every 3 seconds
            if not xml_text:
                break
            total, entries = parse_arxiv_feed(xml_text)
            if not entries:
                break
            for ent in entries:
                papers += 1
                prim = str(ent["primary"]).lower()
                hint_cat = prim if prim in ARXIV_SUBCATEGORY else str(cat).lower()
                for slug in ent["slugs"]:
                    state.queue_slug(slug, "arxiv")
                    state.add_arxiv_cat(slug, hint_cat)
                    found += 1
            start += page
            if start >= total:
                break
    print(f"  -> {papers} arXiv papers, {found} GitHub links, {len(state.arxiv_cats)} unique repos", flush=True)


EXT_CACHE_FILES = ("ext_science_ai.json", "ext_forges_pkgs.json", "ext_ecosystems.json")


def channel_external_links(state: CrawlerState) -> None:
    """
    Queue GitHub repos that humanities & social-science registries, data archives and package indexes link to
    (SSH Open Marketplace, RSD, CRAN, R-universe, Dataverse, Zenodo, OpenAlex, PyPI, ...). They are hydrated as first-class GitHub records carrying the
    directory's provenance signal, instead of becoming thin non-GitHub stubs in the merge step.
    """
    queued = 0
    per_src: dict[str, int] = {}
    for fname in EXT_CACHE_FILES:
        path = CACHE_DIR / fname
        if not path.exists():
            continue
        try:
            records = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        for rec in records if isinstance(records, list) else []:
            gh = str(rec.get("github_url") or "")
            m = GITHUB_URL_RE.search(gh) or GITHUB_URL_RE.search(str(rec.get("url") or ""))
            if not m:
                continue
            slug = clean_repo_slug(m.group(1), m.group(2))
            src = normalize_source(rec.get("source")) or normalize_source(rec.get("platform"))
            if not slug or not src or src not in SOURCE_BIT:
                continue
            state.queue_slug(slug, src)
            queued += 1
            per_src[src] = per_src.get(src, 0) + 1
    if queued:
        print(f"[Channel 4b] Queued {queued} GitHub links from external directories {per_src}", flush=True)


def _cap_or_qualifier(qual: str, max_terms: int = 6) -> str:
    """GitHub Search rejects queries with >5 boolean OR operators; cap qualifier terms safely."""
    terms = [part.strip() for part in qual.split(" OR ") if part.strip()]
    return " OR ".join(terms[:max_terms])


def channel_topics(client: HttpClient, cfg: dict[str, Any], state: CrawlerState, mode: str) -> None:
    strict_topics = cfg.get("strict_topics", [])
    ambig_topics = cfg.get("ambiguous_topics", [])

    if mode == "weekly":
        since_date = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%d")
        print(
            f"[Channel 6 - Weekly] Incremental topic scan across {len(strict_topics)} topics "
            f"(pushed:>={since_date}, {SEARCH_WORKERS} workers)...",
            flush=True,
        )
        done = [0]

        def one_weekly_topic(t: str) -> None:
            if past_deadline():
                return
            exhaustive_search(client, f"topic:{t} pushed:>={since_date} fork:false", state, "topic", page_budget=4)
            with state.lock:
                done[0] += 1
                k = done[0]
                unique = len(state.repos)
            if k % 25 == 0 or k == len(strict_topics):
                print(
                    f"  [WeeklyTopic {k}/{len(strict_topics)}] unique={unique} gql_rem={getattr(client, 'gql_remaining', 5000)}",
                    flush=True,
                )

        with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
            list(pool.map(one_weekly_topic, strict_topics))
        return

    print(
        f"[Channel 6 - Full] {len(strict_topics)} strict topics + {len(ambig_topics)} qualified topics "
        f"(date-sharded, {SEARCH_WORKERS} workers)...",
        flush=True,
    )
    t0 = time.time()
    done = [0]

    def one_topic(t: str) -> None:
        if past_deadline():
            return
        q = f"topic:{t} fork:false"
        probe = run_graphql_search_all(client, q, max_pages=1)
        total = probe[0]
        if total > 3 * SEARCH_CAP:
            # Very large generic topics: drop 0–1 star homework dumps, harvest the rest completely
            n = exhaustive_search(client, f"{q} stars:>=2", state, "topic")
        else:
            n = exhaustive_search(client, q, state, "topic", probe=probe)
        with state.lock:
            done[0] += 1
            k = done[0]
        if k % 10 == 0 or k == len(strict_topics) or total > SEARCH_CAP:
            print(
                f"  [Topic {k}/{len(strict_topics)}] {t} total={total} +{n} unique={len(state.repos)} "
                f"searches={client.search_calls} gql_rem={client.gql_remaining} t={int(time.time() - t0)}s",
                flush=True,
            )

    def one_qualified(item: dict[str, str]) -> None:
        if past_deadline():
            return
        t = item["topic"]
        qual = _cap_or_qualifier(item["qualifier"], max_terms=6)
        cnt = exhaustive_search(client, f"topic:{t} ({qual}) fork:false stars:>=2", state, "topic")
        print(f"  [Qualified topic:{t}] +{cnt} (unique={len(state.repos)})", flush=True)

    with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
        list(pool.map(one_topic, strict_topics))
        list(pool.map(one_qualified, ambig_topics))


def channel_readme_deep_scan(client: HttpClient, queries: list[str], state: CrawlerState, mode: str) -> None:
    if mode == "weekly":
        since_date = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%d")
        weekly_queries = queries[:30]
        print(
            f"[Channel 7 - Weekly] Running {len(weekly_queries)} precision README queries "
            f"(pushed:>={since_date}, {SEARCH_WORKERS} workers)...",
            flush=True,
        )

        def one_weekly_query(q: str) -> None:
            if past_deadline():
                return
            _, items, _ = run_graphql_search_all(client, f"{q} pushed:>={since_date} fork:false", max_pages=2)
            for it in items:
                state.add_repo(it, "readme")

        with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
            list(pool.map(one_weekly_query, weekly_queries))
        return

    print(f"[Channel 7 - Full] Running {len(queries)} precision README queries (top 300 each)...", flush=True)

    def one_query(q: str) -> None:
        if past_deadline():
            return
        _, items, _ = run_graphql_search_all(client, f"{q} fork:false", max_pages=3)
        for it in items:
            state.add_repo(it, "readme")

    with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
        for idx, _ in enumerate(pool.map(one_query, queries), 1):
            if idx % 10 == 0 or idx == len(queries):
                print(f"  [README {idx}/{len(queries)}] unique_candidates={len(state.repos)} gql_rem={client.gql_remaining}", flush=True)


def targeted_queries_of_week(queries: list[str], week: int, share: int = 4) -> list[str]:
    """Every query runs once in `share` weeks, so the weekly job stays short and none is ever left out."""
    return [q for i, q in enumerate(queries) if i % share == week % share]


def channel_targeted(client: HttpClient, queries: list[str], state: CrawlerState, mode: str) -> None:
    """Narrow multilingual queries for thin subfields and regions (data/sources_config.json: targeted_queries)."""
    now = datetime.now(timezone.utc)
    if mode == "weekly":
        queries = targeted_queries_of_week(queries, now.isocalendar().week)
    before = len(state.repos)

    def one_query(q: str) -> None:
        if past_deadline():
            return
        _, items, _ = run_graphql_search_all(client, f"{q} fork:false", max_pages=2)
        for it in items:
            # Homework dumps answer narrow queries too: ask for a description and one sign of care
            if len(it.get("description") or "") >= 15 and (it.get("stars", 0) >= 1 or len(it.get("topics") or []) >= 2):
                state.add_repo(it, "topic")

    with ThreadPoolExecutor(max_workers=SEARCH_WORKERS) as pool:
        list(pool.map(one_query, queries))
    print(f"[Channel 8] {len(queries)} targeted queries: +{len(state.repos) - before} candidates", flush=True)


def _build_hydrate_query(chunk: list[str]) -> str:
    parts = ["rateLimit { remaining resetAt }"]
    for idx, slug in enumerate(chunk):
        owner, name = slug.split("/", 1)
        parts.append(
            f'r{idx}: repository(owner: "{owner}", name: "{name}") {{ '
            "nameWithOwner description stargazerCount forkCount isArchived isFork "
            "createdAt pushedAt homepageUrl primaryLanguage { name } "
            "licenseInfo { spdxId } "
            "repositoryTopics(first: 15) { nodes { topic { name } } } "
            "latestRelease { tagName publishedAt } "
            "}"
        )
    return "query {\n" + "\n".join(parts) + "\n}"


def hydrate_slugs_graphql(
    client: HttpClient,
    slugs: list[str],
    state: CrawlerState,
    default_signal: str | None = None,
    batch_size: int | None = None,
    max_workers: int | None = None,
) -> None:
    """
    Hydrate repo metadata in configurable batches via GraphQL aliases using a bounded worker pool.
    Handles partial errors gracefully (deleted/renamed repos return null in data) and automatically
    splits batches into smaller chunks on complexity, timeout, or partial response failures.
    """
    valid_slugs = [s.strip() for s in slugs if VALID_SLUG_RE.match(str(s or "").strip())]
    if not valid_slugs:
        return
    bsize = max(1, min(100, int(batch_size if batch_size is not None else HYDRATE_BATCH_SIZE)))
    workers = max(1, int(max_workers if max_workers is not None else HYDRATE_WORKERS))
    chunks = [valid_slugs[i : i + bsize] for i in range(0, len(valid_slugs), bsize)]
    print(
        f"[Channel 8] Hydrating {len(valid_slugs)} repos in {len(chunks)} batches "
        f"(batch_size={bsize}, workers={min(workers, len(chunks))}) via GraphQL...",
        flush=True,
    )

    progress = [0, 0]

    def process_chunk(chunk: list[str]) -> None:
        res = client.graphql(_build_hydrate_query(chunk))
        data = res.get("data") if isinstance(res, dict) else None
        if not isinstance(data, dict) or not data:
            if len(chunk) > 1:
                mid = len(chunk) // 2
                process_chunk(chunk[:mid])
                process_chunk(chunk[mid:])
            return

        missing: list[str] = []
        for idx, slug in enumerate(chunk):
            alias = f"r{idx}"
            if alias not in data:
                missing.append(slug)
                continue
            node = data.get(alias)
            if node is None:
                state.mark_unresolved(slug)
            else:
                norm = normalize_repo_node(node)
                if norm:
                    state.record_hydrated_repo(slug, norm, default_signal=default_signal)

        if missing:
            if len(missing) < len(chunk):
                process_chunk(missing)
            elif len(chunk) > 1:
                mid = len(chunk) // 2
                process_chunk(chunk[:mid])
                process_chunk(chunk[mid:])

    def run_top_batch(chunk: list[str]) -> None:
        process_chunk(chunk)
        with state.lock:
            progress[0] += 1
            progress[1] += len(chunk)
            done_batches, done_slugs = progress[0], progress[1]
            total_repos = len(state.repos)
        if done_batches % 25 == 0 or done_batches == len(chunks):
            print(
                f"  [Hydrate {done_slugs}/{len(valid_slugs)}] batches={done_batches}/{len(chunks)} "
                f"total_repos={total_repos} gql_rem={getattr(client, 'gql_remaining', 5000)}",
                flush=True,
            )

    if workers <= 1 or len(chunks) <= 1:
        for chunk in chunks:
            run_top_batch(chunk)
    else:
        with ThreadPoolExecutor(max_workers=min(workers, len(chunks))) as pool:
            list(pool.map(run_top_batch, chunks))


def enrich_sparse_readmes(client: HttpClient, slugs: list[str], state: CrawlerState) -> None:
    """
    For repos with empty topics and short/generic descriptions (common for paper code),
    fetch the first 1500 chars of README.md in batches of 30 so classification is accurate.
    """
    valid_slugs = [s.strip() for s in slugs if VALID_SLUG_RE.match(str(s or "").strip())]
    if not valid_slugs:
        return
    print(f"Enriching README snippets for {len(valid_slugs)} sparse-metadata repos...", flush=True)
    for i in range(0, len(valid_slugs), 30):
        chunk = valid_slugs[i : i + 30]
        parts = []
        for idx, slug in enumerate(chunk):
            owner, name = slug.split("/", 1)
            parts.append(
                f'r{idx}: repository(owner: "{owner}", name: "{name}") {{ '
                'readme: object(expression: "HEAD:README.md") { ... on Blob { text } } '
                "}"
            )
        res = client.graphql("query {\n" + "\n".join(parts) + "\n}")
        data = res.get("data") or {}
        for idx, slug in enumerate(chunk):
            node = data.get(f"r{idx}") or {}
            blob = node.get("readme") or {}
            txt = blob.get("text")
            rec = state.repos.get(slug.lower())
            if rec is not None:
                rec["readme_checked"] = True  # a resumed crawl must not fetch a missing README again
                if txt:
                    rec["readme_snippet"] = txt[:1500]
        time.sleep(0.18)


def auto_expand_orgs(client: HttpClient, existing_orgs: set[str], state: CrawlerState, domain_orgs: set[str], limit: int = 40) -> None:
    """Crawl owners that repeatedly show up with accepted domain repos but are not in the org list yet."""
    owner_counts: dict[str, int] = {}
    for key, repo in state.repos.items():
        if repo.get("stars", 0) < 3:
            continue
        owner = repo["full_name"].split("/")[0]
        ol = owner.lower()
        if ol in existing_orgs or ol in MEGA_NON_DOMAIN_ORGS:
            continue
        sigs = state.signals.get(key, set())
        if not (sigs & {"topic", "readme", "arxiv", "joss"}):
            continue
        ok, _, _ = score_relevance(repo, sigs, domain_orgs=domain_orgs)
        if ok:
            owner_counts[owner] = owner_counts.get(owner, 0) + 1

    top_owners = [o for o, c in sorted(owner_counts.items(), key=lambda kv: -kv[1]) if c >= 3][:limit]
    if top_owners:
        channel_domain_orgs(client, top_owners, state, label="newly discovered domain owners")


# ---------------------------------------------------------------------------
# Serialization & Weekly Changelog
# ---------------------------------------------------------------------------

def apply_arxiv_hints(state: CrawlerState) -> None:
    """Attach ``arxiv-<cat>`` pseudo-topics (front of the list so the 10-topic cap keeps them)."""
    for key, cats in state.arxiv_cats.items():
        repo = state.repos.get(key)
        if not repo:
            continue
        hints = [arxiv_topic(c) for c in sorted(cats)][:2]
        topics = [t for t in (repo.get("topics") or []) if t not in hints]
        repo["topics"] = hints + topics


def build_outputs(
    state: CrawlerState,
    seeds_map: dict[str, dict[str, Any]],
    domain_orgs: set[str],
    mode: str,
) -> None:
    now = datetime.now(timezone.utc)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = now.strftime("%Y-%m-%d")

    STATE_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    history_path = STATE_DIR / "repo_history.json"
    if history_path.exists():
        history: dict[str, dict[str, Any]] = json.loads(history_path.read_text(encoding="utf-8"))
    else:
        history = {}

    is_bootstrap = len(history) == 0
    apply_arxiv_hints(state)

    verified_records: list[dict[str, Any]] = []
    filtered_out = 0
    reject_reasons: dict[str, int] = {}

    for key, repo in state.repos.items():
        sigs = state.signals.get(key, set())
        seed_entry = seeds_map.get(key)
        accepted, rel_score, reason = score_relevance(repo, sigs, seed_entry=seed_entry, domain_orgs=domain_orgs)
        if not accepted:
            filtered_out += 1
            r0 = reason.split(":")[0]
            reject_reasons[r0] = reject_reasons.get(r0, 0) + 1
            continue

        primary_dom, doms, subs, is_awesome = classify_repo(repo, sigs, seed_entry=seed_entry)
        p_days = days_since(repo.get("pushed_at"), now)
        c_days = days_since(repo.get("created_at"), now)

        prev = history.get(key)
        if prev is None:
            first_seen = today_str
            stars_delta = 0
            if not is_bootstrap:
                repo["newly_discovered"] = True
        else:
            first_seen = prev.get("f", today_str)
            stars_delta = max(0, int(repo.get("stars") or 0) - int(prev.get("s") or 0))

        quality, flags = compute_quality_and_flags(
            repo,
            relevance_score=rel_score,
            pushed_days_ago=p_days,
            created_days_ago=c_days,
            signals=sigs,
            is_awesome=is_awesome,
        )

        history[key] = {"s": int(repo.get("stars") or 0), "f": first_seen}

        dom_mask = 0
        for d_id in doms:
            if d_id in DOMAIN_INDEX:
                dom_mask |= 1 << DOMAIN_INDEX[d_id]
        src_mask = 0
        for s_name in sigs:
            base_s = s_name.split(":")[0]
            if base_s in SOURCE_BIT:
                src_mask |= SOURCE_BIT[base_s]
        sub_idxs = [SUBCATEGORY_INDEX[s] for s in subs if s in SUBCATEGORY_INDEX]

        verified_records.append(
            {
                "full_name": repo["full_name"],
                "desc": truncate_description(repo.get("description") or "", max_len=280),
                "stars": int(repo.get("stars") or 0),
                "forks": int(repo.get("forks") or 0),
                "language": repo.get("language") or "Other",
                "license": repo.get("license") or "",
                "pushed_days": p_days,
                "created_date": (repo.get("created_at") or "")[:10],
                "flags": flags,
                "primary_dom_idx": DOMAIN_INDEX[primary_dom],
                "dom_mask": dom_mask,
                "sub_idxs": sub_idxs,
                "src_mask": src_mask,
                "topics": [t for t in (repo.get("topics") or [])[:10]],
                "homepage": repo.get("homepage") or "",
                "release_tag": repo.get("release_tag") or "",
                "release_date": (repo.get("release_date") or "")[:10],
                "stars_delta": stars_delta,
                "quality": quality,
                "first_seen": first_seen,
            }
        )

    verified_records.sort(key=lambda r: (-r["quality"], -r["stars"], r["full_name"].lower()))

    lang_counts: dict[str, int] = {}
    lic_counts: dict[str, int] = {}
    dom_counts = [0] * len(DOMAINS)
    sub_counts = [0] * len(SUBCATEGORY_LIST)
    channel_stats = {s: 0 for s in SOURCES}

    for r in verified_records:
        lang_counts[r["language"]] = lang_counts.get(r["language"], 0) + 1
        lic_counts[r["license"]] = lic_counts.get(r["license"], 0) + 1
        for di in range(len(DOMAINS)):
            if r["dom_mask"] & (1 << di):
                dom_counts[di] += 1
        for si in r["sub_idxs"]:
            sub_counts[si] += 1
        for si_idx, s_name in enumerate(SOURCES):
            if r["src_mask"] & (1 << si_idx):
                channel_stats[s_name] += 1

    lang_list = [k for k, _ in sorted(lang_counts.items(), key=lambda kv: (-kv[1], kv[0]))]
    lang_idx_map = {k: i for i, k in enumerate(lang_list)}

    non_empty_lics = [k for k, _ in sorted(lic_counts.items(), key=lambda kv: (-kv[1], kv[0])) if k]
    lic_list = [""] + non_empty_lics
    lic_idx_map = {k: i for i, k in enumerate(lic_list)}

    rows = []
    for r in verified_records:
        rows.append(
            [
                r["full_name"], r["desc"], r["stars"], r["forks"],
                lang_idx_map[r["language"]], lic_idx_map.get(r["license"], 0),
                r["pushed_days"], r["created_date"], r["flags"], r["primary_dom_idx"],
                r["dom_mask"], r["sub_idxs"], r["src_mask"], r["topics"], r["homepage"],
                r["release_tag"], r["stars_delta"], r["quality"],
            ]
        )

    days_ahead = (7 - now.weekday()) % 7 or 7
    next_mon = (now + timedelta(days=days_ahead)).replace(hour=3, minute=0, second=0, microsecond=0)

    domains_meta = []
    for di, d in enumerate(DOMAINS):
        subs_meta = []
        for s in d["subcategories"]:
            s_idx = SUBCATEGORY_INDEX[s["id"]]
            subs_meta.append({**s, "count": sub_counts[s_idx]})
        domains_meta.append(
            {
                "id": d["id"], "name_zh": d["name_zh"], "name_en": d["name_en"],
                "desc_zh": d["desc_zh"], "desc_en": d["desc_en"], "icon": d["icon"],
                "count": dom_counts[di], "subcategories": subs_meta,
            }
        )

    weekly_new = [r for r in verified_records if r["flags"] & 2]
    niche_gems = [r for r in verified_records if r["flags"] & 4]
    rising_repos = sorted([r for r in verified_records if r["stars_delta"] > 0], key=lambda x: (-x["stars_delta"], -x["stars"]))
    if not rising_repos:
        rising_repos = sorted([r for r in verified_records if r["pushed_days"] <= 14], key=lambda x: (-x["quality"], -x["stars"]))

    recent_releases = sorted(
        [r for r in verified_records if r["release_tag"] and r["release_date"]],
        key=lambda x: (x["release_date"], x["stars"]),
        reverse=True,
    )

    meta_out = {
        "v": 1,
        "generated_at": now_iso,
        "next_scheduled_sync": next_mon.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "run_mode": mode,
        "total_repos": len(verified_records),
        "total_candidates_scanned": len(state.repos),
        "filtered_out_count": filtered_out,
        "weekly_new_count": len(weekly_new),
        "weekly_rising_count": len(rising_repos),
        "niche_gems_count": len(niche_gems),
        "domains": domains_meta,
        "languages": [{"name": l, "count": lang_counts[l]} for l in lang_list],
        "licenses": [{"name": l or "Unspecified", "count": lic_counts.get(l, 0)} for l in lic_list],
        "sources": SOURCES,
        "channel_stats": channel_stats,
    }

    repos_out = {
        "v": 1,
        "fields": [
            "fullName", "desc", "stars", "forks", "langIdx", "licIdx",
            "pushedDays", "createdDate", "flags", "primaryDomIdx", "domMask",
            "subIdxs", "srcMask", "topics", "homepage", "releaseTag",
            "starsDelta", "quality",
        ],
        "rows": rows,
    }

    changelog_path = PUBLIC_DATA_DIR / "weekly_changelog.json"
    prev_history_log: list[dict[str, Any]] = []
    if changelog_path.exists():
        try:
            prev_history_log = json.loads(changelog_path.read_text(encoding="utf-8")).get("sync_history") or []
        except Exception:
            prev_history_log = []

    sync_entry = {
        "date": today_str,
        "mode": mode,
        "total_repos": len(verified_records),
        "new_count": len(weekly_new),
        "rising_count": len(rising_repos),
    }
    sync_history = ([sync_entry] + [h for h in prev_history_log if h.get("date") != today_str])[:24]

    def compact_digest(r: dict[str, Any]) -> dict[str, Any]:
        return {
            "full_name": r["full_name"], "desc": r["desc"], "stars": r["stars"],
            "stars_delta": r["stars_delta"], "language": r["language"],
            "domain": DOMAINS[r["primary_dom_idx"]]["id"], "release_tag": r["release_tag"],
            "release_date": r["release_date"], "pushed_days": r["pushed_days"],
            "created_date": r["created_date"], "flags": r["flags"],
        }

    changelog_out = {
        "generated_at": now_iso,
        "run_mode": mode,
        "summary": sync_entry,
        "new_repos": [compact_digest(r) for r in sorted(weekly_new, key=lambda x: weekly_new_sort_key(x, now))[:100]],
        "rising_repos": [compact_digest(r) for r in rising_repos[:100]],
        "recent_releases": [compact_digest(r) for r in recent_releases[:100]],
        "niche_highlights": [compact_digest(r) for r in sorted(niche_gems, key=lambda x: (x["pushed_days"], -x["quality"]))[:60]],
        "sync_history": sync_history,
    }

    write_json_atomic(PUBLIC_DATA_DIR / "meta.json", meta_out, compact=True)
    write_json_atomic(PUBLIC_DATA_DIR / "repos.json", repos_out, compact=True)
    write_json_atomic(changelog_path, changelog_out, indent=2)
    write_json_atomic(history_path, history, compact=True)

    print(
        f"DONE! Verified={len(verified_records)} | FilteredOut={filtered_out} {reject_reasons} | "
        f"NicheGems={len(niche_gems)} | repos.json={((PUBLIC_DATA_DIR / 'repos.json').stat().st_size / (1024*1024)):.2f} MB",
        flush=True,
    )


def write_aliases(state: CrawlerState) -> None:
    """Old -> canonical slug map for renamed repos, read by merge_all_platforms.py."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    (CACHE_DIR / "gh_aliases.json").write_text(
        json.dumps(dict(sorted(state.aliases.items())), ensure_ascii=False, indent=0), encoding="utf-8"
    )
    if state.aliases:
        print(f"Recorded {len(state.aliases)} renamed-repo aliases -> .cache/gh_aliases.json", flush=True)


def save_checkpoint(state: CrawlerState, phase: str) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cp = {
        "phase": phase,
        "repos": state.repos,
        "signals": {k: sorted(v) for k, v in state.signals.items()},
        "pending_slugs": {k: sorted(v) for k, v in state.pending_slugs.items()},
        "arxiv_cats": {k: sorted(v) for k, v in state.arxiv_cats.items()},
        "aliases": state.aliases,
        "unresolved": sorted(state.unresolved),
    }
    (CACHE_DIR / "crawl_checkpoint.json").write_text(json.dumps(cp, ensure_ascii=False), encoding="utf-8")


def load_checkpoint(state: CrawlerState) -> str:
    p = CACHE_DIR / "crawl_checkpoint.json"
    if not p.exists():
        return ""
    cp = json.loads(p.read_text(encoding="utf-8"))
    state.repos = cp.get("repos") or {}
    state.signals = {k: set(v) for k, v in (cp.get("signals") or {}).items()}
    state.pending_slugs = {k: set(v) for k, v in (cp.get("pending_slugs") or {}).items()}
    state.arxiv_cats = {k: set(v) for k, v in (cp.get("arxiv_cats") or {}).items()}
    state.aliases = dict(cp.get("aliases") or {})
    state.unresolved = set(cp.get("unresolved") or [])
    return cp.get("phase") or ""


PHASES = ["channels_1_5", "channel_6", "channel_7", "hydrated"]


def run_discovery_channels(
    tasks: list[tuple[str, Callable[[], None]]],
    max_workers: int | None = None,
) -> None:
    """Execute independent discovery channels concurrently with a bounded worker pool."""
    if not tasks:
        return
    workers = max(1, int(max_workers if max_workers is not None else DISCOVERY_WORKERS))
    if workers <= 1 or len(tasks) <= 1:
        for _, fn in tasks:
            fn()
        return
    with ThreadPoolExecutor(max_workers=min(workers, len(tasks))) as pool:
        futures = [pool.submit(fn) for _, fn in tasks]
        for fut in futures:
            fut.result()


def main() -> None:
    parser = argparse.ArgumentParser(description="OpenHistPolIndex 8-Channel GitHub Crawler")
    parser.add_argument("--mode", choices=["full", "weekly"], default="full")
    parser.add_argument("--resume", action="store_true", help="Resume a full crawl from .cache/crawl_checkpoint.json")
    args = parser.parse_args()

    token = get_github_token()
    client = HttpClient(token)

    seeds_list: list[dict[str, Any]] = json.loads((DATA_DIR / "seeds.json").read_text(encoding="utf-8"))
    seeds_map = {s["repo"].lower(): s for s in seeds_list}
    cfg: dict[str, Any] = json.loads((DATA_DIR / "sources_config.json").read_text(encoding="utf-8"))
    domain_orgs = set(cfg.get("domain_orgs", []))

    set_discovery_budget(float(os.environ.get("CRAWLER_DISCOVERY_BUDGET_MIN", "60" if args.mode == "weekly" else "170")))
    state = CrawlerState()
    done_phase = load_checkpoint(state) if (args.resume and args.mode == "full") else ""
    done_idx = PHASES.index(done_phase) if done_phase in PHASES else -1
    if done_phase:
        print(f"[Resume] checkpoint phase={done_phase}, repos={len(state.repos)}", flush=True)

    # In weekly mode, pre-load existing catalog slugs so we refresh & preserve all existing verified repos
    existing_repos_file = PUBLIC_DATA_DIR / "repos.json"
    if args.mode == "weekly" and existing_repos_file.exists():
        try:
            existing_data = json.loads(existing_repos_file.read_text(encoding="utf-8"))
            existing_vocab = existing_data.get("topicsVocab") if isinstance(existing_data.get("topicsVocab"), list) else None
            meta_sources = SOURCES
            meta_file = PUBLIC_DATA_DIR / "meta.json"
            if meta_file.exists():
                meta_sources = json.loads(meta_file.read_text(encoding="utf-8")).get("sources") or SOURCES
            for row in existing_data.get("rows", []):
                # Skip non-GitHub rows in v2 catalogs (platformIdx != 0)
                if len(row) > 18 and int(row[18]) != 0:
                    continue
                slug = row[0]
                src_mask = int(row[12])
                for si_idx, s_name in enumerate(meta_sources):
                    if src_mask & (1 << si_idx) and s_name in SOURCE_BIT:
                        state.queue_slug(slug, s_name)
                for raw_t in row[13] or []:
                    if isinstance(raw_t, int) and not isinstance(raw_t, bool):
                        if existing_vocab and 0 <= raw_t < len(existing_vocab):
                            t = existing_vocab[raw_t]
                        else:
                            continue
                    else:
                        t = raw_t
                    if str(t).startswith("arxiv-"):
                        # keep arXiv hints across weekly syncs
                        cat = str(t)[6:]
                        for real in ARXIV_SUBCATEGORY:
                            if arxiv_topic(real) == str(t):
                                cat = real
                        state.arxiv_cats.setdefault(slug.lower(), set()).add(cat)
                if slug.lower() not in state.signals:
                    state.queue_slug(slug, "topic")
            print(f"[Weekly Preload] Queued {len(state.pending_slugs)} existing repos for batched re-hydration.", flush=True)
        except Exception as e:
            print(f"[Weekly Preload] Warning: could not read existing repos.json ({e})", flush=True)

    if done_idx < 0:
        channel_seeds(seeds_list, state)

        def _github_discovery() -> None:
            channel_awesome_lists(client, cfg, state)
            channel_domain_orgs(client, cfg.get("domain_orgs", []), state)

        run_discovery_channels([
            ("github_discovery", _github_discovery),
            ("external_registries", lambda: channel_external_registries(client, cfg, state)),
            ("arxiv", lambda: channel_arxiv(client, cfg, state, args.mode)),
        ])
        if args.mode == "full":
            save_checkpoint(state, "channels_1_5")

    if done_idx < 1:
        channel_topics(client, cfg, state, args.mode)
        if args.mode == "full":
            save_checkpoint(state, "channel_6")

    if done_idx < 2:
        channel_readme_deep_scan(client, cfg.get("readme_queries", []), state, args.mode)
        channel_targeted(client, cfg.get("targeted_queries", []), state, args.mode)
        if args.mode == "full":
            if not past_deadline():
                auto_expand_orgs(client, {o.lower() for o in domain_orgs}, state, domain_orgs, limit=40)
            save_checkpoint(state, "channel_7")

    # Always (also on --resume): re-queue curated seeds (cheap, and seeds may be added mid-crawl) and pick up
    # GitHub links from external crawls; only slugs not hydrated yet are fetched below
    if done_idx >= 0:
        channel_seeds(seeds_list, state)
    channel_external_links(state)
    if True:
        to_hydrate = [
            next(iter(slug_set))
            for key, slug_set in state.pending_slugs.items()
            if key not in state.repos and key not in state.unresolved and state.aliases.get(key) not in state.repos
        ]
        hydrate_slugs_graphql(client, to_hydrate, state)
        write_aliases(state)

        sparse_slugs = [
            r["full_name"]
            for key, r in state.repos.items()
            if not r.get("topics")
            and len(r.get("description") or "") < 65
            and not r.get("readme_snippet")
            and not r.get("readme_checked")
            and (state.signals.get(key, set()) & {"seed", "org", "joss", "awesome", "arxiv", "sshoc", "rsd", "proghist", "cran", "runiverse", "zenodo", "dataverse", "openalex"})
        ][: (600 if args.mode == "weekly" else 3000)]
        enrich_sparse_readmes(client, sparse_slugs, state)
        if args.mode == "full":
            save_checkpoint(state, "hydrated")

    build_outputs(state, seeds_map, domain_orgs, args.mode)


if __name__ == "__main__":
    main()
