"""
Shared helpers for the OpenHistPolIndex non-GitHub crawlers (Python 3.12 stdlib only).

Every external connector emits records in one schema (see ``make_record``) so that
scripts/merge_all_platforms.py can deduplicate them against GitHub and each other.
"""

from __future__ import annotations

import concurrent.futures
import html
import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))
from http_utils import (  # noqa: E402
    DEFAULT_MAX_BYTES,
    DEFAULT_USER_AGENT,
    ResponseTooLargeError,
    UnsafeURLError,
    close_pooled_connections,
    read_response_bytes,
    safe_urlopen,
    write_json_atomic,
)
from normalizers import normalize_homepage  # noqa: E402
from normalizers import normalize_language as canon_language  # noqa: E402
from normalizers import normalize_license as canon_license  # noqa: E402
from normalizers import sanitize_install_cmd  # noqa: E402

ROOT_DIR = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT_DIR / ".cache"

_TAG_BLOCK_RE = re.compile(r"</?(?:p|br|div|li|tr|h[1-6]|dd|dt)[^>]*>", re.I)
_TAG_ANY_RE = re.compile(r"<[^>]+>")
_MD_LINK_RE = re.compile(r"\[([^\]]+)\]\((?:[^)]+)\)")
_WS_RE = re.compile(r"\s+")
_DATE_YMD_RE = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
_DATE_YM_RE = re.compile(r"(\d{4})-(\d{2})")
_DATE_Y_RE = re.compile(r"\b(19\d{2}|20\d{2})\b")
_GITHUB_URL_RE = re.compile(r"https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", re.I)
_GITHUB_INVALID_OWNERS = {
    "topics", "orgs", "settings", "search", "sponsors", "about", "features", "login", "signup",
    "site", "marketplace", "explore", "collections", "trending", "notifications", "pulls",
    "issues", "pricing", "security", "enterprise", "apps", "actions", "codespaces", "copilot",
}

# Junk that shows up in every keyword search of generic registries
GENERIC_TRAP_RE = re.compile(
    r"\b(?:wordpress|shopify|woocommerce|minecraft|roblox|discord[- ]bot|telegram[- ]bot|"
    r"cryptocurrenc\w*|blockchain|erc20|solidity|ethereum|web3|bitcoin|solana|forex|trading bot|"
    r"stable[- ]diffusion|waifu|anime|hentai|nsfw|lora adapter|roleplay|chatbot persona|"
    r"unity3d|unreal engine|game ?jam|godot|phaser|three\.js game|vtuber|"
    r"quantumult|post[- ]quantum|kyber|dilithium|kde plasma|plasmoid|"
    r"astrology|horoscope|tarot|numerology|ad[- ]?block\w*|ad[- ]list|blocklist|pi-hole|adguard)\b",
    re.I,
)


# Broad prefilter for generic registries: history, digital humanities, heritage and political science.
# Records that pass still go through taxonomy.score_relevance in the merge step.
DOMAIN_TERMS_RE = re.compile(
    r"\b(?:histor\w*|historian\w*|archiv(?:e|es|al|ist\w*|ing)|heritage|museum\w*|librar(?:y|ies) collections?|"
    r"digital humanities|digital-humanities|humanities|manuscript\w*|palaeograph\w*|paleograph\w*|epigraph\w*|"
    r"papyr\w*|inscription\w*|medieval|early modern|antiquity|ancient|classical (?:chinese|latin|greek)|latin|"
    r"tei|iiif|scholarly edition\w*|digital edition\w*|philolog\w*|ocr|htr|handwritten text|"
    r"newspapers?|gazetteer\w*|toponym\w*|place ?names?|historical maps?|georeferenc\w*|archaeolog\w*|"
    r"numismat\w*|genealog\w*|census\w*|demograph\w*|prosopograph\w*|correspondence|chronolog\w*|"
    r"calendar conversion|cultural|glam|politic\w*|polit(?:y|ies)|election\w*|electoral|vot(?:e|es|er|ers|ing)|"
    r"ballot\w*|parliament\w*|legislat\w*|congress\w*|senate|lawmakers?|political parties|manifesto\w*|government\w*|"
    r"democra\w*|autocra\w*|governance|public policy|policy agendas?|public opinion|survey\w*|poll(?:s|ing)|"
    r"conjoint|conflict\w*|war|wars|violence|protest\w*|terroris\w*|international relations|diploma\w*|"
    r"treat(?:y|ies)|constitution\w*|courts?|judicial|supreme court|legal|law|laws|civic|"
    r"campaign finance|lobbying|corruption|social science\w*|sociolog\w*|computational social|"
    r"causal inference|text as data|topic models?|propaganda|misinformation|disinformation|fact[- ]check\w*)\b",
    re.I,
)


