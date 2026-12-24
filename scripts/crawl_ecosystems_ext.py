#!/usr/bin/env python3
"""
OpenHistPolIndex — Package Ecosystems Crawler.

Writes normalized records to `.cache/ext_ecosystems.json` (Python 3.12 stdlib only).

Source:
  ecosyste.ms cross-registry keyword index (PyPI, conda-forge, npm, crates.io, Julia, Go, Maven,
  RubyGems, Hackage, NuGet and CRAN) for history, digital-humanities and political-science
  keywords.                                                     platform=packages (CRAN → cran)

Keywords in STRICT_KEYWORDS are specific enough to trust; every other keyword ("history",
"survey", "archive", "voting", ...) keeps a package only when its own text names the domain.
"""

from __future__ import annotations

import argparse
import sys
import urllib.parse
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ext_common import (  # noqa: E402
    CACHE_DIR,
    GENERIC_TRAP_RE,
    clean_html,
    extract_github_url,
    http_get_json,
    SOFTWARE_SENSE_RE,
    is_domain,
    make_record,
    run_connectors,
)
from normalizers import extract_github_slug, is_own_repo, sanitize_install_cmd  # noqa: E402

DEFAULT_OUT = CACHE_DIR / "ext_ecosystems.json"

STRICT_KEYWORDS = {
    "digital-humanities", "political-science", "elections", "election", "tei", "tei-xml", "iiif", "genealogy",
    "gedcom", "cultural-heritage", "glam", "web-archiving", "warc", "gazetteer", "parliament", "legislation",
    "redistricting", "gerrymandering", "ranked-choice-voting", "civic-tech", "open-government", "public-opinion",
    "conjoint", "text-as-data", "quanteda", "international-relations", "democracy", "campaign-finance",
    "fact-checking", "historical", "historical-data", "humanities", "political", "politics", "voting-systems",
    "social-choice", "prosopography", "epigraphy", "papyrology", "philology", "manuscripts", "htr",
    "computational-social-science", "legislative", "congress", "roll-call",
}
AMBIGUOUS_KEYWORDS = [
    "history", "ocr", "census", "archives", "archival", "archive", "survey", "survey-data", "causal-inference",
    "conflict", "misinformation", "voting", "government", "policy", "law", "maps", "stylometry", "corpus",
]
ECOSYSTEM_KEYWORDS = sorted(STRICT_KEYWORDS) + AMBIGUOUS_KEYWORDS

# ecosyste.ms ecosystem → (platform, source, install template)
ECOSYSTEM_MAP: dict[str, tuple[str, str, str]] = {
    "pypi": ("packages", "pypi", "pip install {name}"),
    "conda": ("packages", "pypi", "conda install -c conda-forge {name}"),
    "cran": ("cran", "cran", "install.packages(\"{name}\")"),
    "npm": ("packages", "npm", "npm install {name}"),
    "cargo": ("packages", "crates", "cargo add {name}"),
    "julia": ("packages", "pypi", "] add {name}"),
    "go": ("packages", "pypi", "go get {name}"),
    "maven": ("packages", "pypi", ""),
    "nuget": ("packages", "pypi", "dotnet add package {name}"),
    "rubygems": ("packages", "pypi", "gem install {name}"),
    "hackage": ("packages", "pypi", "cabal install {name}"),
}


def crawl_ecosystems(mode: str) -> list[dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    pages = 2 if mode == "weekly" else 10
    for kw in ECOSYSTEM_KEYWORDS:
        for page in range(1, pages + 1):
            url = f"https://packages.ecosyste.ms/api/v1/keywords/{urllib.parse.quote(kw)}?per_page=100&page={page}"
            try:
                d = http_get_json(url, min_interval=0.35, timeout=60)
            except Exception:
                break
            pkgs = (d or {}).get("packages") or []
            if not pkgs:
                break
            for p in pkgs:
                eco = str(p.get("ecosystem") or "").lower()
                if eco not in ECOSYSTEM_MAP:
                    continue
                platform, source, tmpl = ECOSYSTEM_MAP[eco]
                name = str(p.get("name") or "").strip()
                if not name:
                    continue
                key = f"{eco}:{name.lower()}"
                if key in out:
                    continue
                desc = clean_html(p.get("description"), 400)
                kws = [k for k in (p.get("keywords_array") or []) if isinstance(k, str)]
                if GENERIC_TRAP_RE.search(f"{name} {desc} {' '.join(kws)}"):
                    continue
                # Broad keywords ("history", "survey", "archive", "voting") need the text to name the domain
                # (judged on the description and the other keywords, never on the name or the searched word alone)
                if kw not in STRICT_KEYWORDS and not is_domain(desc, " ".join(k for k in kws if k.lower() != kw)):
                    continue
                # Even strict keywords have software homonyms ("leader election", "shell history")
                text = f"{name} {desc} {' '.join(kws)}"
                if SOFTWARE_SENSE_RE.search(text) and not is_domain(text):
                    continue
                repo_meta = p.get("repo_metadata") or {}
                # The Go module proxy lists any fetched GitHub repo; keep only repos written in Go
                repo_lang = str(repo_meta.get("language") or "").strip().lower()
                if eco == "go" and repo_lang and repo_lang != "go":
                    continue
                downloads = int(p.get("downloads") or 0)
                deps = int(p.get("dependent_repos_count") or 0) + int(p.get("dependent_packages_count") or 0)
                # Stars belong to the repository. A package inherits them only when the repository is its own.
                own_repo = is_own_repo(name, extract_github_slug(str(p.get("repository_url") or "")))
                stars = int(repo_meta.get("stargazers_count") or 0) if own_repo else 0
                # Skip abandoned placeholder uploads: no description, no users, no repository
                if not desc and not stars and downloads < 100 and not deps:
                    continue
                repo_url = str(p.get("repository_url") or "")
                out[key] = make_record(
                    rec_id=key,
                    full_name=f"{eco}:{name}",
                    platform=platform,
                    source=source,
                    url=str(p.get("registry_url") or repo_url or p.get("homepage") or ""),
                    github_url=extract_github_url(repo_url, p.get("homepage") or ""),
                    description=desc or str(repo_meta.get("description") or ""),
                    stars=stars,
                    forks=int(repo_meta.get("forks_count") or 0) if own_repo else 0,
                    downloads=downloads,
                    language=str(repo_meta.get("language") or ""),
                    license_str=str(p.get("license_expression") or (p.get("normalized_licenses") or [""])[0] or ""),
                    topics=kws[:10] or [kw],
                    homepage=str(p.get("homepage") or ""),
                    release_tag=str(p.get("latest_release_number") or "")[:32],
                    created_at=str(p.get("first_release_published_at") or ""),
                    pushed_at=str(p.get("latest_release_published_at") or repo_meta.get("pushed_at") or ""),
                    install_cmd=sanitize_install_cmd(
                        (p.get("install_command") or tmpl.format(name=name)) if tmpl or p.get("install_command") else ""
                    ),
                )
            if len(pkgs) < 100:
                break
    return list(out.values())


CONNECTORS = [
    ("ecosystems", crawl_ecosystems),
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Crawl package ecosystems for OpenHistPolIndex.")
    parser.add_argument("--mode", choices=["full", "weekly"], default="full")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--sources", type=str, default="", help="Optional comma-separated subset of sources.")
    args = parser.parse_args()
    selected = {s.strip().lower() for s in args.sources.split(",") if s.strip()} or None
    return run_connectors("crawl_ecosystems_ext.py", CONNECTORS, args.mode, args.out, selected)


if __name__ == "__main__":
    sys.exit(main())
