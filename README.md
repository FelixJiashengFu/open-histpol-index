<!-- GENERATED FILE: edit docs/templates/README.md.tpl and run `python scripts/render_docs.py`. Numbers are recomputed from public/data on every weekly sync. -->

<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="OpenHistPolIndex logo">

<h1>OpenHistPolIndex</h1>

<p><b>A weekly-updated, multi-platform atlas of open tools, code and public data for history and political science: digital texts and archives, historical GIS, quantitative history, prosopography, political text, elections, legislatures, public opinion, conflict, comparative governance, policy and law, and computational social science</b><br>
50,240 verified entries · 13 platforms · 24 discovery channels · 14 domains · 75 subfields · bilingual ZH+EN search under 60 ms</p>

<p>
  <a href="https://felixjiashengfu.github.io/open-histpol-index/"><img alt="Live Web Atlas" src="https://img.shields.io/badge/live%20atlas-50%2C240%20entries-7c3aed?style=flat-square"></a>
  <a href="#ecosystem-panorama-13-platforms"><img alt="platforms and channels" src="https://img.shields.io/badge/platforms-13%20%C2%B7%2024%20channels-0f766e?style=flat-square"></a>
  <a href="#14-domains"><img alt="domains and subfields" src="https://img.shields.io/badge/domains-14%20%C2%B7%2075%20subfields-ea580c?style=flat-square"></a>
  <a href="docs/METHODOLOGY_AND_ARCHITECTURE.md"><img alt="21 methodology checks" src="https://img.shields.io/badge/methodology-21%20checks-15803d?style=flat-square"></a>
  <a href=".github/workflows/ci.yml"><img alt="CI python math frontend" src="https://img.shields.io/badge/CI-python%20%2B%20math%20%2B%20vite-2563eb?style=flat-square"></a>
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-4f46e5?style=flat-square"></a>
</p>

<p><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p>
  <a href="https://felixjiashengfu.github.io/open-histpol-index/"><strong>▶ Live Web Atlas</strong></a> ·
  <a href="#what-this-is">What This Is</a> ·
  <a href="#ecosystem-panorama-13-platforms">Ecosystem</a> ·
  <a href="#14-domains">Domains</a> ·
  <a href="#mathematical--algorithmic-foundations">Methodology &amp; Math</a> ·
  <a href="#architecture--weekly-automation">Architecture</a> ·
  <a href="#quick-start--programmatic-usage">Quick Start</a> ·
  <a href="#verification-ci--license">Verification &amp; License</a>
</p>

<p align="center"><a href="https://github.com/FelixJiashengFu/open-histpol-index#start-of-content" title="Open the repository and select Star at the top right"><img src=".github/star.svg" width="192" height="36" alt="Star on GitHub · open-histpol-index"></a></p>

<img src="docs/assets/hero-preview.svg" width="920" alt="Entry counts and shares for 14 fields, with a heatmap of the number of entries shared by each pair.">

<sub>Panel A shows shares of all 50,240 entries. An entry can belong to several fields. Both axes in B use the field numbers from A. Slashes mark self-comparisons.</sub>

</div>

---

## What This Is

Much of the software and data that historians and political scientists use is not under a single GitHub topic, and a large part of it is not on GitHub at all:

- **CRAN, R-universe, PyPI and Stata SSC.** Political methodology lives in packages such as `pscl`, `MCMCpack`, `wnominate`, `rdrobust`, `fixest` and Stata modules from the SSC archive.
- **Research software directories.** The SSH Open Marketplace and the Research Software Directory describe tools, services and workflows for the humanities and social sciences.
- **Dataverse and Zenodo.** Replication archives for journal articles (AJPS, APSR, JOP and many others) and DOI-minted software and data.
- **Project websites.** Datasets such as V-Dem, the Correlates of War, ParlGov, the Manifesto Project, Voteview, IPUMS, Pleiades and the China Biographical Database are distributed from their own pages.
- **Lessons, papers and models.** Programming Historian lessons, data papers in the Journal of Open Humanities Data, and HTR, NER and political-text models on Hugging Face.
- **GitLab and research forges.** Digital-humanities infrastructure hosted on gitlab.com, Codeberg, Huma-Num and SourceForge.