# Everyday software senses of domain words ("shell history", "merge conflict", "WAR file", "upvote")
SOFTWARE_SENSE_RE = re.compile(
    r"\b(?:shell|bash|zsh|fish|command|cli|browser|browsing|git|commit|version|revision|edit|undo|redo|chat|"
    r"clipboard|search|navigation|session|transaction|order|purchase|watch|price|call|location|message|"
    r"conversation|terminal|query|playback|download|scroll|router|routing|state|file|workout)[- ]histor(?:y|ies)\b|"
    r"\bhistory(?:\.js| api| stack| management| tracking| file| log| buffer| mode)\b|"
    r"\bmerge[- ]conflicts?\b|\bconflict(?:s)? resolution\b|\bdependency conflicts?\b|"
    r"\b(?:java )?war files?\b|\.war\b|\b(?:up|down)[- ]?vot(?:e|es|ing)\b|"
    r"\b(?:tennis|basketball|food|badminton) courts?\b|\bpower[- ]laws?\b|\bmoore'?s law\b|"
    r"\b(?:third|3rd)[- ]part(?:y|ies)\b|\bcultural fit\b|\bleader[- ]elections?\b|\braft\b",
    re.I,
)


def is_domain(*texts: Any) -> bool:
    text = SOFTWARE_SENSE_RE.sub(" ", " ".join(str(t or "") for t in texts))
    return bool(DOMAIN_TERMS_RE.search(text))


def clean_html(text: Any, max_len: int = 420) -> str:
    if not text:
        return ""
    s = _TAG_BLOCK_RE.sub(" ", str(text))
    s = _TAG_ANY_RE.sub("", s)
    s = _MD_LINK_RE.sub(r"\1", s)
    s = html.unescape(s)
    s = _WS_RE.sub(" ", s).strip()
    if len(s) > max_len:
        s = s[: max_len - 1].rstrip(" ,;:-") + "…"
    return s


def norm_date(val: Any) -> str:
    if not val:
        return ""
    s = str(val).strip()
    for rx, fmt in ((_DATE_YMD_RE, "{0}-{1}-{2}"), (_DATE_YM_RE, "{0}-{1}-01")):
        m = rx.search(s)
        if m:
            return fmt.format(*m.groups())
    m = _DATE_Y_RE.search(s)
    return f"{m.group(1)}-01-01" if m else ""


def norm_topics(raw_topics: list[Any], limit: int = 10) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for t in raw_topics or []:
        if not t:
            continue
        s = clean_html(str(t), max_len=48).lower()
        s = re.sub(r"[^a-z0-9+._ -]", "", s)
        s = re.sub(r"[\s_]+", "-", s).strip("-")
        if not s or len(s) < 2 or len(s) > 40:
            continue
        if s in ("none", "null", "other", "general", "software", "region-us", "regionus", "en"):
            continue
        if s.startswith(("license", "arxiv:", "doi:", "dataset:", "base-model", "endpoints", "autotrain")):
            continue
        if s not in seen:
            seen.add(s)
            out.append(s)
            if len(out) >= limit:
                break
    return out


