<!-- GENERATED FILE: edit docs/templates/README.zh-CN.md.tpl and run `python scripts/render_docs.py`. Numbers are recomputed from public/data on every weekly sync. -->

<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="OpenHistPolIndex logo">

<h1>OpenHistPolIndex · 历史学与政治学开源图谱</h1>

<p><b>每周自动更新的历史学与政治学开源工具、代码与公开数据全景图谱：数字文本与档案、历史地理信息、计量史学、人物志与网络、政治文本、选举、立法机构与政党、民意调查、冲突与国际关系、比较政治与治理、公共政策与法律、计算社会科学</b><br>
50,240 条已核验条目 · 13 大平台 · 24 条发现通道 · 14 大领域 · 75 个子方向 · 中英双语检索（单次查询 &lt; 60 ms）</p>

<p>
  <a href="https://felixjiashengfu.github.io/open-histpol-index/"><img alt="在线图谱 50,240 条目" src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E5%9B%BE%E8%B0%B1-50%2C240%20%E6%9D%A1%E7%9B%AE-7c3aed?style=flat-square"></a>
  <a href="#生态全景13-大代码数据与科研平台"><img alt="平台与通道" src="https://img.shields.io/badge/%E8%A6%86%E7%9B%96%E5%B9%B3%E5%8F%B0-13%20%C2%B7%2024%20%E9%80%9A%E9%81%93-0f766e?style=flat-square"></a>
  <a href="#14-大领域"><img alt="领域与子方向" src="https://img.shields.io/badge/%E9%A2%86%E5%9F%9F-14%20%C2%B7%2075%20%E5%AD%90%E6%96%B9%E5%90%91-ea580c?style=flat-square"></a>
  <a href="docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md"><img alt="21 项数理核验" src="https://img.shields.io/badge/%E6%95%B0%E7%90%86%E6%A0%B8%E9%AA%8C-21%20%E9%A1%B9-15803d?style=flat-square"></a>
  <a href=".github/workflows/ci.yml"><img alt="CI 自动化验证" src="https://img.shields.io/badge/CI-Python%20%2B%20MathJax%20%2B%20Vite-2563eb?style=flat-square"></a>
  <a href="LICENSE"><img alt="MIT 开源协议" src="https://img.shields.io/badge/%E5%8D%8F%E8%AE%AE-MIT-4f46e5?style=flat-square"></a>
</p>

<p><a href="README.md">English</a> · <b>简体中文</b></p>

<p align="center"><a href="https://github.com/FelixJiashengFu/open-histpol-index#start-of-content" title="打开仓库后，点击右上角的 Star"><img src=".github/star-zh.svg" width="182" height="36" alt="在 GitHub 点星 · open-histpol-index"></a></p>

<p>
  <a href="https://felixjiashengfu.github.io/open-histpol-index/"><strong>▶ 在线网页图谱</strong></a> ·
  <a href="#项目简介">项目简介</a> ·
  <a href="#生态全景13-大代码数据与科研平台">生态全景</a> ·
  <a href="#14-大领域">领域分类</a> ·
  <a href="#数理模型与核心算法">数理与方法论</a> ·
  <a href="#系统架构与每周自动同步">架构与流水线</a> ·
  <a href="#快速开始与编程调用">快速开始</a> ·
  <a href="#自动化校验ci-与开源协议">校验与协议</a>
</p>

<img src="docs/assets/hero-preview.zh.svg" width="920" alt="各领域的收录量和领域交集。条形图列出 14 个领域的数量与占比，热图显示每对学科共有的条目数。">

<sub>图 A 的占比以全库 50,240 条记录为分母，同一条记录可归入多个学科。图 B 的行列沿用图 A 的学科编号，斜线表示同一学科。</sub>

</div>

---

## 项目简介

历史学与政治学研究用到的大量软件与数据并不集中在某个 GitHub 话题下，很大一部分甚至根本不在 GitHub 上：

- **CRAN、R-universe、PyPI 与 Stata SSC**：政治方法论大量以软件包形式发布，如 `pscl`、`MCMCpack`、`wnominate`、`rdrobust`、`fixest`，以及 SSC 存档中的 Stata 模块。
- **科研软件目录**：SSH Open Marketplace 与 Research Software Directory 收录人文与社会科学的工具、服务与工作流。
- **Dataverse 与 Zenodo**：期刊论文（AJPS、APSR、JOP 等）的复现数据，以及带 DOI 的软件与数据。
- **项目官网**：V-Dem、Correlates of War、ParlGov、Manifesto Project、Voteview、IPUMS、Pleiades、中国历代人物传记资料库（CBDB）等数据集从各自网站发布。
- **教程、论文与模型**：Programming Historian 教程、Journal of Open Humanities Data 的数据论文，以及 Hugging Face 上的手写识别、命名实体识别与政治文本模型。
- **GitLab 与科研代码平台**：托管在 gitlab.com、Codeberg、Huma-Num 与 SourceForge 上的数字人文基础设施。

