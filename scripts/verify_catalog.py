"""
Verification gate for the OpenHistPolIndex multi-platform catalog.

Ensures:
  - Scale >= MIN_TOTAL verified entries & repos.json < 32 MB raw and < 12 MB gzip
  - Valid v2 schema (23 fields, 13 platforms with >= 10 populated, 24 sources, 14 domains / 75 subfields)
  - All GitHub benchmark repos across every history & political-science domain
  - Non-GitHub benchmarks (V-Dem and Correlates of War as academic projects, MatchIt on CRAN,
    Programming Historian lessons, SSH Open Marketplace entries) plus per-platform volume floors
  - Zero forbidden homonym traps (browser/shell history, Raft, GitLens, generic awesome lists, ...)
  - Consistent v2 flags/URLs and clean license/language/homepage metadata
"""

from __future__ import annotations

import gzip
import json
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
PUBLIC_DATA = ROOT_DIR / "public" / "data"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from normalizers import normalize_homepage, sanitize_install_cmd  # noqa: E402
from taxonomy import DOMAINS, PLATFORMS, PLATFORM_INDEX, SOURCES, SUBCATEGORY_LIST  # noqa: E402
SOURCE_INDEX = {(s["id"] if isinstance(s, dict) else s): i for i, s in enumerate(SOURCES)}

MIN_TOTAL = 8000
MAX_RAW_MB = 32.0
MAX_GZIP_MB = 12.0
TOP_SHARD_ROWS = 200
MAX_TOP_RAW_KB = 150.0
MAX_TOP_GZIP_KB = 50.0
MAX_DESC_LEN = 280
LEGACY_DESC_CAP = 240
_DESC_CLEAN_END_RE = re.compile(r"""[.!?。！？…]["'”’)\]}」』】》）]*$""")
_DESC_ALNUM_TAIL_RE = re.compile(r"[A-Za-z0-9]$")

# Landmark open-source projects across the 14 domains (all curated seeds)
REQUIRED_BENCHMARKS = [
    "TEIC/Stylesheets",
    "mittagessen/kraken",
    "OCR-D/core",
    "cltk/cltk",
    "ProjectMirador/mirador",
    "omeka/omeka-s",
    "archivesspace/archivesspace",
    "artefactual/archivematica",
    "webrecorder/pywb",
    "internetarchive/heritrix3",
    "gramps-project/gramps",
    "quanteda/quanteda",
    "mggg/GerryChain",
    "unitedstates/congress-legislators",
    "openstates/openstates-scrapers",
    "freelawproject/courtlistener",
    "vdeminstitute/vdemdata",
    "vincentarelbundock/countrycode",
    "kosukeimai/MatchIt",
    "decidim/decidim",
    "ckan/ckan",
    "fecgov/openFEC",
    "IQSS/dataverse",
    "openelections/openelections-core",
]

# Homonyms that keyword search keeps pulling in: browser/shell history, version control, game mods, generic infra
FORBIDDEN_TRAPS = [
    "hashicorp/raft",
    "atuinsh/atuin",
    "gitkraken/vscode-gitlens",
    "electron/electron",
    "sindresorhus/awesome",
    "vinta/awesome-python",
    "ollama/ollama",
    "langchain-ai/langchain",
    "home-assistant/core",
    "nvim-telescope/telescope.nvim",
    "remix-run/history",
    "ReactTraining/history",
    "zsh-users/zsh-history-substring-search",
    "jupyter/notebook",
]

# Minimum records per non-GitHub platform once the external crawlers have run (calibrated on real crawls)
PLATFORM_FLOORS = {
    "gitlab": 30,
    "cran": 150,
    "packages": 150,
    "stata": 50,
    "registries": 300,
    "dataverse": 300,
    "zenodo": 100,
    "huggingface": 50,
    "journals": 100,
    "lessons": 100,
    "sourceforge": 20,
    "academic-web": 20,
}


def _has(rows: list[list], platform: str, needle: str) -> bool:
    pidx = PLATFORM_INDEX[platform]
    n = needle.lower()
    return any(r[18] == pidx and (n in r[0].lower() or n in str(r[19]).lower()) for r in rows)