def extract_github_url(*candidates: Any) -> str:
    """Return canonical https://github.com/<owner>/<repo> from any strings/lists/dicts."""
    texts: list[str] = []

    def walk(c: Any) -> None:
        if not c:
            return
        if isinstance(c, str):
            texts.append(c)
        elif isinstance(c, (list, tuple)):
            for item in c:
                walk(item)
        elif isinstance(c, dict):
            for v in c.values():
                walk(v)

    for c in candidates:
        walk(c)
    for text in texts:
        for m in _GITHUB_URL_RE.finditer(text):
            owner, repo = m.group(1), m.group(2)
            if owner.lower() in _GITHUB_INVALID_OWNERS:
                continue
            repo = repo.rstrip(".,;:)]}'\"")
            if repo.lower().endswith(".git"):
                repo = repo[:-4]
            if not repo or repo.lower() in ("issues", "pulls", "releases", "wiki", "blob", "tree"):
                continue
            return f"https://github.com/{owner}/{repo}"
    return ""


def make_record(
    *,
    rec_id: str,
    full_name: str,
    platform: str,
    source: str,
    url: str,
    github_url: str = "",
    description: str = "",
    stars: int = 0,
    forks: int = 0,
    downloads: int = 0,
    language: str = "",
    license_str: str = "",
    topics: list[str] | None = None,
    homepage: str = "",
    release_tag: str = "",
    created_at: str = "",
    pushed_at: str = "",
    install_cmd: str = "",
    is_peer_reviewed: bool = False,
) -> dict[str, Any]:
    clean_topics = norm_topics(topics or [], limit=10)
    clean_install_cmd = sanitize_install_cmd(install_cmd)
    lang = canon_language(language or "", platform=platform, url=url, topics=clean_topics, install_cmd=clean_install_cmd)
    return {
        "id": str(rec_id).strip(),
        "full_name": str(full_name).strip(),
        "platform": platform,
        "source": source,
        "url": str(url).strip(),
        "github_url": str(github_url or "").strip(),
        "description": clean_html(description, max_len=420),
        "stars": max(0, int(stars or 0)),
        "forks": max(0, int(forks or 0)),
        "downloads": max(0, int(downloads or 0)),
        "language": lang,
        "license": canon_license(str(license_str or "")),
        "topics": clean_topics,
        "homepage": normalize_homepage(homepage),
        "release_tag": str(release_tag or "").strip()[:32],
        "created_at": norm_date(created_at),
        "pushed_at": norm_date(pushed_at or created_at),
        "install_cmd": clean_install_cmd,
        "is_peer_reviewed": bool(is_peer_reviewed),
    }


# ---------------------------------------------------------------------------
# HTTP (stdlib keep-alive pool via safe_urlopen, thread-safe polite pacing)
# ---------------------------------------------------------------------------

_last_hit_lock = threading.Lock()
_last_hit: dict[str, float] = {}


def _pace(url: str, min_interval: float) -> None:
    if min_interval <= 0:
        return
    host = urllib.parse.urlparse(url).netloc.lower()
    with _last_hit_lock:
        now = time.monotonic()
        last = _last_hit.get(host)
        target = now if last is None else max(now, last + min_interval)
        wait = target - now
        _last_hit[host] = target
    if wait > 0:
        time.sleep(wait)


def http_get_text(
    url: str,
    *,
    timeout: int = 40,
    retries: int = 3,
    accept: str = "application/json, text/html;q=0.9, */*;q=0.8",
    headers: dict[str, str] | None = None,
    min_interval: float = 0.25,
    max_bytes: int = DEFAULT_MAX_BYTES,
    allow_http: bool = False,
    allowed_hosts: set[str] | frozenset[str] | tuple[str, ...] | None = None,
) -> str:
    hdrs = {"User-Agent": DEFAULT_USER_AGENT, "Accept": accept}
    if headers:
        hdrs.update(headers)
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        _pace(url, min_interval)
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with safe_urlopen(
                req,
                timeout=timeout,
                allow_http=allow_http,
                allowed_hosts=allowed_hosts,
            ) as resp:
                return read_response_bytes(resp, max_bytes=max_bytes).decode("utf-8", errors="replace")
        except (UnsafeURLError, ResponseTooLargeError):
            raise
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code in (429, 500, 502, 503, 504) and attempt < retries:
                ra = e.headers.get("Retry-After") if e.headers else None
                time.sleep(min(90.0, float(ra) + 1.0) if (ra and ra.isdigit()) else 6.0 * (attempt + 1))
                continue
            raise
        except Exception as e:  # network hiccup
            last_err = e
            if attempt < retries:
                time.sleep(2.0 * (attempt + 1))
                continue
            raise
    assert last_err is not None
    raise last_err


