#!/usr/bin/env python3
"""
OpenHistPolIndex — Research Registries, Data Archives, Teaching Hubs, AI Hub & Journals Crawler.

Writes normalized records to `.cache/ext_science_ai.json` (Python 3.12 stdlib only).

Sources (10):
  1. SSH Open Marketplace — tools/services + datasets for the social     platform=registries   source=sshoc
     sciences & humanities (EOSC)
  2. Research Software Directory + Helmholtz RSD (history/politics subset) platform=registries   source=rsd
  3. Programming Historian — peer-reviewed lessons (EN/ES/FR/PT)          platform=lessons      source=proghist
  4. CRAN task views: CausalInference, OfficialStatistics, NLP, ...      platform=cran         source=cran
  5. R-universe topic search (political-science, digital-humanities, ...) platform=cran         source=runiverse
  6. Stata SSC archive (RePEc bocode), politics/history/survey subset     platform=stata        source=stata
  7. Dataverse installations (Harvard, Borealis, DataverseNL, AUSSDA)     platform=dataverse    source=dataverse
  8. Zenodo software records (history / political-science queries)       platform=zenodo       source=zenodo
  9. Hugging Face Hub (historical-language & political-text models/data)  platform=huggingface  source=huggingface
 10. OpenAlex — data & software papers (Journal of Open Humanities Data,  platform=journals     source=openalex
     Research Data Journal for the Humanities and Social Sciences)

Citation counts (OpenAlex cited_by_count) are stored in `stars`; the front end labels them as citations
for the `journals` platform. Every record is still re-checked by taxonomy.score_relevance at merge time.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ext_common import (  # noqa: E402
    CACHE_DIR,
    GENERIC_TRAP_RE,
    clean_html,
    extract_github_url,
    http_get_json,
    http_get_text,
    is_domain,
    make_record,
    run_connectors,
)

DEFAULT_OUT = CACHE_DIR / "ext_science_ai.json"


def _first_http(field: str) -> str:
    for tok in re.split(r"[\s,;]+", field or ""):
        if tok.startswith("http"):
            return tok.rstrip(",;.)")
    return ""


def _safe_gh(*candidates: Any) -> str:
    return extract_github_url(*candidates)


# ---------------------------------------------------------------------------
# 1. SSH Open Marketplace
# ---------------------------------------------------------------------------

SSHOC_API = "https://marketplace-api.sshopencloud.eu/api"
SSHOC_WEB = "https://marketplace.sshopencloud.eu"


def _sshoc_props(item: dict[str, Any]) -> tuple[list[str], str, str]:
    """Return (keywords, license, extra text) from the marketplace property list."""
    kws: list[str] = []
    lic = ""
    extra: list[str] = []
    for prop in item.get("properties") or []:
        if not isinstance(prop, dict):
            continue
        code = str((prop.get("type") or {}).get("code") or "")
        concept = prop.get("concept") or {}
        val = str(concept.get("label") or prop.get("value") or "").strip()
        if not val:
            continue
        if code in ("keyword", "activity", "discipline", "object-type"):
            kws.append(val)
            if code in ("activity", "discipline"):
                extra.append(val)
        elif code == "license" and not lic:
            lic = val
    return kws, lic, " ".join(extra)


def crawl_sshoc(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    per = 100
    for endpoint, key, kind in (("tools-services", "tools", "tool-or-service"), ("datasets", "datasets", "dataset")):
        # The whole marketplace is small (~5k items), so every run reads all of it
        for page in range(1, 61):
            try:
                d = http_get_json(f"{SSHOC_API}/{endpoint}?page={page}&perpage={per}", min_interval=0.4, timeout=90)
            except Exception as e:
                print(f"  [sshoc] {endpoint} page {page} failed: {e}", flush=True)
                break
            items = (d or {}).get(key) or []
            for it in items:
                pid = str(it.get("persistentId") or "")
                label = clean_html(it.get("label"), 120)
                if not pid or not label or pid in out:
                    continue
                if str(it.get("status") or "approved") != "approved":
                    continue
                desc = clean_html(it.get("description"), 420)
                kws, lic, extra = _sshoc_props(it)
                text = f"{label} {desc} {' '.join(kws)} {extra}"
                if not is_domain(text) or GENERIC_TRAP_RE.search(text):
                    continue
                urls = [str(u) for u in (it.get("accessibleAt") or []) if u]
                out[pid] = make_record(
                    rec_id=f"sshoc:{pid}",
                    full_name=f"sshoc:{label}",
                    platform="registries",
                    source="sshoc",
                    url=f"{SSHOC_WEB}/{kind}/{pid}",
                    github_url=_safe_gh(urls, it.get("description") or ""),
                    description=desc,
                    license_str=lic,
                    topics=kws[:8] + (["dataset"] if kind == "dataset" else []),
                    homepage=urls[0] if urls else "",
                    pushed_at=str(it.get("lastInfoUpdate") or ""),
                )
            pages = int((d or {}).get("pages") or 0)
            if not items or (pages and page >= pages):
                break
    return list(out.values())


# ---------------------------------------------------------------------------
# 2. Research Software Directory (+ Helmholtz)
# ---------------------------------------------------------------------------

def _crawl_one_rsd(base: str, label: str) -> list[dict[str, Any]]:
    sw = http_get_json(f"{base}/api/v1/software?select=id,slug,brand_name,short_statement,get_started_url&is_published=eq.true&limit=5000")
    try:
        repos = http_get_json(f"{base}/api/v1/repository_url?select=software,url&limit=10000")
    except Exception:
        repos = []
    try:
        kws = http_get_json(f"{base}/api/v1/keyword_for_software?select=software,keyword(value)&limit=50000")
    except Exception:
        kws = []
    repo_by_sw = {r.get("software"): r.get("url") for r in repos or []}
    kw_by_sw: dict[str, list[str]] = {}
    for k in kws or []:
        val = ((k.get("keyword") or {}).get("value") or "").strip()
        if val:
            kw_by_sw.setdefault(k.get("software"), []).append(val)
    out = []
    for s in sw or []:
        name = str(s.get("brand_name") or "").strip()
        desc = s.get("short_statement") or ""
        topics = kw_by_sw.get(s.get("id"), [])
        if not name or not is_domain(name, desc, " ".join(topics)):
            continue
        repo = str(repo_by_sw.get(s.get("id")) or "")
        out.append(make_record(
            rec_id=f"{label}:{s.get('slug')}",
            full_name=f"{label}:{name}",
            platform="registries",
            source="rsd",
            url=f"{base}/software/{s.get('slug')}",
            github_url=extract_github_url(repo, s.get("get_started_url") or ""),
            description=desc,
            topics=topics[:10],
            homepage=s.get("get_started_url") or "",
        ))
    return out


def crawl_rsd(mode: str) -> list[dict[str, Any]]:
    out = []
    for base, label in (("https://research-software-directory.org", "rsd"), ("https://helmholtz.software", "helmholtz")):
        try:
            out.extend(_crawl_one_rsd(base, label))
        except Exception as e:
            print(f"  [rsd] {base} failed: {e}", flush=True)
    return out


# ---------------------------------------------------------------------------
# 3. Programming Historian lessons
# ---------------------------------------------------------------------------

PH_LANGS = {"en": "lessons", "es": "lecciones", "fr": "lecons", "pt": "licoes"}
_PH_LI_RE = re.compile(r"<li\b([^>]*)>(.*?)</li>", re.S | re.I)
_PH_ATTR_RE = re.compile(r'data-([a-z]+)="([^"]*)"')
_PH_LINK_RE = re.compile(r'<a[^>]+href="(/(?:en|es|fr|pt)/[a-z]+/([a-z0-9][a-z0-9-]*))/?"[^>]*>(.*?)</a>', re.S | re.I)
_PH_ABS_RE = re.compile(r'<div class="abstract">(.*?)</div>', re.S | re.I)


def parse_proghist_directory(page: str, lang: str, folder: str) -> list[dict[str, Any]]:
    recs: list[dict[str, Any]] = []
    seen: set[str] = set()
    for attrs, body in _PH_LI_RE.findall(page):
        m = _PH_LINK_RE.search(body)
        if not m:
            continue
        path, slug, title_html = m.group(1), m.group(2), m.group(3)
        if not path.startswith(f"/{lang}/{folder}/") or slug in seen:
            continue
        title = clean_html(title_html, 160)
        if not title or len(title) < 4:
            continue
        seen.add(slug)
        data = dict(_PH_ATTR_RE.findall(attrs))
        abstract = clean_html((_PH_ABS_RE.search(body) or [None, ""])[1], 380) or clean_html(body, 380)
        if abstract.startswith(title):
            abstract = abstract[len(title):].strip(" .:-")
        topics = [t for t in (data.get("topics") or "").split() if t]
        if data.get("activity"):
            topics.append(data["activity"])
        recs.append(make_record(
            rec_id=f"proghist:{lang}:{slug}",
            full_name=f"proghist:{title}",
            platform="lessons",
            source="proghist",
            url=f"https://programminghistorian.org{path}",
            description=f"Programming Historian lesson ({lang.upper()}): {abstract}" if abstract else f"Programming Historian lesson ({lang.upper()})",
            license_str="CC-BY-4.0",
            topics=topics[:8] + ["programming-historian", "tutorial"],
            created_at=data.get("date") or "",
            is_peer_reviewed=True,  # every lesson passes open peer review before publication
        ))
    return recs


def crawl_proghist(mode: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for lang, folder in PH_LANGS.items():
        url = f"https://programminghistorian.org/{lang}/{folder}/"
        try:
            page = http_get_text(url, accept="text/html", min_interval=1.0, timeout=60)
        except Exception as e:
            print(f"  [proghist] {lang} failed: {e}", flush=True)
            continue
        recs = parse_proghist_directory(page, lang, folder)
        print(f"  [proghist] {lang}: {len(recs)} lessons", flush=True)
        out.extend(recs)
    if not out:
        raise RuntimeError("no Programming Historian lesson directory parsed")
    return out


# ---------------------------------------------------------------------------
# 4/5. CRAN task views + R-universe topic search
# ---------------------------------------------------------------------------

# view → keep every package (True) or only those whose text names the domain (False)
CRAN_TASK_VIEWS: dict[str, bool] = {
    "CausalInference": True,
    "OfficialStatistics": True,
    "NaturalLanguageProcessing": False,
    "Psychometrics": False,
    "Spatial": False,
    "SpatioTemporal": False,
    "MissingData": False,
    "Bayesian": False,
    "WebTechnologies": False,
}
CRAN_STRICT_RE = re.compile(
    r"\b(?:histor\w*|politic\w*|election\w*|electoral|vot(?:e|es|er|ers|ing)|ballot\w*|parliament\w*|legislat\w*|"
    r"congress\w*|parties|manifesto\w*|democra\w*|governance|survey\w*|census\w*|public opinion|conflict\w*|"
    r"protest\w*|archiv\w*|humanities|text as data|topic model\w*|corpus|corpora|gazetteer\w*|"
    r"social scien\w*|ideal point\w*|roll[- ]call|redistrict\w*|treat(?:y|ies)|court\w*|constitution\w*)\b",
    re.I,
)


def crawl_cran(mode: str) -> list[dict[str, Any]]:
    pkgs: dict[str, str] = {}
    for view in CRAN_TASK_VIEWS:
        try:
            html = http_get_text(f"https://cran.r-project.org/web/views/{view}.html", accept="text/html", min_interval=0.5)
        except Exception as e:
            print(f"  [cran] task view {view} failed: {e}", flush=True)
            continue
        for m in re.finditer(r'href="\.\./packages/([A-Za-z][A-Za-z0-9.]*)/index\.html"', html):
            pkgs.setdefault(m.group(1), view)
    if not pkgs:
        raise RuntimeError("no CRAN task view reachable")
    names = sorted(pkgs)
    meta: dict[str, Any] = {}
    downloads: dict[str, int] = {}
    for i in range(0, len(names), 50):
        chunk = names[i : i + 50]
        try:
            d = http_get_json("https://crandb.r-pkg.org/-/latest?keys=" + urllib.parse.quote(json.dumps(chunk)), min_interval=0.3)
            if isinstance(d, dict):
                meta.update(d)
        except Exception as e:
            print(f"  [cran] crandb chunk {i} failed: {e}", flush=True)
        try:
            dl = http_get_json("https://cranlogs.r-pkg.org/downloads/total/last-month/" + ",".join(chunk), min_interval=0.3)
            for row in dl if isinstance(dl, list) else []:
                downloads[str(row.get("package"))] = int(row.get("downloads") or 0)
        except Exception:
            pass
    out = []
    for name in names:
        m = meta.get(name)
        if not isinstance(m, dict):
            continue
        title = clean_html(m.get("Title"), 180)
        body = clean_html(m.get("Description"), 360)
        desc = f"{title}: {body}" if title and body and title.lower() not in body.lower() else (body or title)
        view = pkgs[name]
        if not CRAN_TASK_VIEWS.get(view, False) and not CRAN_STRICT_RE.search(f"{name} {desc}"):
            continue
        url_field = str(m.get("URL") or "")
        out.append(make_record(
            rec_id=f"cran:{name.lower()}",
            full_name=f"cran:{name}",
            platform="cran",
            source="cran",
            url=f"https://cran.r-project.org/package={name}",
            github_url=extract_github_url(url_field, m.get("BugReports") or ""),
            description=desc,
            downloads=downloads.get(name, 0),
            language="R",
            license_str=str(m.get("License") or ""),
            topics=["cran", "r-package", f"ctv-{view.lower()}"],
            homepage=_first_http(url_field),
            release_tag=str(m.get("Version") or ""),
            pushed_at=str(m.get("Date/Publication") or m.get("date") or ""),
            install_cmd=f'install.packages("{name}")',
        ))
    return out


RUNIVERSE_QUERIES = [
    "topic:political-science", "topic:politics", "topic:elections", "topic:election-data", "topic:voting",
    "topic:public-opinion", "topic:survey-data", "topic:survey-research", "topic:parliament", "topic:legislative-data",
    "topic:international-relations", "topic:conflict-data", "topic:peace-research", "topic:democracy",
    "topic:digital-humanities", "topic:history", "topic:historical-data", "topic:economic-history", "topic:archives",
    "topic:text-as-data", "topic:quanteda", "topic:social-science", "topic:computational-social-science",
    "topic:causal-inference", "topic:census", "topic:redistricting", "topic:tei",
    "political science", "elections", "parliament", "historical data", "digital humanities", "public opinion survey",
]


def crawl_runiverse(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    limit = 100 if mode == "weekly" else 250
    for q in RUNIVERSE_QUERIES:
        url = f"https://r-universe.dev/api/search?q={urllib.parse.quote(q)}&limit={limit}"
        try:
            d = http_get_json(url, min_interval=0.4, timeout=60)
        except Exception as e:
            print(f"  [runiverse] {q} failed: {e}", flush=True)
            continue
        for r in (d or {}).get("results") or []:
            pkg = str(r.get("Package") or "").strip()
            user = str(r.get("_user") or "").strip()
            if not pkg or not user:
                continue
            key = pkg.lower()
            if key in out:
                continue
            title = clean_html(r.get("Title"), 180)
            body = clean_html(r.get("Description"), 360)
            desc = f"{title}: {body}" if title and body and title.lower() not in body.lower() else (body or title)
            topics = [t for t in (r.get("topics") or []) if isinstance(t, str)]
            # Free-text queries are broad: keep only packages whose own text names the domain
            if not q.startswith("topic:") and not CRAN_STRICT_RE.search(f"{pkg} {desc} {' '.join(topics)}"):
                continue
            if GENERIC_TRAP_RE.search(f"{pkg} {desc}"):
                continue
            updated = r.get("updated")
            pushed = ""
            if isinstance(updated, (int, float)) and updated > 0:
                pushed = datetime.fromtimestamp(float(updated), tz=timezone.utc).strftime("%Y-%m-%d")
            out[key] = make_record(
                rec_id=f"cran:{key}",
                full_name=f"cran:{pkg}",
                platform="cran",
                source="runiverse",
                url=f"https://{user}.r-universe.dev/{pkg}",
                github_url=extract_github_url(str(r.get("RemoteUrl") or ""), str(r.get("URL") or ""), str(r.get("Description") or "")),
                description=desc,
                stars=int(r.get("stars") or 0),
                language="R",
                license_str=str(r.get("License") or ""),
                topics=topics[:8] + ["r-universe"],
                pushed_at=pushed,
                install_cmd=f'install.packages("{pkg}", repos = c("https://{user}.r-universe.dev", "https://cloud.r-project.org"))',
            )
    return list(out.values())


# ---------------------------------------------------------------------------
# 6. Stata SSC archive (RePEc bocode)
# ---------------------------------------------------------------------------

_BOC_ITEM_RE = re.compile(
    r'<a\s[^>]*?href=["\']?(?:https?://ideas\.repec\.org)?/c/boc/bocode/(s\d+)\.html["\']?[^>]*>(.*?)</a>',
    re.S | re.I,
)
STATA_DOMAIN_RE = re.compile(
    r"\b(?:politic\w*|election\w*|electoral|vot(?:e|es|er|ers|ing)|ballot\w*|parliament\w*|legislat\w*|"
    r"part(?:y|ies)|democra\w*|regime\w*|conflict\w*|war|wars|dyad\w*|international relations|alliance\w*|"
    r"survey\w*|poll\w*|conjoint|list experiment|census\w*|histor\w*|cliometric\w*|occupation\w*|hisco|"
    r"demograph\w*|ideal point\w*|nominate|roll[- ]call|polariz\w*|segregation|social mobility|"
    r"synthetic control|difference[- ]in[- ]differences|regression discontinuity|event study|"
    r"country codes?|corruption|governance)\b",
    re.I,
)


def parse_bocode_listing(html: str) -> list[dict[str, Any]]:
    recs: list[dict[str, Any]] = []
    seen: set[str] = set()
    for handle, raw_title in _BOC_ITEM_RE.findall(html):
        title = clean_html(raw_title, 220)
        if handle in seen or not title:
            continue
        name, _, rest = title.partition(":")
        name = name.strip()
        rest = rest.strip() or title
        if not STATA_DOMAIN_RE.search(rest):
            continue
        seen.add(handle)
        cmd = name.lower() if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{1,31}", name) else ""
        recs.append(make_record(
            rec_id=f"ssc:{handle}",
            full_name=f"ssc:{name or handle}",
            platform="stata",
            source="stata",
            url=f"https://ideas.repec.org/c/boc/bocode/{handle}.html",
            description=rest[0].upper() + rest[1:],
            language="Stata",
            topics=["stata", "ssc"],
            install_cmd=f"ssc install {cmd}" if cmd else "",
        ))
    return recs


def crawl_stata(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    max_pages = 3 if mode == "weekly" else 40
    for page in range(1, max_pages + 1):
        url = "https://ideas.repec.org/s/boc/bocode.html" if page == 1 else f"https://ideas.repec.org/s/boc/bocode{page}.html"
        try:
            html = http_get_text(url, accept="text/html", min_interval=1.0, timeout=60)
        except Exception as e:
            if page == 1:
                raise
            print(f"  [stata] stop at page {page}: {e}", flush=True)
            break
        if "/c/boc/bocode/" not in html:
            break
        for rec in parse_bocode_listing(html):
            out.setdefault(rec["id"], rec)
    return list(out.values())


# ---------------------------------------------------------------------------
# 7. Dataverse installations
# ---------------------------------------------------------------------------

DATAVERSE_HOSTS = {
    "dataverse.harvard.edu": "Harvard Dataverse",
    "borealisdata.ca": "Borealis",
    "dataverse.nl": "DataverseNL",
    "data.aussda.at": "AUSSDA",
}
DATAVERSE_QUERIES = [
    "election results", "electoral data", "election study", "roll call votes", "legislative behavior",
    "parliamentary debates", "party manifestos", "political parties dataset", "public opinion survey",
    "democracy index", "regime data", "armed conflict data", "conflict events", "protest events",
    "international relations dataset", "treaties dataset", "constitutions", "judicial decisions",
    "campaign finance", "lobbying", "corruption index", "government spending", "policy agendas",
    "historical census", "historical statistics", "economic history", "historical gis", "historical maps",
    "gazetteer", "prosopography", "archival records", "digitized newspapers", "colonial", "medieval",
    "early modern", "ancient history", "oral history", "digital humanities", "text corpus politics",
]
REPLICATION_RE = re.compile(r"^\s*replication (?:data|files?|materials?|code|archive|package)\b", re.I)


def crawl_dataverse(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    pages = 1 if mode == "weekly" else 2
    for host, label in DATAVERSE_HOSTS.items():
        got = 0
        for q in DATAVERSE_QUERIES:
            for page in range(pages):
                url = (
                    f"https://{host}/api/search?q={urllib.parse.quote(q)}&type=dataset&per_page=100"
                    f"&start={page * 100}"
                )
                try:
                    d = http_get_json(url, min_interval=0.6, timeout=60)
                except Exception as e:
                    print(f"  [dataverse] {host} '{q}' failed: {e}", flush=True)
                    break
                items = ((d or {}).get("data") or {}).get("items") or []
                for it in items:
                    gid = str(it.get("global_id") or "")
                    name = clean_html(it.get("name"), 200)
                    if not gid or not name or gid in out:
                        continue
                    # Per-article replication packages swamp every query; the index keeps reusable datasets
                    if REPLICATION_RE.search(name):
                        continue
                    desc = clean_html(it.get("description"), 420)
                    kws = [str(k) for k in (it.get("keywords") or []) if k]
                    subjects = [str(s) for s in (it.get("subjects") or []) if s]
                    if len(desc) < 30 or not is_domain(name, desc, " ".join(kws)):
                        continue
                    out[gid] = make_record(
                        rec_id=f"dataverse:{gid.lower()}",
                        full_name=f"dataverse:{name}",
                        platform="dataverse",
                        source="dataverse",
                        url=str(it.get("url") or f"https://{host}/dataset.xhtml?persistentId={gid}"),
                        github_url=_safe_gh(it.get("description") or ""),
                        description=f"{desc} ({label})",
                        topics=kws[:6] + [s.lower() for s in subjects[:2]] + ["dataset", "dataverse"],
                        release_tag=f"V{it.get('majorVersion')}" if it.get("majorVersion") else "",
                        created_at=str(it.get("published_at") or it.get("createdAt") or ""),
                        pushed_at=str(it.get("updatedAt") or it.get("published_at") or ""),
                    )
                    got += 1
                if len(items) < 100:
                    break
        print(f"  [dataverse] {host}: {got} datasets", flush=True)
    return list(out.values())


# ---------------------------------------------------------------------------
# 8. Zenodo
# ---------------------------------------------------------------------------

ZENODO_QUERIES = [
    '"digital humanities"', "TEI XML", "IIIF", "historical OCR", "handwritten text recognition", "scholarly edition",
    "historical newspapers", "historical maps", "gazetteer", "prosopography", "archival", "web archive",
    "cultural heritage", "computational history", "historical linguistics", "stylometry", "text reuse",
    '"political science"', "elections", "electoral", "parliament", "legislative", "roll call", "manifesto",
    "public opinion", "survey weighting", "conjoint", "conflict data", "international relations",
    "democracy", "text as data", "computational social science", "redistricting", "campaign finance",
]


def crawl_zenodo(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    # Anonymous Zenodo requests are capped at 25 records/page (100 with ZENODO_TOKEN)
    token = os.environ.get("ZENODO_TOKEN", "").strip()
    size = 100 if token else 25
    pages = 1 if mode == "weekly" else (4 if token else 8)
    auth = {"Authorization": f"Bearer {token}"} if token else None
    for q in ZENODO_QUERIES:
        for page in range(1, pages + 1):
            url = (
                "https://zenodo.org/api/records?q=" + urllib.parse.quote(q)
                + f"&type=software&size={size}&page={page}&sort=mostviewed"
            )
            try:
                d = http_get_json(url, min_interval=1.1, headers=auth)
            except Exception:
                break
            hits = (d.get("hits") or {}).get("hits") or []
            for h in hits:
                md = h.get("metadata") or {}
                concept = str(h.get("conceptrecid") or h.get("id"))
                if concept in out:
                    continue
                title = clean_html(md.get("title"), 120)
                desc = clean_html(md.get("description"), 420)
                if not title or not is_domain(title, desc, " ".join(md.get("keywords") or [])):
                    continue
                if GENERIC_TRAP_RE.search(f"{title} {desc}"):
                    continue
                related = [ri.get("identifier") for ri in (md.get("related_identifiers") or []) if isinstance(ri, dict)]
                stats = h.get("stats") or {}
                lic = md.get("license")
                concept_doi = h.get("conceptdoi") or ""
                out[concept] = make_record(
                    rec_id=f"zenodo:{concept}",
                    full_name=f"zenodo:{title}",
                    platform="zenodo",
                    source="zenodo",
                    url=f"https://doi.org/{concept_doi}" if concept_doi else str((h.get("links") or {}).get("self_html") or ""),
                    github_url=_safe_gh(related, md.get("description") or ""),
                    description=desc,
                    downloads=int(stats.get("unique_downloads") or stats.get("downloads") or 0),
                    license_str=(lic.get("id") if isinstance(lic, dict) else str(lic or "")),
                    topics=list(md.get("keywords") or [])[:10],
                    release_tag=str(md.get("version") or ""),
                    created_at=str(md.get("publication_date") or h.get("created") or ""),
                    pushed_at=str(h.get("modified") or ""),
                )
            if len(hits) < size:
                break
    return list(out.values())


# ---------------------------------------------------------------------------
# 9. Hugging Face Hub
# ---------------------------------------------------------------------------

HF_QUERIES = [
    "historical", "history", "parliament", "hansard", "political", "politics", "election", "manifesto",
    "propaganda", "fake-news", "fact-check", "stance", "partisan", "ideology", "legislative", "speeches",
    "latin", "ancient-greek", "classical-chinese", "old-english", "medieval", "manuscript", "htr", "ocr-historical",
    "newspaper", "archive", "census", "conflibert", "protest", "diplomatic", "un-general-debate",
    "europarl", "polibert", "parlamint", "court",
]
HF_TAG_HINTS = re.compile(
    r"histor|parliament|hansard|politic|election|manifesto|propaganda|fake[-_ ]?news|fact[-_ ]?check|stance|"
    r"partisan|ideolog|legislat|speech|\blatin|ancient[-_ ]?greek|classical[-_ ]?chinese|old[-_ ]?english|"
    r"medieval|manuscript|\bhtr\b|\bocr\b|newspaper|archiv|census|conflib|protest|diplomat|un[-_ ]?general|"
    r"europarl|polibert|parlamint|\bcourt|judicial|congress|senate|bundestag|democra|conflict",
    re.I,
)
HF_NOISE_RE = re.compile(
    r"(?:^|/)(?:mradermacher|bartowski|thebloke|quantfactory|lmstudio-community|unsloth|"
    r"open-llm-leaderboard|tensorblock|featherless-ai-quants|rich-?ai)/|-gguf\b|-awq\b|-gptq\b|-exl2\b|-mlx\b",
    re.I,
)


def crawl_huggingface(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for kind, base in (("model", "https://huggingface.co/api/models"), ("dataset", "https://huggingface.co/api/datasets")):
        for q in HF_QUERIES:
            url = f"{base}?search={urllib.parse.quote(q)}&limit=100&sort=downloads&direction=-1&full=true"
            try:
                items = http_get_json(url, min_interval=0.5)
            except Exception:
                continue
            for it in items or []:
                rid = str(it.get("id") or it.get("modelId") or "")
                key = f"hf:{kind}:{rid.lower()}"
                if not rid or key in out:
                    continue
                downloads = int(it.get("downloads") or 0)
                likes = int(it.get("likes") or 0)
                if downloads < 50 and likes < 3:
                    continue  # personal scratch uploads
                tags = [t for t in (it.get("tags") or []) if isinstance(t, str) and ":" not in t]
                card = it.get("cardData") or {}
                if not (HF_TAG_HINTS.search(rid) or HF_TAG_HINTS.search(" ".join(tags))):
                    continue
                if GENERIC_TRAP_RE.search(rid + " " + " ".join(tags)):
                    continue
                # Quantized re-uploads and leaderboard dumps of general chat LLMs are not research tools
                if HF_NOISE_RE.search(rid) or {"gguf", "conversational", "text-generation-inference"} & set(tags):
                    continue
                pipeline = it.get("pipeline_tag") or ""
                desc = str(card.get("pretty_name") or "")
                desc = (desc + " — " if desc else "") + f"Hugging Face {kind}" + (f" for {pipeline}" if pipeline else "") + (
                    " (tags: " + ", ".join(tags[:6]) + ")" if tags else ""
                )
                lic = card.get("license")
                out[key] = make_record(
                    rec_id=key,
                    full_name=f"hf:{rid}",
                    platform="huggingface",
                    source="huggingface",
                    url=f"https://huggingface.co/{'datasets/' if kind == 'dataset' else ''}{rid}",
                    description=desc,
                    stars=likes,
                    downloads=downloads,
                    language="Python",
                    license_str=str(lic[0] if isinstance(lic, list) and lic else (lic or "")),
                    topics=tags[:10],
                    created_at=str(it.get("createdAt") or ""),
                    pushed_at=str(it.get("lastModified") or ""),
                    install_cmd=f"hf download {rid}" + (" --repo-type dataset" if kind == "dataset" else ""),
                )
    return list(out.values())


# ---------------------------------------------------------------------------
# 10. OpenAlex — data & software papers
# ---------------------------------------------------------------------------

# Journals whose papers each describe one dataset or tool (searched by name; source ids resolved at run time)
OPENALEX_JOURNALS = [
    "Journal of Open Humanities Data",
    "Research Data Journal for the Humanities and Social Sciences",
]


def openalex_abstract(inv: Any) -> str:
    if not isinstance(inv, dict) or not inv:
        return ""
    pos: dict[int, str] = {}
    for word, idxs in inv.items():
        for i in idxs or []:
            if isinstance(i, int):
                pos[i] = word
    return " ".join(pos[i] for i in sorted(pos))


def crawl_openalex(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    key = os.environ.get("OPENALEX_API_KEY", "").strip()
    auth = {"Authorization": f"Bearer {key}"} if key else None
    max_pages = 1 if mode == "weekly" else 6
    for jname in OPENALEX_JOURNALS:
        try:
            src = http_get_json(f"https://api.openalex.org/sources?search={urllib.parse.quote(jname)}&per_page=5", headers=auth, min_interval=1.0)
        except Exception as e:
            print(f"  [openalex] source lookup '{jname}' failed: {e}", flush=True)
            continue
        sid = ""
        for r in (src or {}).get("results") or []:
            if str(r.get("display_name") or "").strip().lower() == jname.lower():
                sid = str(r.get("id") or "").rsplit("/", 1)[-1]
                break
        if not sid:
            print(f"  [openalex] no exact source for '{jname}'", flush=True)
            continue
        for page in range(1, max_pages + 1):
            # Plain page numbers: cursor paging past the first page answered 401 without an API key.
            url = (
                f"https://api.openalex.org/works?filter=primary_location.source.id:{sid}"
                f"&per_page=200&sort=publication_date:desc&page={page}"
            )
            try:
                d = http_get_json(url, headers=auth, min_interval=1.0, timeout=90)
            except Exception as e:
                print(f"  [openalex] {jname} failed: {e}", flush=True)
                break
            results = (d or {}).get("results") or []
            for w in results:
                title = clean_html(w.get("display_name") or w.get("title"), 200).rstrip(".")
                if not title:
                    continue
                if str(w.get("type") or "") in ("editorial", "erratum", "paratext", "retraction"):
                    continue
                abstract = clean_html(openalex_abstract(w.get("abstract_inverted_index")), 4000)
                doi = str(w.get("doi") or "").replace("https://doi.org/", "")
                wid = str(w.get("id") or "").rsplit("/", 1)[-1]
                k = doi.lower() or wid
                if not k or k in out:
                    continue
                sentences = re.split(r"(?<=[.!?])\s+", abstract)
                desc = " ".join(sentences[:3]) if abstract else title
                concepts = [
                    str(c.get("display_name")) for c in (w.get("topics") or w.get("concepts") or [])[:5]
                    if isinstance(c, dict) and c.get("display_name")
                ]
                out[k] = make_record(
                    rec_id=f"openalex:{wid or doi}",
                    full_name=f"journal:{title}",
                    platform="journals",
                    source="openalex",
                    url=f"https://doi.org/{doi}" if doi else str(w.get("id") or ""),
                    github_url=_safe_gh(abstract),
                    description=f"{jname}: {desc}",
                    stars=int(w.get("cited_by_count") or 0),
                    topics=concepts + ["data-paper"],
                    created_at=str(w.get("publication_date") or w.get("publication_year") or ""),
                    is_peer_reviewed=True,
                )
            if len(results) < 200:
                break
        print(f"  [openalex] after {jname}: {len(out)} papers", flush=True)
    return list(out.values())


CONNECTORS = [
    ("sshoc", crawl_sshoc),
    ("rsd", crawl_rsd),
    ("proghist", crawl_proghist),
    ("cran", crawl_cran),
    ("runiverse", crawl_runiverse),
    ("stata", crawl_stata),
    ("dataverse", crawl_dataverse),
    ("zenodo", crawl_zenodo),
    ("huggingface", crawl_huggingface),
    ("openalex", crawl_openalex),
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Crawl research registries, data archives, lessons, AI hubs and journals for OpenHistPolIndex.")
    parser.add_argument("--mode", choices=["full", "weekly"], default="full")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--sources", type=str, default="", help="Optional comma-separated subset of sources.")
    args = parser.parse_args()
    selected = {s.strip().lower() for s in args.sources.split(",") if s.strip()} or None
    return run_connectors("crawl_science_ai.py", CONNECTORS, args.mode, args.out, selected)


if __name__ == "__main__":
    sys.exit(main())
