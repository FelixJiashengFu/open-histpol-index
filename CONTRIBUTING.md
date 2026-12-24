# Contributing to OpenHistPolIndex

Thank you for helping make **OpenHistPolIndex** a complete, accurate and accessible atlas of open tools, code and public data for history and political science across 13 platforms.

## Ways to Contribute

### 1. Recommend a tool or dataset (no code required)
- Use the [**Submit a Tool or Dataset**](https://github.com/FelixJiashengFu/open-histpol-index/issues/new?template=submit-repo.yml) issue template.
- Any of the **13 platforms** is accepted: GitHub, GitLab, Codeberg and research forges (Huma-Num …), CRAN/R-universe, PyPI/npm/crates, Stata SSC, the SSH Open Marketplace and the Research Software Directory, Dataverse, Zenodo, Hugging Face, software and data papers, Programming Historian lessons, SourceForge and standalone project websites.
- Descriptions should say what the tool or dataset does, in neutral terms. Entries are not judged by the politics of their authors or subjects.

### 2. Submit curated seeds or bilingual descriptions via pull request
- **GitHub seeds**: edit [`data/seeds.json`](data/seeds.json) using valid domain and subfield IDs from [`scripts/taxonomy.py`](scripts/taxonomy.py).
- **Non-GitHub seeds**: edit [`data/non_github_seeds.json`](data/non_github_seeds.json) with a verified live canonical URL and metadata.
- **Curated Chinese summaries**: add lowercase `full_name` keys (`owner/repo` or `platform:tool`) to a shard in [`data/zh_shards/`](data/zh_shards/), then run `python3 scripts/merge_zh_shards.py --check-seeds` to rebuild [`public/data/desc_zh.json`](public/data/desc_zh.json).

### 3. Editing the README or the Methodology Monograph
- `README.md`, `README.zh-CN.md` and `docs/METHODOLOGY_AND_ARCHITECTURE*.md` are **generated**. Edit their sources in [`docs/templates/`](docs/templates/) instead.
- Write live catalog numbers as placeholders (`{{total}}`, `{{gini}}`, `{{plat_gitlab}}` …); `python3 scripts/render_docs.py --print-stats` lists every key. The weekly sync re-renders them, so the docs never drift from `public/data/`.
- Wrap a table in `<!-- oci:sort-rows col=N -->` … `<!-- /oci:sort-rows -->` to keep its rows ordered by column `N`.

### 4. Local Development & Verification Checklist

Before opening a pull request, run the full local verification suite:

```bash
# 1. Python taxonomy, scoring, and deduplication unit tests
python3 -m unittest discover -s scripts/tests -v

# 2. Catalog schema, platform, domain, and trap-guard verification
python3 scripts/verify_catalog.py

# 3. 21-check mathematical, conservation, and coverage verification
python3 scripts/verify_methodology.py

# 4. Deterministic SVG figure generation & XML validation
python3 scripts/gen_visuals.py

# 4b. README / methodology numbers are generated: edit docs/templates/*.tpl, then
python3 scripts/render_docs.py          # rewrite README*.md and docs/METHODOLOGY*.md
python3 scripts/render_docs.py --check  # what CI runs

# 5. MathJax & Markdown link integrity check
node scripts/check_math.mjs README.md README.zh-CN.md docs/METHODOLOGY_AND_ARCHITECTURE.md docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md

# 6. TypeScript build & search latency gate (< 60 ms per query)
npm ci && npm run build
node scripts/verify_frontend.mjs
node scripts/verify_liquid_glass.mjs
```

All PRs are automatically validated by [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