那些低星标的专业 GitHub 仓库，按星标排序的清单也看不到。

**`OpenHistPolIndex`** 把以上来源汇成一个去重、每周同步的图谱，提供中英双语简介、结构化检索运算符、中英同义词，以及有公开文档的排序公式。简介只描述工具或数据能做什么，不表达任何政治立场。

<table>
  <tr>
    <td align="center" width="25%"><h3>50,240</h3><sub>已核验工具与数据<br>38,393 个 GitHub · 11,847 个 GitHub 之外</sub></td>
    <td align="center" width="25%"><h3>13 × 24</h3><sub>有收录的平台<br>× 发现通道</sub></td>
    <td align="center" width="25%"><h3>24,893</h3><sub>活跃小众宝藏（&lt;60★）<br>来自 G = 0.9472 的长尾</sub></td>
    <td align="center" width="25%"><h3>&lt; 60 ms</h3><sub>CI 检索延迟门槛<br>16.20 MB 列式索引（1.74×）</sub></td>
  </tr>
</table>

| 你想做什么 | 入口 | 能得到什么 |
|---|---|---|
| **交互式浏览并筛选全部 50,240 条记录** | [**在线网页图谱**](https://felixjiashengfu.github.io/open-histpol-index/)（`src/`） | 支持 `lang:`、`license:`、`platform:`、`stars:>`、`-排除词`；中英同义词（如 选举 ↔ election）；14 大领域、13 个平台；8 个历史时期与 13 个世界地区（`era:medieval region:europe`）；收藏夹；CSV/JSON/BibTeX 导出 |
| **从一个研究问题出发** | [**研究路线**](https://felixjiashengfu.github.io/open-histpol-index/?tab=guides) | 20 条分步路线（手写识别、点名投票、选区重划、中国历史文本……），共引用 192 处工具与数据，并写明常见的坑 |
| **让 AI 助手或终端来查** | [`mcp/`](mcp/) | 零依赖的 MCP 服务器与命令行工具，Node 18 以上即可运行 |
| **订阅更新或取静态 JSON** | [`feed.zh.xml`](https://felixjiashengfu.github.io/open-histpol-index/feed.zh.xml) · [`api/v1/index.json`](https://felixjiashengfu.github.io/open-histpol-index/api/v1/index.json) · [`llms.txt`](https://felixjiashengfu.github.io/open-histpol-index/llms.txt) | 每周更新的 Atom 订阅；按领域、时期、地区切分的 JSON 文件；给语言模型的站点说明 |
| **阅读 8 章数理与架构说明** | [`docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md`](docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md) | 从 24 位来源掩码、基尼系数 $`G=0.9472`$ 到 $`s^\star=2{,}153\star`$ 饱和点的推导，附 21 项核验 |
| **在代码中查询紧凑索引** | [`public/data/repos.json`](public/data/repos.json) · [`meta.json`](public/data/meta.json) | 23 列字典/位掩码结构（比键值 JSON 小 `1.74×`），外加 541 条 [`desc_zh.json`](public/data/desc_zh.json) 中文简介 |
| **推荐遗漏的工具或数据，或本地同步** | [提交 Issue](https://github.com/FelixJiashengFu/open-histpol-index/issues/new?template=submit-repo.yml) · [`scripts/sync_refresh.py`](scripts/sync_refresh.py) | 接受来自 13 个代码平台或注册表的推荐，并支持批量刷新 |

三项工程保证：

1. **拒绝同名词误收**：历史与政治词汇常与无关软件撞名，如 shell、浏览器与 git 的 `history`、合并冲突（merge `conflict`）、Java `WAR` 包、Raft 的 `leader election`、`third-party` 依赖、`party` 聚会策划与 `court` 球场预订应用。每个候选都要经过 [`score_relevance`](scripts/taxonomy.py) 的负边界守卫；可信研究机构、CRAN 与 SSH Open Marketplace 优先。单元测试与目录门禁会检查这一点。
2. **每个工具只出现一次**：当 CRAN、PyPI、Stata、SSH Open Marketplace、Dataverse、Zenodo 或期刊记录与其他记录共享 GitHub 仓库名、DOI 或专属主页时，`merge_all_platforms.py` 把它并入同一张卡片；同一工具的多篇论文合并为一张期刊卡片。来源位、规范化许可证、安装命令与同行评审标记一并保留。全部 50,240 条记录中 **`full_name` 重复数为零**。
3. **数量守恒、输出确定**：平台、语言、许可证三种划分各自精确加总为 $`50{,}240`$；`scripts/gen_visuals.py` 每次运行都生成逐字节相同的 SVG 图。

---

## 生态全景（13 大代码、数据与科研平台）

<div align="center">
<img src="docs/assets/ecosystem-panorama.zh.svg" width="920" alt="各平台收录量（对数刻度），以及最常见的十种语言和许可证标注。23.6% 的条目来自 GitHub 之外。">
</div>

<!-- oci:sort-rows col=4 -->

| # | 平台 ID | 集成来源与覆盖范围 | 工具数 | 占比 |
|---:|---|---|---:|---:|
| 0 | `github` | 310 个严格话题、59 条 README 查询、117 个研究机构与课题组、15 个 awesome 清单、JOSS、arXiv 代码链接、crates.io、npm、331 个人工种子 | **38,393** | 76.4% |
| 1 | `dataverse` | Harvard Dataverse、Borealis、DataverseNL 与 AUSSDA 上的复现数据 | **5,954** | 11.9% |
| 2 | `registries` | SSH Open Marketplace 的工具与工作流，以及 Research Software Directory | **1,975** | 3.9% |
| 3 | `packages` | 经 ecosyste.ms 汇总的 PyPI、npm 与 crates.io | **1,116** | 2.2% |
| 4 | `huggingface` | 手写识别、命名实体识别、历史语言与政治文本模型及数据集 | **769** | 1.5% |
| 5 | `zenodo` | Zenodo 与 DataCite 上带 DOI 的软件与数据集 | **535** | 1.1% |
| 6 | `journals` | 软件与数据论文：JOSS、Journal of Open Humanities Data、Research Data Journal for the Humanities and Social Sciences（经 OpenAlex） | **480** | 1.0% |
| 7 | `lessons` | Programming Historian 四种语言的教程 | **297** | 0.6% |
| 8 | `cran` | CRAN 中历史、政治学、调查与文本相关的任务视图与包，以及 R-universe | **198** | 0.4% |
| 9 | `academic-web` | 项目与研究所网站（`V-Dem`、`Correlates of War`、`ParlGov`、`Manifesto Project`、`Voteview`、`IPUMS`、`Pleiades`、`CBDB`） | **172** | 0.3% |
| 10 | `sourceforge` | `Gramps` 等经典发布与历史软件 | **164** | 0.3% |
| 11 | `stata` | RePEc 索引的 Stata SSC 模块（`rdrobust`、`coefplot`、`reghdfe`） | **151** | 0.3% |
| 12 | `gitlab` | GitLab.com、Codeberg 与 Huma-Num 等科研代码平台 | **36** | 0.1% |

<!-- /oci:sort-rows -->

---

## 14 大领域

每条记录带有 14 位学科位掩码（`domMask`）以及指向 75 个子方向的索引列表（`subIdxs`）。全库 50,240 条记录共有 **72,099** 次领域归属，平均每条 **1.435** 个领域；香农熵 $`H = 3.488\text{ bits}`$，达到 $`\log_2 14`$ 的 **91.6%**：

<!-- oci:sort-rows col=5 -->

| # | 领域 ID | 中英文范围 | 子方向 | 收录条目 | 代表性项目 |
|---:|---|---|---:|---:|---|
| 1 | `infrastructure-education` | 研究基础设施、教学与综合 · Research Infrastructure, Teaching & General | 5 | **14,740** | `Dataverse`、`OpenRefine`、Programming Historian、awesome 清单 |
| 2 | `archives-heritage` | 档案、图书馆与文化遗产 · Archives, Libraries & Cultural Heritage | 7 | **8,747** | `Mirador`、`Universal Viewer`、`Omeka S`、`AtoM`、`Archivematica`、`pywb` |
| 3 | `methods-css` | 政治方法论与计算社会科学 · Political Methodology & Computational Social Science | 6 | **7,957** | `fixest`、`rdrobust`、`MatchIt`、`DeclareDesign`、`Mesa`、`rrtools` |
| 4 | `policy-law-government` | 公共政策、法律与政府 · Public Policy, Law & Government | 6 | **7,115** | `eyecite`、Comparative Agendas、`courtlistener`、政府开放数据接口 |
| 5 | `texts-editions` | 数字文本与学术编辑 · Digital Texts & Scholarly Editions | 6 | **6,195** | `TEI`、`kraken`、`eScriptorium`、`CollateX`、`Passim`、`CLTK` |
| 6 | `elections-voting` | 选举与投票 · Elections & Voting | 5 | **4,835** | `GerryChain`、MEDSL 数据、`rcv`、`electionguard` |
| 7 | `legislatures-parties` | 立法机构、政党与政治精英 · Legislatures, Parties & Political Elites | 5 | **4,586** | `wnominate`、`pscl`、Voteview、ParlGov、Manifesto Project |
| 8 | `political-text` | 政治文本与话语分析 · Political Text & Discourse Analysis | 7 | **4,481** | `quanteda`、`stm`、`ConfliBERT`、ParlSpeech、Media Cloud |
| 9 | `quantitative-history` | 历史人口、经济与计量史学 · Historical Demography, Economy & Quantitative History | 5 | **4,010** | `Gramps`、`ipumsr`、`convertdate`、Maddison 数据、Clio Infra |
| 10 | `spatial-history` | 历史地理信息与空间史 · Historical GIS & Spatial History | 5 | **3,193** | `Allmaps`、`Recogito`、`TimelineJS`、`rcarbon`、`Linked Places` |
| 11 | `conflict-ir` | 冲突、安全与国际关系 · Conflict, Security & International Relations | 5 | **2,194** | `peacesciencer`、UCDP、ACLED、Correlates of War、`MPEDS` |
| 12 | `public-opinion` | 民意与调查研究 · Public Opinion & Survey Research | 5 | **1,773** | `survey`、`srvyr`、`pewmethods`、ANES、ESS、`edsl` |
| 13 | `comparative-governance` | 比较政治、民主与治理 · Comparative Politics, Democracy & Governance | 4 | **1,519** | `vdemdata`、`democracyData`、Polity、Constitute |
| 14 | `networks-prosopography` | 人物志、网络与历史关联数据 · Prosopography, Networks & Linked Historical Data | 4 | **754** | `Nodegoat`、`CBDB`、`csLink`、Wikidata 工具、`Palladio` |

<!-- /oci:sort-rows -->

---

## 数理模型与核心算法

> **完整方法论**：[**`docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md`**](docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md)（[English](docs/METHODOLOGY_AND_ARCHITECTURE.md)）推导了全部排序公式、同名陷阱守卫、去重规则与前端检索复杂度上界，并由 [`scripts/verify_methodology.py`](scripts/verify_methodology.py) 的 **21 项自动核验**支撑。

<div align="center">
<img src="docs/assets/analytics-math-panels.zh.svg" width="920" alt="GitHub 星标集中度（基尼系数 0.9472）、来源数量、影响力与活跃度得分。前 1% 的 GitHub 仓库占全部星标的 68.9%。">
</div>

### 1. 归一化综合质量评分（`compute_quality_and_flags`）

13 个平台的热度信号各不相同，统一映射到有界评分 $`Q(r) \in [1.0, 100.0]`$，由以下几项组成：

- 按平台校准的影响力 $`I_p`$
- 随时间指数衰减的维护活跃度 $`R(\Delta t)`$
- 工程规范度 $`H_{\mathrm{hyg}} \in [0, 20]`$
- 来源可信度 $`P_{\mathrm{prov}} \in [0, 13]`$
- 已归档仓库固定扣 `18` 分

```math
Q(r) = \operatorname{clip}_{[1,100]}\!\Bigl(I_p(s, d) + 22\,e^{-\Delta t/365} + H_{\mathrm{hyg}}(r) + \min\!\bigl(13, \tfrac{1}{10}S_{\mathrm{rel}}\bigr) - 18\,\mathbf{1}_{\mathrm{arch}}\Bigr).
```

GitHub 影响力在 $`s^{\star} = 10^{45/13.5} - 1 \approx 2{,}153.43`$ 星处饱和，$`I_{\mathrm{GH}}(s) = \min(45,\, 13.5\log_{10}(s+1))`$；活跃度每 $`t_{1/2} = 365\ln 2 \approx 253.00`$ 天减半。

### 2. 星标集中度（基尼系数 $`G`$）与小众宝藏识别

把全部 $`N = 38{,}393`$ 个 GitHub 仓库按星标排序，基尼系数显示出极强的偏斜：

```math
G = \frac{\sum_{i=1}^{N}(2i - N - 1)\,s_{(i)}}{N\sum_{i=1}^{N} s_{(i)}} = 0.9472 \qquad (\text{top }1\% = 68.9\%\text{ of stars},\;\; s < 60\text{ accounts for }96.8\%).
```

只按星标排序会埋没专业研究代码。OpenHistPolIndex 用下面的规则找出 **24,893 个活跃小众宝藏**（占全库 `49.5%`）：

```math
\mathrm{IsNicheGem}(r) \iff \neg\mathrm{archived} \;\land\; s < 60 \;\land\; (\Delta t \le 365 \lor \mathrm{has\_release}) \;\land\; S_{\mathrm{rel}} \ge 35.
```

### 3. 通道重叠（捕获-再捕获）

每条记录带有 24 位来源掩码 $`\sigma_i`$：

- **46,159 条（`91.9%`）** 只被一个通道发现（$`\operatorname{popcount}(\sigma_i)=1`$）。
- **4,081 条（`8.1%`）** 被 2 至 6 个独立通道交叉确认：2 个通道 `3,452` 条、3 个通道 `487` 条、4 个及以上 `142` 条。

---

## 系统架构与每周自动同步

<div align="center">
<img src="docs/assets/architecture-pipeline.zh.svg" width="920" alt="每周数据流：13 个平台的数据经去重、分类与校验，生成目录、元数据、中文简介与更新日志。">
</div>

| 路径 | 作用与内容 |
|---|---|
| [`scripts/taxonomy.py`](scripts/taxonomy.py) | 14 大领域、75 个子方向、13 个平台、24 条来源、同名陷阱守卫、可信研究机构与质量评分 |
| [`scripts/facets.py`](scripts/facets.py) | 8 个历史时期、13 个世界地区：只在文字里有明确证据时才标注 |
| [`scripts/crawl_github.py`](scripts/crawl_github.py) · [`discover_rest.py`](scripts/discover_rest.py) | GitHub 爬虫：281 条多语种定向查询（每周轮换四分之一）、按创建日期分片的话题检索、README 查询、组织、awesome 清单、JOSS、arXiv 代码链接、crates/npm，以及外部爬虫发现的链接 |
| [`scripts/crawl_science_ai.py`](scripts/crawl_science_ai.py) · [`crawl_forges_pkgs.py`](scripts/crawl_forges_pkgs.py) · [`crawl_ecosystems_ext.py`](scripts/crawl_ecosystems_ext.py) | SSH Open Marketplace、RSD、Programming Historian、CRAN、R-universe、Stata SSC、Dataverse、Zenodo、Hugging Face、OpenAlex；GitLab、Codeberg、Huma-Num、SourceForge；经 ecosyste.ms 的 PyPI、npm 与 crates |
| [`scripts/merge_all_platforms.py`](scripts/merge_all_platforms.py) · [`normalizers.py`](scripts/normalizers.py) | 跨平台仓库名/DOI/主页去重，SPDX/语言/URL 规范化，生成 23 列 JSON |
| [`scripts/verify_catalog.py`](scripts/verify_catalog.py) · [`verify_methodology.py`](scripts/verify_methodology.py) | 结构、规范度与基准门禁，以及 21 项数学、守恒与实证核验 |
| [`scripts/gen_visuals.py`](scripts/gen_visuals.py) · [`render_docs.py`](scripts/render_docs.py) · [`check_math.mjs`](scripts/check_math.mjs) | 确定性中英文 SVG 图（`docs/assets/`）、从模板渲染 README、MathJax 与链接检查 |
| [`data/`](data/) · [`public/data/`](public/data/) | 331 个 GitHub 种子、172 个非 GitHub 种子、310 个严格话题、`repos.json`（`16.20 MB`）、`meta.json`、`desc_zh.json`（`541` 条精选中文简介） |
| [`mcp/`](mcp/) · [`scripts/build_site_extras.mjs`](scripts/build_site_extras.mjs) | MCP 服务器与命令行工具；构建时生成静态 JSON API、Atom 订阅、`llms.txt` 与站点地图 |
| [`src/`](src/) | React 19 + TypeScript + Tailwind v4 网页图谱（研究路线、时期 × 地区热图、洞察视图、洛伦兹曲线与许可证分析、结构化与中英同义词检索）；WebGL2 玻璃控件来自 [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)（MIT，见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)） |
| [`.github/workflows/`](.github/workflows/) | [`ci.yml`](.github/workflows/ci.yml)（Python、MathJax、SVG 与 Vite 校验）和 [`weekly-sync.yml`](.github/workflows/weekly-sync.yml)（每周一 `03:00 UTC` 同步并部署 Pages） |

---

## 快速开始与编程调用

### 本地运行网页图谱

```bash
git clone https://github.com/FelixJiashengFu/open-histpol-index.git
cd open-histpol-index
npm ci
npm run dev      # 本地 Vite 开发服务器
npm run build    # 生产构建 -> dist/
```

### 在终端或 AI 助手中查询（MCP）

```bash
node mcp/cli.mjs search 手写识别 --period medieval --limit 5
node mcp/cli.mjs guide legislative-voting --lang zh
claude mcp add openhistpolindex -- node "$PWD/mcp/server.mjs"   # 其他 MCP 客户端见 mcp/README.md
```

### 完整多平台爬取（需 `gh auth login` 或 `GITHUB_TOKEN`）

```bash
python3 -u scripts/crawl_science_ai.py --mode full        # SSHOC、RSD、CRAN、Stata、Dataverse、Zenodo、OpenAlex ...
python3 -u scripts/crawl_forges_pkgs.py --mode full       # GitLab、Codeberg、研究机构代码平台、SourceForge
python3 -u scripts/crawl_ecosystems_ext.py --mode full    # 经 ecosyste.ms 的 PyPI、CRAN、npm、crates
python3 -u scripts/crawl_github.py --mode full            # GitHub 各通道 + 外部链接
python3 -u scripts/merge_all_platforms.py --mode full --reclassify
python3 scripts/verify_catalog.py && python3 scripts/verify_methodology.py
python3 scripts/gen_visuals.py && python3 scripts/render_docs.py
```

可选环境变量：SSH Open Marketplace、Dataverse、OpenAlex 与 CRAN 无需密钥；`ZENODO_TOKEN` 提高 Zenodo 每页条数；`CRAWLER_USER_AGENT` 覆盖默认的通用爬虫 UA。

### 用 Python 直接读取 `public/data/repos.json`

```python
import json

meta = json.load(open("public/data/meta.json", encoding="utf-8"))
raw = json.load(open("public/data/repos.json", encoding="utf-8"))
fields = raw["fields"]  # 23 个紧凑列

el_bit = 1 << next(i for i, d in enumerate(meta["domains"]) if d["id"] == "elections-voting")
el_tools = sorted(
    (dict(zip(fields, row)) for row in raw["rows"] if row[10] & el_bit),
    key=lambda r: -r["quality"],
)
print(f"选举相关工具与数据 {len(el_tools)} 个；第一名：{el_tools[0]['fullName']}（Q={el_tools[0]['quality']}）")
```

---

## 自动化校验、CI 与开源协议

```bash
# 1. Python 分类、陷阱守卫、连接器、去重与种子单元测试
python3 -m unittest discover -s scripts/tests -v

# 2. 目录完整性与跨平台基准门禁
python3 scripts/verify_catalog.py

# 3. 21 项数学、守恒、基尼系数与种子召回核验
python3 scripts/verify_methodology.py

# 3b. 本 README 中的所有数字都由 docs/templates/*.tpl + public/data 渲染
python3 scripts/render_docs.py --check

# 4. 确定性 SVG 生成与 MathJax/链接检查
python3 scripts/gen_visuals.py
(cd scripts && npm ci) && node scripts/check_math.mjs README.md README.zh-CN.md docs/METHODOLOGY_AND_ARCHITECTURE.md docs/METHODOLOGY_AND_ARCHITECTURE.zh-CN.md

# 5. TypeScript 构建与前端检索延迟基准（单次查询 < 60 ms）
npm run build && node scripts/verify_frontend.mjs
```

* **开源协议**：[MIT License](LICENSE)。目录条目链接到各上游项目，上游项目保留各自的许可证。
* **作者**：**Fe**（[@FelixJiashengFu](https://github.com/FelixJiashengFu)）· 姊妹项目 [OpenChemIndex](https://github.com/FelixJiashengFu/open-chem-index) · [OpenPhysIndex](https://github.com/FelixJiashengFu/open-phys-index) · [OpenMathIndex](https://github.com/FelixJiashengFu/open-math-index)。