Specialised low-star GitHub repositories stay invisible to lists sorted by stars.

**`OpenHistPolIndex`** puts all of them into one deduplicated atlas, synced every week. It adds bilingual (ZH + EN) descriptions, structured search operators, ZH↔EN synonyms, and a documented ranking formula. Descriptions say what a tool or dataset does and take no political position.

<table>
  <tr>
    <td align="center" width="25%"><h3>50,240</h3><sub>Verified tools and datasets<br>38,393 GitHub · 11,847 beyond GitHub</sub></td>
    <td align="center" width="25%"><h3>13 × 24</h3><sub>Populated platforms<br>× discovery channels</sub></td>
    <td align="center" width="25%"><h3>24,893</h3><sub>Active niche gems (&lt;60★)<br>from a G = 0.9472 long tail</sub></td>
    <td align="center" width="25%"><h3>&lt; 60 ms</h3><sub>Search latency gate (CI)<br>16.44 MB columnar index (1.72×)</sub></td>
  </tr>
</table>

| What you want to do | Entry point | What it gives you |
|---|---|---|
| **Explore and filter all 50,240 entries** | [**Live Web Atlas**](https://felixjiashengfu.github.io/open-histpol-index/) (`src/`) | Search with `lang:`, `license:`, `platform:`, `stars:>` and `-negation`; ZH↔EN synonyms such as 选举 ↔ election; 14 domains; 13 platforms; 8 historical periods and 13 world regions (`era:medieval region:europe`); a saved list; CSV/JSON/BibTeX export |
| **Start from a research question** | [**Research guides**](https://felixjiashengfu.github.io/open-histpol-index/?tab=guides) | 20 step-by-step routes (handwriting recognition, roll calls, redistricting, Chinese historical texts …) that name 192 tools and datasets and say where things go wrong |
| **Ask from an AI assistant or the terminal** | [`mcp/`](mcp/) | An MCP server and a command line tool without dependencies; Node 18 or later is enough |
| **Follow updates or fetch static JSON** | [`feed.xml`](https://felixjiashengfu.github.io/open-histpol-index/feed.xml) · [`api/v1/index.json`](https://felixjiashengfu.github.io/open-histpol-index/api/v1/index.json) · [`llms.txt`](https://felixjiashengfu.github.io/open-histpol-index/llms.txt) | A weekly Atom feed, JSON files per domain, period and region, and a site description for language models |
| **Read the math & architecture notes** | [`docs/METHODOLOGY_AND_ARCHITECTURE.md`](docs/METHODOLOGY_AND_ARCHITECTURE.md) | Derivations from the 24-bit provenance mask and Gini $`G=0.9472`$ to $`s^\star=2{,}153\star`$ saturation, with 21 checks |
| **Query the compact index from code** | [`public/data/repos.json`](public/data/repos.json) · [`meta.json`](public/data/meta.json) | 23-column dictionary/bitmask schema (`1.72×` smaller than keyed JSON) plus 541 curated [`desc_zh.json`](public/data/desc_zh.json) summaries |
| **Suggest a missing tool or dataset, or run a local sync** | [Submit issue](https://github.com/FelixJiashengFu/open-histpol-index/issues/new?template=submit-repo.yml) · [`scripts/sync_refresh.py`](scripts/sync_refresh.py) | Submissions from any of the 13 forges or registries, plus a batched refresh |

Three engineering guarantees:

1. **Homonyms are rejected.** History and politics words collide with unrelated software: shell, browser and git `history`, merge `conflict` resolution, Java `WAR` files, Raft `leader election`, `third-party` packages, `party` planners and `court` booking apps. Every candidate passes [`score_relevance`](scripts/taxonomy.py) with negative boundary guards. Trusted research orgs, CRAN and the SSH Open Marketplace take precedence. Unit tests and catalog gates check this.
2. **Each tool appears once.** When a CRAN, PyPI, Stata, SSH Open Marketplace, Dataverse, Zenodo or journal record shares a GitHub slug, DOI or specific homepage with another record, `merge_all_platforms.py` folds it into the canonical card. Several papers about the same tool fold into one journal card. Provenance bits, normalized licenses, install commands and peer-review flags carry over. The result has **zero duplicate `full_name` keys** across all 50,240 entries.
3. **Counts add up and outputs are deterministic.** Platform, language and license partitions each sum to exactly $`50{,}240`$. `scripts/gen_visuals.py` writes byte-identical SVG figures on every run.

---

## Ecosystem Panorama (13 Platforms)

<div align="center">
<img src="docs/assets/ecosystem-panorama.svg" width="920" alt="Platform counts on a logarithmic scale, with the ten most common language and license labels. 23.6% of entries come from outside GitHub.">
</div>

<!-- oci:sort-rows col=4 -->

| # | Platform ID | Integrated sources & coverage | Tools | Share |
|---:|---|---|---:|---:|
| 0 | `github` | 310 strict topics, 59 README queries, 117 research orgs and labs, 15 awesome lists, JOSS, arXiv code links, crates.io, npm, 331 curated seeds | **38,393** | 76.4% |
| 1 | `dataverse` | Replication data from Harvard Dataverse, Borealis, DataverseNL and AUSSDA | **5,954** | 11.9% |
| 2 | `registries` | SSH Open Marketplace tools and workflows, and the Research Software Directory | **1,975** | 3.9% |
| 3 | `packages` | PyPI, npm and crates.io via ecosyste.ms | **1,116** | 2.2% |
| 4 | `huggingface` | HTR, NER, historical-language and political-text models and datasets | **769** | 1.5% |
| 5 | `zenodo` | DOI-minted software and datasets on Zenodo and DataCite | **535** | 1.1% |
| 6 | `journals` | Software and data papers: JOSS, Journal of Open Humanities Data, Research Data Journal for the Humanities and Social Sciences (via OpenAlex) | **480** | 1.0% |
| 7 | `lessons` | Programming Historian lessons in four languages | **297** | 0.6% |
| 8 | `cran` | CRAN task views and packages for history, political science, surveys and text, plus R-universe | **198** | 0.4% |
| 9 | `academic-web` | Project and institute sites (`V-Dem`, `Correlates of War`, `ParlGov`, `Manifesto Project`, `Voteview`, `IPUMS`, `Pleiades`, `CBDB`) | **172** | 0.3% |
| 10 | `sourceforge` | Classic releases such as `Gramps` and history software | **164** | 0.3% |
| 11 | `stata` | Stata SSC modules indexed by RePEc (`rdrobust`, `coefplot`, `reghdfe`) | **151** | 0.3% |
| 12 | `gitlab` | GitLab.com, Codeberg and research forges such as Huma-Num | **36** | 0.1% |

<!-- /oci:sort-rows -->

---

## 14 Domains

Every entry carries a 14-bit domain bitmask (`domMask`) and a list of indices into the 75 subfields (`subIdxs`). Across the 50,240 entries there are **72,099** domain assignments in total, or **1.435 domains per tool**. The Shannon entropy is $`H = 3.488\text{ bits}`$, which is **91.6%** of $`\log_2 14`$:

<!-- oci:sort-rows col=5 -->

| # | Domain ID | Name · 名称 | Subfields | Tools | Landmark tools |
|---:|---|---|---:|---:|---|
| 1 | `infrastructure-education` | Research Infrastructure, Teaching & General · 研究基础设施、教学与综合 | 5 | **14,740** | `Dataverse`, `OpenRefine`, Programming Historian, awesome lists |
| 2 | `archives-heritage` | Archives, Libraries & Cultural Heritage · 档案、图书馆与文化遗产 | 7 | **8,747** | `Mirador`, `Universal Viewer`, `Omeka S`, `AtoM`, `Archivematica`, `pywb` |
| 3 | `methods-css` | Political Methodology & Computational Social Science · 政治方法论与计算社会科学 | 6 | **7,957** | `fixest`, `rdrobust`, `MatchIt`, `DeclareDesign`, `Mesa`, `rrtools` |
| 4 | `policy-law-government` | Public Policy, Law & Government · 公共政策、法律与政府 | 6 | **7,115** | `eyecite`, Comparative Agendas, `courtlistener`, open-government APIs |
| 5 | `texts-editions` | Digital Texts & Scholarly Editions · 数字文本与学术编辑 | 6 | **6,195** | `TEI`, `kraken`, `eScriptorium`, `CollateX`, `Passim`, `CLTK` |
| 6 | `elections-voting` | Elections & Voting · 选举与投票 | 5 | **4,835** | `GerryChain`, `MEDSL` data, `rcv`, `electionguard` |
| 7 | `legislatures-parties` | Legislatures, Parties & Political Elites · 立法机构、政党与政治精英 | 5 | **4,586** | `wnominate`, `pscl`, Voteview, ParlGov, Manifesto Project |
| 8 | `political-text` | Political Text & Discourse Analysis · 政治文本与话语分析 | 7 | **4,481** | `quanteda`, `stm`, `ConfliBERT`, ParlSpeech, Media Cloud |
| 9 | `quantitative-history` | Historical Demography, Economy & Quantitative History · 历史人口、经济与计量史学 | 5 | **4,010** | `Gramps`, `ipumsr`, `convertdate`, Maddison data, Clio Infra |
| 10 | `spatial-history` | Historical GIS & Spatial History · 历史地理信息与空间史 | 5 | **3,193** | `Allmaps`, `Recogito`, `TimelineJS`, `rcarbon`, `Linked Places` |
| 11 | `conflict-ir` | Conflict, Security & International Relations · 冲突、安全与国际关系 | 5 | **2,194** | `peacesciencer`, UCDP, ACLED, Correlates of War, `MPEDS` |
| 12 | `public-opinion` | Public Opinion & Survey Research · 民意与调查研究 | 5 | **1,773** | `survey`, `srvyr`, `pewmethods`, ANES, ESS, `edsl` |
| 13 | `comparative-governance` | Comparative Politics, Democracy & Governance · 比较政治、民主与治理 | 4 | **1,519** | `vdemdata`, `democracyData`, Polity, Constitute |
| 14 | `networks-prosopography` | Prosopography, Networks & Linked Historical Data · 人物志、网络与历史关联数据 | 4 | **754** | `Nodegoat`, `CBDB`, `csLink`, `Wikidata` tools, `Palladio` |

<!-- /oci:sort-rows -->

---

## Mathematical & Algorithmic Foundations

> **Full methodology**: [**`docs/METHODOLOGY_AND_ARCHITECTURE.md`**](docs/METHODOLOGY_AND_ARCHITECTURE.md) ([简体中文版](docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md)) derives every ranking equation, trap guard, deduplication rule and client retrieval bound. [`scripts/verify_methodology.py`](scripts/verify_methodology.py) backs it with **21 automated checks**.

<div align="center">
<img src="docs/assets/analytics-math-panels.svg" width="920" alt="GitHub star concentration (Gini 0.9472), source counts, impact and recency scores. The top 1% of GitHub repositories account for 68.9% of stars.">
</div>

### 1. Normalized quality score (`compute_quality_and_flags`)

Popularity signals differ across the 13 platforms. They are mapped onto one bounded score $`Q(r) \in [1.0, 100.0]`$ that combines:

- platform-calibrated impact $`I_p`$
- exponentially decaying maintenance recency $`R(\Delta t)`$
- engineering hygiene $`H_{\mathrm{hyg}} \in [0, 20]`$
- provenance $`P_{\mathrm{prov}} \in [0, 13]`$
- a fixed `-18` penalty for archived repositories

```math
Q(r) = \operatorname{clip}_{[1,100]}\!\Bigl(I_p(s, d) + 22\,e^{-\Delta t/365} + H_{\mathrm{hyg}}(r) + \min\!\bigl(13, \tfrac{1}{10}S_{\mathrm{rel}}\bigr) - 18\,\mathbf{1}_{\mathrm{arch}}\Bigr).
```

GitHub impact saturates at $`s^{\star} = 10^{45/13.5} - 1 \approx 2{,}153.43`$ stars, with $`I_{\mathrm{GH}}(s) = \min(45,\, 13.5\log_{10}(s+1))`$. Recency halves every $`t_{1/2} = 365\ln 2 \approx 253.00`$ days.

### 2. Star concentration (Gini $`G`$) and niche-gem detection

Across all $`N = 38{,}393`$ GitHub repositories, ordered by stars, the Gini coefficient shows extreme skew:

```math
G = \frac{\sum_{i=1}^{N}(2i - N - 1)\,s_{(i)}}{N\sum_{i=1}^{N} s_{(i)}} = 0.9472 \qquad (\text{top }1\% = 68.9\%\text{ of stars},\;\; s < 60\text{ accounts for }96.8\%).
```

Sorting by stars alone hides specialised research code. OpenHistPolIndex surfaces **24,893 active niche gems** (`49.5%` of the catalog) with this rule:

```math
\mathrm{IsNicheGem}(r) \iff \neg\mathrm{archived} \;\land\; s < 60 \;\land\; (\Delta t \le 365 \lor \mathrm{has\_release}) \;\land\; S_{\mathrm{rel}} \ge 35.
```

### 3. Channel overlap (capture–recapture)

Every record packs a 24-bit source mask $`\sigma_i`$:

- **46,159 entries (`91.9%`)** are found by one channel alone ($`\operatorname{popcount}(\sigma_i)=1`$).
- **4,081 entries (`8.1%`)** are confirmed by 2 to 6 independent channels: `3,452` by 2 channels, `487` by 3 and `142` by 4 or more.

---

## Architecture & Weekly Automation

<div align="center">
<img src="docs/assets/architecture-pipeline.svg" width="920" alt="Weekly data flow from 13 platforms through deduplication, classification and validation to the catalog, metadata, Chinese descriptions and changelog.">
</div>

| Path | Role & contents |
|---|---|
| [`scripts/taxonomy.py`](scripts/taxonomy.py) | 14 domains, 75 subfields, 13 platforms, 24 sources, trap guards, trusted research orgs and quality scoring |
| [`scripts/facets.py`](scripts/facets.py) | 8 historical periods and 13 world regions, assigned only on explicit evidence in the text |
| [`scripts/crawl_github.py`](scripts/crawl_github.py) · [`discover_rest.py`](scripts/discover_rest.py) | GitHub crawler: 281 multilingual targeted queries (a quarter of them each week), topics with date sharding, README queries, orgs, awesome lists, JOSS, arXiv code links, crates/npm, plus links found by the external crawlers |
| [`scripts/crawl_science_ai.py`](scripts/crawl_science_ai.py) · [`crawl_forges_pkgs.py`](scripts/crawl_forges_pkgs.py) · [`crawl_ecosystems_ext.py`](scripts/crawl_ecosystems_ext.py) | SSH Open Marketplace, RSD, Programming Historian, CRAN, R-universe, Stata SSC, Dataverse, Zenodo, Hugging Face, OpenAlex; GitLab, Codeberg, Huma-Num, SourceForge; PyPI, npm and crates via ecosyste.ms |
| [`scripts/merge_all_platforms.py`](scripts/merge_all_platforms.py) · [`normalizers.py`](scripts/normalizers.py) | Cross-platform slug/DOI/homepage deduplication, journal-paper consolidation, SPDX/language/URL normalization and the 23-column JSON builder |
| [`scripts/verify_catalog.py`](scripts/verify_catalog.py) · [`verify_methodology.py`](scripts/verify_methodology.py) | Schema, hygiene and benchmark gate, plus 21 mathematical, conservation and empirical checks |
| [`scripts/gen_visuals.py`](scripts/gen_visuals.py) · [`render_docs.py`](scripts/render_docs.py) · [`check_math.mjs`](scripts/check_math.mjs) | Deterministic EN/ZH SVG figures (`docs/assets/`), README rendering from templates, MathJax and link linter |
| [`data/`](data/) · [`public/data/`](public/data/) | 331 GitHub seeds, 172 non-GitHub seeds, 310 strict topics, `repos.json` (`16.44 MB`), `meta.json`, `desc_zh.json` (`541` curated ZH) |
| [`mcp/`](mcp/) · [`scripts/build_site_extras.mjs`](scripts/build_site_extras.mjs) | MCP server and command line tool; static JSON API, Atom feeds, `llms.txt` and sitemap generated at build time |
| [`src/`](src/) | React 19 + TypeScript + Tailwind v4 web atlas (research guides, period × region matrix, insights view, Lorenz and license analytics, structured and ZH↔EN synonym search); WebGL2 glass controls from [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT, see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)) |
| [`.github/workflows/`](.github/workflows/) | [`ci.yml`](.github/workflows/ci.yml) (Python, MathJax, SVG and Vite checks) and [`weekly-sync.yml`](.github/workflows/weekly-sync.yml) (Monday `03:00 UTC` sync and Pages deploy) |

---

## Quick Start & Programmatic Usage

### Run the web atlas locally

```bash
git clone https://github.com/FelixJiashengFu/open-histpol-index.git
cd open-histpol-index
npm ci
npm run dev      # local Vite dev server
npm run build    # production bundle -> dist/
```

### Search from the terminal or an AI assistant (MCP)

```bash
node mcp/cli.mjs search "handwritten text recognition" --period medieval --limit 5
node mcp/cli.mjs guide legislative-voting
claude mcp add openhistpolindex -- node "$PWD/mcp/server.mjs"   # other MCP clients: see mcp/README.md
```

### Full multi-platform crawl (needs `gh auth login` or `GITHUB_TOKEN`)

```bash
python3 -u scripts/crawl_science_ai.py --mode full        # SSHOC, RSD, CRAN, Stata, Dataverse, Zenodo, OpenAlex ...
python3 -u scripts/crawl_forges_pkgs.py --mode full       # GitLab, Codeberg, Huma-Num, SourceForge
python3 -u scripts/crawl_ecosystems_ext.py --mode full    # PyPI, CRAN, npm, crates via ecosyste.ms
python3 -u scripts/crawl_github.py --mode full            # GitHub channels + external links
python3 -u scripts/merge_all_platforms.py --mode full --reclassify
python3 scripts/verify_catalog.py && python3 scripts/verify_methodology.py
python3 scripts/gen_visuals.py && python3 scripts/render_docs.py
```

Optional environment variables: `ZENODO_TOKEN` raises the Zenodo page size; `CRAWLER_USER_AGENT` overrides the generic crawler user agent. The SSH Open Marketplace, Dataverse, OpenAlex and CRAN need no key.

### Query `public/data/repos.json` in Python

```python
import json

meta = json.load(open("public/data/meta.json", encoding="utf-8"))
raw = json.load(open("public/data/repos.json", encoding="utf-8"))
fields = raw["fields"]  # 23 compact columns

el_bit = 1 << next(i for i, d in enumerate(meta["domains"]) if d["id"] == "elections-voting")
el_tools = sorted(
    (dict(zip(fields, row)) for row in raw["rows"] if row[10] & el_bit),
    key=lambda r: -r["quality"],
)
print(f"{len(el_tools)} election tools and datasets; top-1: {el_tools[0]['fullName']} (Q={el_tools[0]['quality']})")
```

---

## Verification, CI & License

```bash
# 1. Python taxonomy, trap-guard, connector, deduplication and seed tests
python3 -m unittest discover -s scripts/tests -v

# 2. Catalog integrity and cross-platform benchmark gate
python3 scripts/verify_catalog.py

# 3. 21 mathematical, conservation, Gini and seed-recall checks
python3 scripts/verify_methodology.py

# 3b. Every number in this README is rendered from docs/templates/*.tpl + public/data
python3 scripts/render_docs.py --check

# 4. Deterministic SVG generation and MathJax/link validation
python3 scripts/gen_visuals.py
(cd scripts && npm ci) && node scripts/check_math.mjs README.md README.zh-CN.md docs/METHODOLOGY_AND_ARCHITECTURE.md docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md

# 5. TypeScript build and client latency benchmark (< 60 ms per query)
npm run build && node scripts/verify_frontend.mjs
```

* **License**: [MIT License](LICENSE). Catalog entries link to upstream projects, which keep their own licenses.
* **Author**: **Fe** ([@FelixJiashengFu](https://github.com/FelixJiashengFu)) · sister projects [OpenChemIndex](https://github.com/FelixJiashengFu/open-chem-index) · [OpenPhysIndex](https://github.com/FelixJiashengFu/open-phys-index) · [OpenMathIndex](https://github.com/FelixJiashengFu/open-math-index).
