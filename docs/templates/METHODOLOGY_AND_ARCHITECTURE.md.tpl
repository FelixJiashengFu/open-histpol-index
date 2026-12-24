# Methodology, Mathematical Foundations, and System Architecture

**English** · [简体中文](METHODOLOGY_AND_ARCHITECTURE.zh-CN.md) · [← Back to README](../README.md)

OpenHistPolIndex is a deterministic system for discovering, deduplicating and searching open tools, code and public data for history and political science. It spans **13 hosting platforms**, **{{sources_n}} discovery channels**, **{{domains_n}} domains** and **{{subs_n}} subfields**. Rankings do not rely on raw GitHub star counts or on single-tag queries. Every record in [`public/data/repos.json`](../public/data/repos.json) has passed the statistical, bitmask and deduplication invariants implemented in [`scripts/`](../scripts/) and [`src/`](../src/).

Every formula, threshold and measurement below is checked by the **21 automated checks** in [`scripts/verify_methodology.py`](../scripts/verify_methodology.py). [`scripts/check_math.mjs`](../scripts/check_math.mjs) parses every math expression with MathJax.

---

## Contents

1. [Discovery topology and {{sources_n}}-channel capture–recapture](#1-discovery-topology-and-{{sources_n}}-channel-capturerecapture)
2. [Homonym-resistant relevance scoring (`score_relevance`)](#2-homonym-resistant-relevance-scoring-score_relevance)
3. [Multi-label bitmask taxonomy, Shannon entropy and co-occurrence (`classify_repo`)](#3-multi-label-bitmask-taxonomy-shannon-entropy-and-co-occurrence-classify_repo)
4. [Normalized quality score, logarithmic saturation and exponential decay (`compute_quality_and_flags`)](#4-normalized-quality-score-logarithmic-saturation-and-exponential-decay-compute_quality_and_flags)
5. [Long-tail star concentration (Lorenz curve, Gini coefficient) and niche gems](#5-long-tail-star-concentration-lorenz-curve-gini-coefficient-and-niche-gems)
6. [Canonical identity and cross-platform deduplication (`merge_all_platforms`)](#6-canonical-identity-and-cross-platform-deduplication-merge_all_platforms)
7. [Columnar bitmask encoding and client-side retrieval (`loadCatalog.ts`, `searchEngine.ts`)](#7-columnar-bitmask-encoding-and-client-side-retrieval-loadcatalogts-searchenginets)
8. [Fault-tolerant weekly automation and the theory ↔ code ↔ check map](#8-fault-tolerant-weekly-automation-and-the-theory--code--check-map)

---

## 1. Discovery topology and {{sources_n}}-channel capture–recapture

Software and data for history and political science are spread across many kinds of host:

- general code forges: `github`, `gitlab` (with Codeberg and research forges such as Huma-Num), `sourceforge`
- the R registries CRAN and R-universe (`cran`), other package registries (`packages`: PyPI, npm, crates.io) and Stata SSC modules indexed by RePEc (`stata`)
- research software directories: the SSH Open Marketplace and the Research Software Directory (`registries`)
- data repositories: four Dataverse installations (`dataverse`), Zenodo and DataCite (`zenodo`)
- the AI hub `huggingface`
- software and data papers: JOSS, the Journal of Open Humanities Data and the Research Data Journal via OpenAlex (`journals`)
- Programming Historian lessons (`lessons`)
- standalone project and institute websites: `academic-web`

Each verified record $`r_i \in \mathcal{C}`$ carries a {{sources_n}}-bit provenance mask $`\sigma_i \in [1, 2^{ {{sources_n}} }-1]`$. Its bits record which discovery channels $`s \in \mathcal{S}`$ (`len(SOURCES) == {{sources_n}}`) found the record:

```math
\sigma_i = \sum_{k=0}^{|\mathcal{S}|-1} \mathbf{1}_{\{s_k \text{ recalled } r_i\}}\,2^k,
\qquad
c_i = \operatorname{popcount}(\sigma_i) \ge 1.
```

The live catalog has **{{total}}** verified entries: **{{gh}}** on GitHub and **{{non_gh}}** elsewhere. The capture–recapture multiplicity $`c_i`$ measures how well the channels complement each other:

- **{{ch1}} entries (`{{ch1_pct}}%`)** are found by a single channel ($`c_i = 1`$). Without that channel they would be missed. Examples are CRAN-only R packages, Stata modules, Dataverse replication archives and datasets that exist only on a project page.
- **{{ch_multi}} entries (`{{ch_multi_pct}}%`)** are confirmed by two or more channels: {{ch2}} with $`c_i=2`$, {{ch3}} with $`c_i=3`$ and {{ch4p}} with $`c_i \ge 4`$.

The external crawlers also feed GitHub links back into the GitHub crawler (`channel_external_links`). A GitHub repository that is linked from the SSH Open Marketplace, CRAN, PyPI or Zenodo therefore keeps those provenance bits on its canonical card.

---

## 2. Homonym-resistant relevance scoring (`score_relevance`)

History and politics vocabulary collides with unrelated software all the time:

- shell, browser and git `history` (`atuinsh/atuin`, `remix-run/history`, history viewers)
- merge `conflict` resolution, Java `WAR` files and `third-party` dependencies
- `leader election`, `vote` and `byzantine` consensus in distributed systems (`hashicorp/raft`)
- `policy` networks in reinforcement learning
- history-themed video games and mods, `party` planners, `court` booking apps
- historical stock prices and trading backtests
- generic computer-vision and chatbot projects that mention a historical dataset in passing
- tools that check whether a language model's output is true: they call it fact-checking, but it has nothing to do with political claims
- everyday uses in other languages: browsing history, historical weather and exam politics in Chinese, `historia clínica` (a medical file) in Spanish. [`EVERYDAY_PHRASES_RE`](../scripts/taxonomy.py) takes these phrases out of the text before domain words are counted
- repositories that spread fake installers under borrowed topics (`is_malware_lure`)

[`score_relevance`](../scripts/taxonomy.py) adds several kinds of evidence:

- a seed bypass (`120` points) and a fork penalty (`-50` points)
- negative boundary predicates (`TRAP_RE` plus contextual guards for distributed systems, reinforcement learning, games and generic machine learning). Overriding a guard needs several distinct strong domain terms or a strict domain topic.
- a `+25` bonus for repositories on trusted humanities and social-science forges (`TRUSTED_DOMAIN_HOSTS`: `gitlab.huma-num.fr`, `gitlab.gwdg.de/dariah-de`, `gitlab.inria.fr/almanach`, …)
- provenance and metadata evidence

```math
S_{\mathrm{rel}}(r) = \sum_{s \in \sigma(r)} w_s + w_{\mathrm{org}}\mathbf{1}_{\mathrm{org}} + w_{\mathrm{host}}\mathbf{1}_{\mathrm{trusted\ host}} + w_{\mathrm{topic}}\bigl(\lvert T \cap T_{\mathrm{strict}}\rvert\bigr) + w_{\mathrm{dom}}\bigl(\lvert U_{\mathrm{dom}}\rvert\bigr) + w_{\mathrm{meta}}(r).
```

Every repository in `FORBIDDEN_TRAPS` must be absent from the catalog. These include `hashicorp/raft`, `atuinsh/atuin`, `remix-run/history`, `gitkraken/vscode-gitlens`, `electron/electron` and `ollama/ollama`. Unit tests ([`test_taxonomy.py`](../scripts/tests/test_taxonomy.py)) and catalog gates ([`verify_catalog.py`](../scripts/verify_catalog.py), and check #14 in [`verify_methodology.py`](../scripts/verify_methodology.py)) enforce this.

---

## 3. Multi-label bitmask taxonomy, Shannon entropy and co-occurrence (`classify_repo`)

Tools and datasets often cross field boundaries. For example, `eventdata/ConfliBERT` spans `political-text` and `conflict-ir`, and `sjankin/UnitedNations` spans `conflict-ir` and `political-text`. OpenHistPolIndex stores domain membership as a {{domains_n}}-bit mask $`m_i^{\mathrm{dom}}`$ together with a primary domain index $`d_i^{\star}`$. They satisfy the membership invariant:

```math
m_i^{\mathrm{dom}} = \sum_{d \in D_i} 2^d \neq 0,
\qquad
\bigl(m_i^{\mathrm{dom}} \mathbin{\&} 2^{d_i^\star}\bigr) \neq 0.
```

Across all **{{total}}** entries and **{{subs_n}} subfields**, the domain assignments sum to $`\sum_{d} N_d = {{dom_assign_tex}}`$, or **{{avg_doms}} domains per entry**. With the domain proportions $`p_d = N_d / \sum_{k} N_k`$, the Shannon entropy is:

```math
H(D) = -\sum_{d} p_d \log_2 p_d = {{entropy}}\text{ bits}
\qquad
\left(\frac{H(D)}{\log_2 {{domains_n}}} = {{entropy_pct}}\%\text{ of maximum uniformity}\right).
```

A normalized entropy of $`{{entropy_pct}}\%`$ means coverage is balanced across the fields, from digital texts, archives and historical GIS through quantitative history and prosopography, political text, elections, legislatures, public opinion, conflict, comparative governance, policy and law, and methods to research infrastructure and teaching.

**Periods and regions.** [`facets.py`](../scripts/facets.py) gives every record two more masks: `eraMask` ({{eras_n}} historical periods) and `regionMask` ({{regions_n}} world regions). A label is set only when the name, description or topics state a period, dynasty, date or place; nothing is inferred, so a missing label means only that the text does not say. At present {{era_tagged}} records (`{{era_tagged_pct}}%`) have a period and {{region_tagged}} (`{{region_tagged_pct}}%`) a region. Values written by hand in the seed files (`eras`, `regions`) override the detection.

---

## 4. Normalized quality score, logarithmic saturation and exponential decay (`compute_quality_and_flags`)

A CRAN package, a Stata module, a Dataverse replication archive, a data paper with citations, a Hugging Face model and a flagship GitHub library collect very different popularity signals. [`compute_quality_and_flags`](../scripts/taxonomy.py) maps them all onto one bounded score $`Q(r) \in [1.0, 100.0]`$:

```math
Q(r) = \operatorname{clip}_{[1,100]}\!\Bigl(I_p(s, d) + R(\Delta t) + H_{\mathrm{hyg}}(r) + P_{\mathrm{prov}}(r) - 18\,\mathbf{1}_{\mathrm{archived}}\Bigr).
```

### 4.1 Platform-specific impact compression $`I_p(s, d) \in [0, 45]`$

For a GitHub repository with $`s \ge 0`$ stars, impact grows logarithmically and saturates at $`45.0`$ points:

```math
I_{\mathrm{GH}}(s) = \min\!\bigl(45.0,\; 13.5\log_{10}(s + 1)\bigr),
\qquad
s^{\star} = 10^{45/13.5} - 1 \approx 2{,}153.43\text{ stars}.
```

Past the saturation point $`s^{\star} \approx 2{,}153`$ stars, extra stars add no impact. This stops very popular repositories from drowning out field-critical codes with $`200\text{–}2{,}000`$ stars. Other platforms combine stars or likes with log-scaled downloads ($`\log_{10}(d+1)`$) and curated-registry floors: `26–28` points for seeds, `18` points for CRAN, the software directories and Programming Historian, `20` points for project websites and `16` points for archives. For journals the stored count is citations, scored on a log scale with a `12` point floor.

### 4.2 Exponential recency decay $`R(\Delta t) \in [0, 22]`$

Maintenance credit decays smoothly with $`\Delta t \ge 0`$, the number of days since the last commit or release:

```math
R(\Delta t) = 22.0 \exp\!\left(-\frac{\Delta t}{365}\right),
\qquad
t_{1/2} = 365\ln 2 \approx 253.00\text{ days},
\qquad
R(365) = \frac{22}{e} \approx 8.093.
```

### 4.3 Hygiene, provenance and the archive penalty

- **Hygiene $`H_{\mathrm{hyg}} \in [0, 20]`$**: `8` points for a tagged release (`release_tag`), `6` for an explicit SPDX license and `6` for a description of at least 15 characters.
- **Provenance $`P_{\mathrm{prov}} \in [0, 13]`$**: $`\min(13.0, S_{\mathrm{rel}} / 10.0)`$.
- **Archive penalty**: `-18.0` points when `is_archived` is true. Check #4 verifies the exact value.

Across all {{total}} records, the quality scores span $`[{{q_min}}, {{q_max}}]`$ with median **{{q_median}}** and mean **{{q_mean}}**.

---

## 5. Long-tail star concentration (Lorenz curve, Gini coefficient) and niche gems

Order the GitHub repositories by non-decreasing stars, $`s_{(1)} \le s_{(2)} \le \dots \le s_{(N)}`$ with $`N = {{gh_tex}}`$. The Gini coefficient is then:

```math
G = \frac{\sum_{i=1}^{N} (2i - N - 1)\,s_{(i)}}{N \sum_{i=1}^{N} s_{(i)}} = {{gini}}.
```

The distribution is extremely skewed ($`G = {{gini}}`$). The **top 1% of repositories hold {{top1_pct}}% of all stars**, while **{{lt60_pct}}% of GitHub repositories have fewer than 60 stars**. This is why OpenHistPolIndex has a **niche gem** detector (`flags & 4`):

```math
\begin{aligned}
\mathrm{IsNicheGem}(r) \iff\; & \neg \mathrm{archived} \;\land\; s < 60 \;\land\; \bigl(\Delta t \le 365 \lor \mathrm{has\_release}\bigr) \\
& \land\; \bigl(S_{\mathrm{rel}} \ge 35 \lor \mathrm{curated\ signal}\bigr).
\end{aligned}
```

A curated signal is a seed, a JOSS paper, a research-org membership, or an arXiv code link. For records outside GitHub, the activity window extends to $`\Delta t \le 540`$ days. CRAN, Stata, the software directories, Programming Historian, Dataverse and Zenodo count as active, the citation platform (journals) is excluded, and downloads must stay below $`d < 50{,}000`$. Across the live catalog, **{{niche}} entries (`{{niche_pct}}%`)** qualify as active niche gems.

---

## 6. Canonical identity and cross-platform deduplication (`merge_all_platforms`)

[`merge_all_platforms.py`](../scripts/merge_all_platforms.py) merges the crawls and seeds without creating duplicate cards. It uses two tiers of identity:

1. **GitHub slug.** [`extract_github_slug`](../scripts/normalizers.py) maps any GitHub URL (`https://www.github.com/quanteda/quanteda.git`, `/releases/...`) to a lowercase `owner/repo` key and ignores routes that are not repositories (`topics`, `orgs`, `marketplace`). When a CRAN, PyPI, Stata, SSH Open Marketplace, Dataverse, Zenodo or journal record points to an existing slug, it is folded into the GitHub record. Its channel bits (`src_mask`), install command (`prefer_install_cmd`), homepage and peer-review bit (`flags & 8`) carry over.
2. **DOI, URL and homepage.** Other records are also deduplicated by:
   - normalized DOI ([`extract_doi`](../scripts/normalizers.py))
   - canonical URL (`https://host/path`)
   - specific project homepages
   - `(platform, id)` pairs

   [`normalizers.py`](../scripts/normalizers.py) also normalizes SPDX licenses (case-insensitive), language aliases and URLs. The catalog therefore has **zero duplicate `full_name` keys** across all $`{{total_tex}}`$ records (check #15).

**A package keeps only its own stars.** Registries link a package to the repository it is built from. For a plugin in a monorepo, that repository's stars say nothing about the plugin. [`is_own_repo`](../scripts/normalizers.py) compares the two names: only a package that is the subject of its repository inherits stars, and if that repository is already listed, the package becomes its install command instead of a second card (`settle_registry_packages`).

---

## 7. Columnar bitmask encoding and client-side retrieval (`loadCatalog.ts`, `searchEngine.ts`)

The browser filters all {{total}} entries instantly with no backend server. `public/data/repos.json` packs each record into a **{{fields_n}}-element tuple**. Language (`langIdx`) and license (`licIdx`) are dictionary-encoded, and `flags`, `domMask` and `srcMask` are integer bitmasks. Measured on the live catalog:

- Columnar `repos.json` is **`{{repos_mb}} MB`**, compared with **`{{keyed_mb}} MB`** as keyed-object JSON. That is a **{{compression}}× compression ratio** (**{{savings_pct}}% smaller**, about `{{repos_gz_mb}} MB` over gzip).
- Client hydration ([`hydrateCatalog`](../src/data/loadCatalog.ts)) does the following:
  - lower-cases strings once
  - packs each record's own text (name, description, topics, curated Chinese) into ~1,024-record chunks. Records with CJK or other wide characters get chunks of their own, so the rest stays one-byte in V8
  - sanitizes URLs (`safeHttpUrl`)
  - caches mask expansions
  - merges `public/data/desc_zh.json` (`{{desc_zh_n}}` curated entries)
- Query execution ([`filterAndSortRepos`](../src/data/searchEngine.ts)) parses the structured operators `lang:`, `license:`, `platform:`, `domain:`, `era:`, `region:`, `stars:>`, `-negation` and `"exact"`. It expands ZH↔EN synonym groups (选举 ↔ election, 议会 ↔ parliament, 手写识别 ↔ HTR, …) and applies bitwise `AND` predicates (`domMask & domBit`, `srcMask & srcBit`). Each term is compiled once per query. Its matches against domain, subfield, platform, registry and language labels become bitmasks. Its matches in record text come from one native `indexOf` pass per chunk, not one `includes` call per record. A variant that contains a shorter variant is skipped, because its hits are a subset. [`verify_frontend.mjs`](../scripts/verify_frontend.mjs) times every benchmark query and domain filter. It fails the build if any single query takes 60 ms or more.

---

## 8. Fault-tolerant weekly automation and the theory ↔ code ↔ check map

Every Monday at `03:00 UTC`, [`.github/workflows/weekly-sync.yml`](../.github/workflows/weekly-sync.yml) runs these steps:

1. Snapshot `public/data/{meta,repos}.json`.
2. Run the external crawlers:
   - [`crawl_science_ai.py`](../scripts/crawl_science_ai.py) for the SSH Open Marketplace, RSD, Programming Historian, CRAN, R-universe, Stata SSC, Dataverse, Zenodo, Hugging Face and OpenAlex
   - [`crawl_forges_pkgs.py`](../scripts/crawl_forges_pkgs.py) for GitLab, Codeberg, Huma-Num and SourceForge
   - [`crawl_ecosystems_ext.py`](../scripts/crawl_ecosystems_ext.py) for PyPI, CRAN, npm and crates.io via ecosyste.ms

   Each connector fails on its own and keeps its last verified snapshot during an outage.
3. Run [`crawl_github.py`](../scripts/crawl_github.py). This includes the external-links channel.
4. Merge with `merge_all_platforms.py` (`--reclassify` in full mode). A circuit breaker aborts the sync if the catalog would drop below 85% of its previous size.
5. Enforce `verify_catalog.py` and `verify_methodology.py`.
6. Regenerate the deterministic SVGs and the README numbers, rebuild the Vite app and, once GitHub Pages is enabled for the repository, deploy it.

| Concept / invariant | Expression / definition | Implementation | Automated check |
|---|---|---|---|
| Provenance bitmask | $`\sigma_i = \sum_{k} \mathbf{1}_k 2^k`$, $`\operatorname{popcount}(\sigma_i)\ge 1`$ | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #10, #18 |
| Homonym guards | Negative regex + distributed-systems/RL/game/generic-ML guards + trusted hosts | [`taxonomy.py`](../scripts/taxonomy.py) | [`test_taxonomy.py`](../scripts/tests/test_taxonomy.py), #14 |
| Multi-label bitmask | $`m_i^{\mathrm{dom}} \neq 0`$, $`(m_i^{\mathrm{dom}} \mathbin{\&} 2^{d_i^\star}) \neq 0`$ | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #9, #17 |
| Impact saturation | $`I_{\mathrm{GH}} = \min(45, 13.5\log_{10}(s+1))`$ ($`s^\star = 2{,}153`$) | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #1, #3 |
| Recency half-life | $`R(\Delta t) = 22 e^{-\Delta t/365}`$ ($`t_{1/2} = 253\text{ d}`$) | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #2, #4 |
| Star Lorenz & Gini | $`G = \frac{\sum (2i-N-1)s_{(i)}}{N\sum s_{(i)}} = {{gini}}`$ | [`InsightsView.tsx`](../src/components/InsightsView.tsx) | [`verify_methodology.py`](../scripts/verify_methodology.py) #11, #12 |
| Partition conservation | Platforms = languages = licenses = $`{{total_tex}}`$ | [`merge_all_platforms.py`](../scripts/merge_all_platforms.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #5–#7, #15 |
| Canonical dedup | `extract_github_slug` + DOI + normalized URL/homepage | [`normalizers.py`](../scripts/normalizers.py), [`merge_all_platforms.py`](../scripts/merge_all_platforms.py) | [`test_merge_dedup.py`](../scripts/tests/test_merge_dedup.py), #13 |
| Columnar retrieval | {{fields_n}}-column tuple (`{{compression}}×`), operators + bitmask filter (< 60 ms per query) | [`loadCatalog.ts`](../src/data/loadCatalog.ts), [`searchEngine.ts`](../src/data/searchEngine.ts) | [`verify_frontend.mjs`](../scripts/verify_frontend.mjs), #19 |
