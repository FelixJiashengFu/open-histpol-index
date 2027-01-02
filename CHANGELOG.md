# Changelog

All notable releases and catalog milestones of **OpenHistPolIndex** are documented here.

## [v1.2.0] — 2027-01-02

Integrates all 31 pull requests (`#42`–`#72`) plus the GitHub Star shortcut from `main`.

### Catalog & data hygiene
- **Frequency-sorted `topicsVocab` dictionary** (`#48`): encodes column 13 (`topics`) as integer indices into a deduplicated, frequency-sorted `topicsVocab` table in `public/data/repos.json` while keeping `public/data/repos_top.json` self-contained with raw strings.
- **Canonicalized licenses & complete citations** (`#67`): consolidates fragmented SPDX license aliases (`EUPL-1.2`, `ODbL-1.0`, `ISC`, `Etalab-2.0`, `ICU`, `BSL-1.0`, `CNRI-Python-GPL-Compatible`, `PDDL-1.0`, reducing distinct licenses from 76 to 68 with zero 40-char truncations), unifies CSV/JSON export schemas converting `pushedDays >= 9999` sentinels to `""`/`null`, matches Zenodo record URLs as DOIs, and completes non-GitHub forge author and fallback year metadata in citations.
- **Boundary-aware description truncation** (`#65`): adds shared `truncate_description` (`scripts/normalizers.py`) and `truncateAtWordBoundary` (`src/data/citations.ts`) across ingestion, carry-over repair, and BibTeX/APA citations, eliminating legacy 240-char mid-word cutoffs.
- **Weekly freshness gating & noise filters** (`#69`): gates `is_new` (`flags & 2`) by freshness and archive status, clears stale `is_new` carryover on re-audit, ranks `new_repos` by recency-weighted score, expands `NOISE_RE` and `EVERYDAY_PHRASES_RE` guards, and surfaces recency metadata across `WeeklyView`, Atom feeds, and MCP `whats_new`.
- **Stricter era/region facet rules** (`#59`): requires historical context for `charters?` (medieval) and East-German context for `ddr` (cold-war), and enforces a 5-year minimum overlap threshold for multi-era year spans.

### Frontend startup & runtime performance
- **Chunked Web Worker hydration** (`#49`): offloads `repos.json` fetch, UTF-8 decode, `JSON.parse`, `topicsVocab` decoding, and hydration to `src/data/catalogWorker.ts` streaming 1,000-row batches with automatic time-sliced fallback.
- **Parallel boot & lazy weekly changelog** (`#50`): embeds `generated_at` and top-200 `descZhMap` in `repos_top.json`, boots `meta.json`, `repos_top.json`, `desc_zh.json`, and `repos.json` concurrently (two-phase worker protocol), and fetches `weekly_changelog.json` only when the Weekly tab opens.
- **Lazy-loaded secondary views** (`#51`): splits `WeeklyView` out of `InsightsView` and lazy-loads `InsightsView`, `WeeklyView`, `GuidesView`, and `RepoDrawer` via `lazyWithRetry` behind `ErrorBoundary` (guarded by `scripts/verify_lazy_views.mjs`).
- **Faster search, sorting, similarity & UI updates** (`#43`, `#44`, `#45`, `#60`): adds lazy `Int32Array` pre-sorted index caches per non-quality sort mode, `WeakMap`-cached domain/subfield posting lists with bounded top-K in `findSimilarRepos`, narrowed `useFilteredRepos` memo deps, `React.memo` on `DomainAtlas`/`FilterSidebar`, pending search dimming/`aria-busy`, monotonic push history in `useUrlFilters`, and `WeakMap`-cached `computeEraRegionMatrix`.
- **Faster taxonomy classification** (`#42`): partitions non-ASCII fallback regexes behind `str.isascii()` in `scripts/taxonomy.py`.

