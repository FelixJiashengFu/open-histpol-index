# Changelog

All notable releases and catalog milestones of **OpenHistPolIndex** are documented here.

## [v1.1.0] — unreleased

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
- The glass redraws only when something behind it changes. Its light still follows the cursor, but only a cursor near the glass; moving the mouse elsewhere on the page no longer costs anything.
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