def http_get_json(url: str, **kw: Any) -> Any:
    kw.setdefault("accept", "application/json")
    return json.loads(http_get_text(url, **kw))


# ---------------------------------------------------------------------------
# Connector orchestration
# ---------------------------------------------------------------------------

Connector = Callable[[str], list[dict[str, Any]]]


def run_connectors(
    script_name: str,
    connectors: list[tuple[str, Connector]],
    mode: str,
    out_path: Path,
    selected: set[str] | None = None,
    workers: int = 6,
) -> int:
    active = [(n, fn) for n, fn in connectors if selected is None or n in selected]
    if not active:
        print("No matching sources selected.", file=sys.stderr)
        return 1
    print(
        f"OpenHistPolIndex {script_name} starting (mode={mode}, sources={len(active)}) at "
        f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%SZ')}",
        flush=True,
    )
    t_start = time.monotonic()
    results: dict[str, list[dict[str, Any]]] = {}
    errors: dict[str, str] = {}

    def run_one(name: str, fn: Connector) -> tuple[str, list[dict[str, Any]], str]:
        t0 = time.monotonic()
        try:
            recs = fn(mode)
            print(f"[done] {name:<12} -> {len(recs):>5} records ({time.monotonic() - t0:.1f}s)", flush=True)
            return name, recs, ""
        except Exception as e:  # one failing host never sinks the others
            print(f"[FAIL] {name:<12} -> 0 records ({time.monotonic() - t0:.1f}s): {type(e).__name__}: {e}", flush=True)
            return name, [], f"{type(e).__name__}: {e}"

    with concurrent.futures.ThreadPoolExecutor(max_workers=min(workers, len(active))) as pool:
        for name, recs, err in pool.map(lambda nf: run_one(*nf), active):
            results[name] = recs
            if err:
                errors[name] = err

    # Keep previous output for failed (or not selected) connectors so one outage never drops a platform
    previous: dict[str, list[dict[str, Any]]] = {}
    if (errors or selected is not None) and out_path.exists():
        try:
            for rec in json.loads(out_path.read_text(encoding="utf-8")):
                previous.setdefault(str(rec.get("_connector") or ""), []).append(rec)
        except Exception:
            previous = {}

    all_records: list[dict[str, Any]] = []
    seen: set[str] = set()
    counts: dict[str, int] = {}
    for name, _ in active:
        recs = results.get(name) or (previous.get(name, []) if name in errors else [])
        kept = 0
        for rec in recs:
            rid = rec.get("id")
            if not rid or rid in seen or not rec.get("url") or not rec.get("full_name"):
                continue
            seen.add(rid)
            rec["_connector"] = name
            all_records.append(rec)
            kept += 1
        counts[name] = kept
    if selected is not None:
        for name, _ in connectors:
            if name in selected:
                continue
            for rec in previous.get(name, []):
                rid = rec.get("id")
                if rid and rid not in seen:
                    seen.add(rid)
                    all_records.append(rec)

    write_json_atomic(out_path, all_records, compact=True)
    gh = sum(1 for r in all_records if r.get("github_url"))
    print(f"\n=== {script_name} summary ===", flush=True)
    for name, cnt in counts.items():
        note = f"  [ERR: {errors[name]}] (kept previous snapshot)" if name in errors else ""
        print(f"  {name:<12}: {cnt:>6}{note}", flush=True)
    print(f"  TOTAL       : {len(all_records):>6} records ({gh} with github_url) -> {out_path} in {time.monotonic() - t_start:.0f}s", flush=True)
    return 0
