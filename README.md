<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="OpenHistPolIndex logo">

<h1>OpenHistPolIndex</h1>

<p><b>A weekly-updated, multi-platform atlas of open tools, code and public data for history and political science</b><br>
13 platforms · 24 discovery channels · 14 domains · 72 subfields · bilingual ZH + EN search</p>

<p><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

</div>

> **The first full crawl has not finished yet.** This page is a placeholder. The weekly sync workflow replaces it with the full generated README (catalog numbers, domain tables, figures and methodology) as soon as the first crawl passes verification.

## What this is

OpenHistPolIndex collects open-source software, code repositories and public datasets used in history, digital humanities and political science. Sources include GitHub and the places where much of this work lives: CRAN and R-universe, PyPI, Stata SSC, the SSH Open Marketplace and the Research Software Directory, Programming Historian lessons, Dataverse replication archives, Zenodo, Hugging Face, data papers indexed by OpenAlex, GitLab and research forges such as Huma-Num, SourceForge, and project websites such as V-Dem or the Correlates of War.

Every record is deduplicated across platforms, classified into 14 domains and 72 subfields, given a bilingual description, and ranked with a documented formula. Descriptions say what a tool or dataset does; they take no political position.

## Layout

- `scripts/`: crawlers, cross-platform merge, verification gates, figure and doc rendering
- `data/`: discovery configuration, curated seeds and Chinese description shards
- `src/`: the React + Vite web atlas
- `docs/templates/`: README and methodology templates rendered from the live catalog

Sister projects: [OpenChemIndex](https://github.com/FelixJiashengFu/open-chem-index) · [OpenPhysIndex](https://github.com/FelixJiashengFu/open-phys-index) · [OpenMathIndex](https://github.com/FelixJiashengFu/open-math-index).

License: [MIT](LICENSE).