### Web atlas UX
- **Unified UI language & shared links** (`#55`, `#71`): stores `?ui=zh|en` in `useUrlFilters` with shared `resolveInitialLang` and Apple-aware `{shortcut}` detection (`⌘K`/`Ctrl+K`), cleans Chinese labels, and centralizes `REPO_URL`/`CHANGELOG_URL` in `src/data/projectLinks.ts` so all chrome changelog links point to `CHANGELOG.md` instead of `/releases`.
- **Saved shortlist workflow** (`#61`): adds a Saved shortcut pill in `Header` and `RepoListToolbar`, bypasses full-catalog wait on empty Saved lists with `EmptySavedView`, and adds a bulk **Clear saved** action.
- **Inline hydration, error & focus states** (`#64`): opens `RepoDrawer` immediately for `?repo=` with hydrating progress, retryable error, and not-found views; routes `WeeklyView` jumps directly through `setRepoParam`; adds export pending spinner, inline Cancel, and `role="alert"` Retry/Dismiss failure banners; resets drawer focus on similar-entry navigation via `focusResetKey`.
- **Toolbar exports, sidebar scroll & typography** (`#68`): consolidates CSV/JSON/BibTeX into an accessible `Export` dropdown menu, removes duplicate sidebar syntax chips and inner scrollboxes, relaxes display heading tracking, and fixes CJK wrapping and search placeholder clipping.
- **Insights cross-filtering, Guides caching & drawer filters** (`#56`, `#59`): resets active filters cleanly on Insights drill-downs via `replaceFilters`, renders `bothCount` in the period × region matrix with a sticky Period column and clickable era/region headers, caches `guides.json` with heading focus and hydration-failure fallbacks, and converts `RepoDrawer` facet/topic pills into interactive filter buttons.
- **GitHub Star shortcut**: integrates the Star button in `Header`, `SiteFooter`, and generated README templates from `main`.

### Open interfaces & MCP
- **Paginated static JSON API, Atom & Open API links** (`#58`): adds `Open API` nav link, balanced 4-column footer (`Open API & MCP`), locale-aware Atom subscribe link in `WeeklyView`, backwards-compatible `.page-{n}.json` pagination in `scripts/build_site_extras.mjs`, and unified `metric(e)` handling for `min_stars` in MCP/CLI queries.

### Crawler throughput & security
- **HTTP keep-alive pool & parallel crawlers** (`#46`, `#47`): adds stdlib thread-local keep-alive pooling with stale-socket reconnect (`scripts/http_utils.py`), runs disjoint weekly external crawlers concurrently in `weekly-sync.yml`, parallelizes institutional GitLabs, and adds bounded concurrency and adaptive GraphQL hydration batches (`80` default) in `scripts/crawl_github.py`.
- **Strict install-command sanitizers** (`#70`): replaces prefix-only allowlists with synchronized full-string anchored regex templates in `scripts/normalizers.py` and `src/data/safeUrl.ts` to prevent CLI argument and inline R/Julia injection.
- **SSRF & API key hardening** (`#52`, `#53`): routes `check_links.py` and `discover_rest.py` through `http_utils.safe_urlopen` and sends `OPENALEX_API_KEY` via `Authorization: Bearer`.

### Accessibility hardening
- **Keyboard, contrast, target sizes, labels, live regions & headings** (`#54`, `#57`, `#62`, `#63`, `#66`, `#72`): removes unmodified `/` shortcut (keeping IME-safe `Ctrl+K`/`Cmd+K`), enforces 24×24 px close target on the search syntax popover, aligns accessible names with visible labels on save and citation copy buttons (WCAG 2.2 SC 2.5.3), adopts `--border-control` on buttons (SC 1.4.11), portals `LiveAnnouncer` to `document.body` (SC 4.1.3), adds `inline` mode to `LoadingView`, and nests card headings cleanly at `h3` (SC 1.3.1, guarded by `scripts/verify_heading_hierarchy.mjs`).

## [v1.1.0] — 2026-12-24

