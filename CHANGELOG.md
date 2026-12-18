# Changelog

All notable releases and catalog milestones of **OpenHistPolIndex** are documented here.

## [v1.0.0] — unreleased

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