def main() -> int:
    meta_path = PUBLIC_DATA / "meta.json"
    repos_path = PUBLIC_DATA / "repos.json"
    repos_top_path = PUBLIC_DATA / "repos_top.json"
    changelog_path = PUBLIC_DATA / "weekly_changelog.json"

    for p in (meta_path, repos_path, repos_top_path, changelog_path):
        if not p.exists():
            print(f"FAIL: Missing required output file {p}")
            return 1

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    repos_data = json.loads(repos_path.read_text(encoding="utf-8"))
    rows = repos_data.get("rows") or []
    fields = repos_data.get("fields") or []

    # 1. Schema version & tuple width
    if meta.get("v") != 2 or repos_data.get("v") != 2:
        print(f"FAIL: Expected v2 schema, got meta.v={meta.get('v')}, repos.v={repos_data.get('v')}")
        return 1
    if len(fields) != 23:
        print(f"FAIL: Expected 23 fields in v2 repos.json, got {len(fields)}")
        return 1
    if meta.get("sources") != SOURCES:
        print(f"FAIL: meta.sources mismatch (expected {len(SOURCES)} canonical sources)")
        return 1
    platforms_meta = meta.get("platforms") or []
    if [p.get("id") for p in platforms_meta] != [p["id"] for p in PLATFORMS]:
        print("FAIL: meta.platforms does not match the canonical 13-platform contract")
        return 1

    # 2. Scale & file size
    total = len(rows)
    print(f"Total verified entries: {total}")
    if total < MIN_TOTAL:
        print(f"FAIL: Expected >= {MIN_TOTAL:,} verified entries, got {total}")
        return 1
    if meta.get("total_repos") != total:
        print(f"FAIL: meta.total_repos ({meta.get('total_repos')}) != len(rows) ({total})")
        return 1
    # The browser downloads repos.json gzip-compressed (GitHub Pages), so the wire size is the binding limit
    raw_bytes = repos_path.read_bytes()
    size_mb = len(raw_bytes) / (1024 * 1024)
    gz_mb = len(gzip.compress(raw_bytes, compresslevel=6, mtime=0)) / (1024 * 1024)
    print(f"repos.json size: {size_mb:.2f} MB raw, {gz_mb:.2f} MB gzip")
    if size_mb > MAX_RAW_MB or gz_mb > MAX_GZIP_MB:
        print(f"FAIL: repos.json too large ({size_mb:.2f} MB raw / {gz_mb:.2f} MB gzip; limits {MAX_RAW_MB} / {MAX_GZIP_MB} MB)")
        return 1

    # 2a. Validate frequency-sorted topicsVocab dictionary & column 13 index bounds
    topics_vocab = repos_data.get("topicsVocab")
    if not isinstance(topics_vocab, list) or len(topics_vocab) == 0 or not all(isinstance(t, str) for t in topics_vocab):
        print("FAIL: repos.json must include a non-empty string list topicsVocab")
        return 1
    if len(set(topics_vocab)) != len(topics_vocab):
        print("FAIL: repos.json topicsVocab contains duplicate entries")
        return 1
    vocab_len = len(topics_vocab)
    for idx, r in enumerate(rows):
        row_topics = r[13] if len(r) > 13 else None
        if not isinstance(row_topics, list):
            print(f"FAIL: Row {idx} ({r[0]}) column 13 topics is not a list")
            return 1
        for ti in row_topics:
            if not isinstance(ti, int) or isinstance(ti, bool) or ti < 0 or ti >= vocab_len:
                print(f"FAIL: Row {idx} ({r[0]}) has invalid topicsVocab index: {ti!r} (vocab len={vocab_len})")
                return 1
    print(f"topicsVocab terms: {vocab_len:,} (all column 13 indices validated)")

    # 2b. Progressive Stage 1 shard (repos_top.json)
    top_raw_bytes = repos_top_path.read_bytes()
    top_raw_kb = len(top_raw_bytes) / 1024
    top_gz_kb = len(gzip.compress(top_raw_bytes, compresslevel=6, mtime=0)) / 1024
    print(f"repos_top.json size: {top_raw_kb:.2f} KiB raw, {top_gz_kb:.2f} KiB gzip")
    if top_raw_kb > MAX_TOP_RAW_KB or top_gz_kb > MAX_TOP_GZIP_KB:
        print(
            f"FAIL: repos_top.json too large ({top_raw_kb:.2f} KiB raw / {top_gz_kb:.2f} KiB gzip; "
            f"limits {MAX_TOP_RAW_KB:.0f} / {MAX_TOP_GZIP_KB:.0f} KiB)"
        )
        return 1
    top_data = json.loads(top_raw_bytes.decode("utf-8"))
    if "topicsVocab" in top_data:
        print("FAIL: repos_top.json must stay self-contained without topicsVocab")
        return 1
    top_rows = top_data.get("rows") or []
    top_fields = top_data.get("fields") or []
    desc_path = PUBLIC_DATA / "desc_zh.json"
    translations = json.loads(desc_path.read_text(encoding="utf-8")) if desc_path.exists() else {}
    names = [str(row[0]).lower() for row in top_rows]
    expected_zh = {key: translations[key] for key in names if key in translations}
    if top_data.get("generated_at") != meta.get("generated_at") or top_data.get("descZhMap") != expected_zh:
        print("FAIL: repos_top.json contains outdated metadata or translations")
        return 1
    if top_data.get("v") != 2 or top_fields != fields:
        print(f"FAIL: repos_top.json schema mismatch (v={top_data.get('v')}, fields={len(top_fields)})")
        return 1
    expected_top_rows = []
    for r in rows:
        if (int(r[8]) & 1) == 0:
            decoded_row = list(r)
            decoded_row[13] = [topics_vocab[ti] for ti in r[13]]
            expected_top_rows.append(decoded_row)
            if len(expected_top_rows) >= TOP_SHARD_ROWS:
                break
    if len(top_rows) != TOP_SHARD_ROWS:
        print(f"FAIL: Expected {TOP_SHARD_ROWS} non-archived rows in repos_top.json, got {len(top_rows)}")
        return 1
    if any((int(r[8]) & 1) != 0 for r in top_rows):
        print("FAIL: repos_top.json contains archived rows")
        return 1
    if top_rows != expected_top_rows:
        print("FAIL: repos_top.json rows do not match the top non-archived prefix of repos.json")
        return 1

    # 3. Platform coverage & floors
    plat_counts = {p["id"]: int(p.get("count") or 0) for p in platforms_meta}
    populated = [k for k, v in plat_counts.items() if v > 0]
    print(f"Populated platforms: {len(populated)}/{len(PLATFORMS)}")
    for p in platforms_meta:
        print(f"  Platform {p['id']:<14} -> {p['count']:>6}")
    if len(populated) < 10:
        print(f"FAIL: Expected >= 10 populated platforms, got {len(populated)}")
        return 1
    low = {k: (plat_counts.get(k, 0), v) for k, v in PLATFORM_FLOORS.items() if plat_counts.get(k, 0) < v}
    if low:
        print(f"FAIL: Platforms below floor (count, floor): {low}")
        return 1

    # 4. 14 domains / 74 subfields coverage
    domains = meta.get("domains") or []
    if len(domains) != len(DOMAINS) or len(DOMAINS) != 14:
        print(f"FAIL: Expected 14 domains, got {len(domains)}")
        return 1
    n_subs = sum(len(d.get("subcategories") or []) for d in domains)
    if n_subs != len(SUBCATEGORY_LIST):
        print(f"FAIL: Expected {len(SUBCATEGORY_LIST)} subfields in meta, got {n_subs}")
        return 1
    for d in domains:
        print(f"  Domain {d['id']:<24} -> {d['count']:>6}")
        if d["count"] < 60:
            print(f"FAIL: Domain {d['id']} has too few entries ({d['count']})")
            return 1
        empty = [s["id"] for s in d.get("subcategories") or [] if int(s.get("count") or 0) < 5]
        if empty:
            print(f"FAIL: Subfields with < 5 entries in {d['id']}: {empty}")
            return 1

    # 5. Row integrity
    expected_len = len(fields)
    for i, r in enumerate(rows):
        if len(r) != expected_len:
            print(f"FAIL: Row width mismatch at index {i} ({r[0]}): {len(r)} != {expected_len}")
            return 1
        pidx = r[18]
        if not isinstance(pidx, int) or pidx < 0 or pidx >= len(PLATFORMS):
            print(f"FAIL: Invalid platformIdx {pidx} on {r[0]}")
            return 1
        if (pidx != 0) != bool(int(r[8]) & 32):
            print(f"FAIL: isNonGithub flag mismatch on {r[0]} (platformIdx={pidx}, flags={r[8]})")
            return 1
        if pidx != 0 and not str(r[19] or "").startswith("http"):
            print(f"FAIL: Missing canonical URL for non-GitHub row {r[0]} (url={r[19]!r})")
            return 1

    # 6. GitHub benchmarks
    indexed = {r[0].lower() for r in rows}
    missing = [b for b in REQUIRED_BENCHMARKS if b.lower() not in indexed]
    if missing:
        print(f"FAIL: Missing GitHub benchmark repos: {missing}")
        return 1

    # 7. Non-GitHub benchmarks
    checks = [
        ("V-Dem (academic)", _has(rows, "academic-web", "v-dem")),
        ("Correlates of War (academic)", _has(rows, "academic-web", "correlates of war")),
        # CRAN packages with a GitHub repo fold into it and keep the CRAN source bit.
        ("MatchIt on CRAN", any(r[0] == "kosukeimai/MatchIt" and r[12] & (1 << SOURCE_INDEX["cran"]) for r in rows)),
        ("manifestoR on CRAN", _has(rows, "cran", "manifestor")),
        ("Programming Historian lessons", _has(rows, "lessons", "programminghistorian.org")),
        ("SSH Open Marketplace entries", _has(rows, "registries", "sshopencloud.eu")),
    ]
    failed = [label for label, ok in checks if not ok]
    if failed:
        print(f"FAIL: Missing non-GitHub benchmarks: {failed}")
        return 1
    print("Non-GitHub benchmarks: " + ", ".join(label for label, _ in checks) + " = OK")

    # 8. Zero forbidden traps (exact or platform-prefixed)
    trap_set = {t.lower() for t in FORBIDDEN_TRAPS}
    leaked = [r[0] for r in rows if r[0].lower() in trap_set or r[0].lower().split(":", 1)[-1] in trap_set]
    if leaked:
        print(f"FAIL: Trap repos leaked into catalog: {leaked}")
        return 1

    # 9. Metadata hygiene
    bad_homepages = [r[0] for r in rows if r[14] and not normalize_homepage(r[14])]
    if bad_homepages:
        print(f"FAIL: Found {len(bad_homepages)} malformed homepages: {bad_homepages[:10]}")
        return 1
    bad_install_cmds = [
        (r[0], r[20])
        for r in rows
        if len(r) > 20 and r[20] and sanitize_install_cmd(str(r[20])) != str(r[20])
    ]
    if bad_install_cmds:
        print(f"FAIL: Found {len(bad_install_cmds)} unsafe installCmd value(s): {bad_install_cmds[:10]}")
        return 1
    lic_names = [str(x.get("name") or "") for x in (meta.get("licenses") or []) if x.get("name")]
    if len(lic_names) != len({n.lower() for n in lic_names}):
        print(f"FAIL: Case-duplicate licenses in meta.json: {lic_names}")
        return 1
    lang_names = [str(x.get("name") or "") for x in (meta.get("languages") or []) if x.get("name")]
    if len(lang_names) != len({n.lower() for n in lang_names}) or "FORTRAN" in lang_names:
        print(f"FAIL: Case-duplicate or non-canonical language names: {lang_names[:20]}")
        return 1
    bad_descs = []
    for r in rows:
        desc = str(r[1] or "")
        if len(desc) > MAX_DESC_LEN:
            bad_descs.append((r[0], len(desc), desc[-30:]))
        elif len(desc) in (LEGACY_DESC_CAP, MAX_DESC_LEN):
            trimmed = desc.rstrip()
            if trimmed and not _DESC_CLEAN_END_RE.search(trimmed) and _DESC_ALNUM_TAIL_RE.search(trimmed):
                bad_descs.append((r[0], len(desc), desc[-30:]))
    if bad_descs:
        print(f"FAIL: Found {len(bad_descs)} description(s) exceeding cap or ending mid-word at cap: {bad_descs[:10]}")
        return 1

    desc_zh_path = PUBLIC_DATA / "desc_zh.json"
    if desc_zh_path.exists():
        desc_zh = json.loads(desc_zh_path.read_text(encoding="utf-8"))
        if len(desc_zh) < 300:
            print(f"FAIL: Expected curated desc_zh >= 300, got {len(desc_zh)}")
            return 1

    print("PASS: OpenHistPolIndex multi-platform catalog verified successfully!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