### Catalog
- 1,546 new entries and 1,164 removed. New ones come from 281 targeted multilingual searches (17,783 repositories seen, 1,431 kept) and from 121 more GitHub seeds and 137 more project websites, all with Chinese summaries.
- Removed: tools that check language-model output but were filed under political fact-checking, more software homonyms (time-series databases, AWS policy linters, archive file libraries), and repositories that spread fake installers under borrowed topics.
- Registry packages no longer show the stars of a monorepo they merely live in; 52 packages lost borrowed stars, one of them 15,601.
- 75 subfields (was 72): `fake-news-detection`, `influence-operations` and `oral-history-av`.
- Two new dimensions, assigned only on explicit evidence: 8 historical periods and 13 world regions (`scripts/facets.py`; columns `eraMask` and `regionMask`).
- `scripts/discover_rest.py` and a `targeted_queries` channel in the weekly crawl, a quarter of the queries each week.

### Web atlas
- Period and region filters, `era:` and `region:` search operators, and a period × region matrix under Insights.
- 20 bilingual research guides that lead from a question to tools and datasets.
- A saved list kept in the browser, and BibTeX export.
- The preview image for shared links now shows this project; it was still the OpenBioIndex card.
- Citations, a command menu, keyboard shortcuts, error recovery and many accessibility and speed fixes from 34 pull requests by google-labs-stitch.
- The hero folds into a search bar while you search, filter or read a view, so results and guides start at the top of the screen.
- Search operator menu; negated operators (`-lang:r`, `-platform:github`), star ranges (`stars:100..500`) and quoted values (`lang:"jupyter notebook"`).
- When something fails, the page says what and offers a retry: a failed download, missing weekly data, or one broken section no longer blanks the page. Counts and exports wait for the full catalog and are never worked out from the first 200 entries.
- A true percentage while the full catalog downloads.
- The glass redraws only when something behind it changes. Its light still follows the cursor, but only a cursor near the glass; moving the mouse elsewhere on the page no longer redraws it.
- Descriptions carry their language for screen readers. About 400 Korean, Japanese, Russian, Arabic and other descriptions were labelled "EN".
- A navigation menu on phones, a "clear all" button, and a visible message when copying fails.

### Open interfaces
- `mcp/`: an MCP server and a command line tool without dependencies.
- Generated at build time: a static JSON API (`api/v1`), Atom feeds in English and Chinese, `llms.txt` and a sitemap.

## [v1.0.0]

First version of OpenHistPolIndex, the history and political science counterpart of [OpenChemIndex](https://github.com/FelixJiashengFu/open-chem-index).

### Catalog
- Taxonomy of 14 domains and 72 subfields: digital texts and editions, archives and heritage, historical GIS, quantitative history, prosopography and networks, political text, elections, legislatures and parties, public opinion, conflict and international relations, comparative governance, policy and law, political methodology and computational social science, and research infrastructure.
- 13 platforms and 24 discovery channels. Connectors for the SSH Open Marketplace, the Research Software Directory, Programming Historian, CRAN and R-universe, Stata SSC (RePEc), four Dataverse installations, Zenodo, DataCite, Hugging Face, OpenAlex data journals, gitlab.com, Codeberg, Huma-Num GitLab and SourceForge.
- Homonym guards for software senses of history and politics words: shell, browser and git history, merge conflicts, WAR files, leader election, third-party packages, party planners.
- 210 curated GitHub seeds and 35 project websites (V-Dem, Correlates of War, ParlGov, Manifesto Project, Voteview, IPUMS, Pleiades, CBDB …), all with Chinese summaries. Every subfield has at least one seed.
- Descriptions are neutral: they say what a tool or dataset does and take no political position.

### Web atlas
- Favicon with a Roman numeral, section sign, pilcrow and check mark, and icons for the 14 domains.
- ZH↔EN synonym groups (选举 ↔ election, 议会 ↔ parliament, 手写识别 ↔ HTR, 文本即数据 ↔ text as data …) and a glossary for automatic bilingual descriptions.

### Tooling
- README and methodology documents are rendered from `docs/templates/*.tpl` with live catalog numbers; CI fails on drift.
- History and politics benchmarks and trap lists in `verify_catalog.py`, `verify_methodology.py` and `verify_frontend.mjs`.
