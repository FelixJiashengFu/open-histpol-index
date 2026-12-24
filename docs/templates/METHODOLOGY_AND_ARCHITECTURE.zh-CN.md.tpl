# 方法论、数理基础与系统架构

[English](METHODOLOGY_AND_ARCHITECTURE.md) · **简体中文** · [← 返回 README](../README.zh-CN.md)

OpenHistPolIndex 是一个确定性的历史学与政治学开源工具、代码与公开数据的发现、去重与检索系统，覆盖 **13 个托管平台**、**{{sources_n}} 条发现通道**、**{{domains_n}} 大领域**与 **{{subs_n}} 个子方向**。排序不依赖 GitHub 原始星标数，也不依赖单一话题检索。[`public/data/repos.json`](../public/data/repos.json) 中的每条记录都通过了 [`scripts/`](../scripts/) 与 [`src/`](../src/) 实现的统计、位掩码与去重不变量。

下文所有公式、阈值与实测数据都由 [`scripts/verify_methodology.py`](../scripts/verify_methodology.py) 的 **20 项自动核验**检查；[`scripts/check_math.mjs`](../scripts/check_math.mjs) 用 MathJax 解析每一个数学表达式。

---

## 目录

1. [发现拓扑与 {{sources_n}} 通道捕获-再捕获](#1-发现拓扑与-{{sources_n}}-通道捕获-再捕获)
2. [抗同名词的相关度评分（`score_relevance`）](#2-抗同名词的相关度评分score_relevance)
3. [多标签位掩码分类、香农熵与学科交叉（`classify_repo`）](#3-多标签位掩码分类香农熵与学科交叉classify_repo)
4. [归一化质量评分、对数饱和与指数衰减（`compute_quality_and_flags`）](#4-归一化质量评分对数饱和与指数衰减compute_quality_and_flags)
5. [星标长尾集中度（洛伦兹曲线、基尼系数）与小众宝藏](#5-星标长尾集中度洛伦兹曲线基尼系数与小众宝藏)
6. [规范身份与跨平台去重（`merge_all_platforms`）](#6-规范身份与跨平台去重merge_all_platforms)
7. [列式位掩码编码与前端检索（`loadCatalog.ts`、`searchEngine.ts`）](#7-列式位掩码编码与前端检索loadcatalogtssearchenginets)
8. [容错的每周自动化与「理论 ↔ 代码 ↔ 核验」对照表](#8-容错的每周自动化与理论--代码--核验对照表)

---

## 1. 发现拓扑与 {{sources_n}} 通道捕获-再捕获

历史学与政治学的软件与数据分散在多类托管平台上：

- 通用代码平台：`github`、`gitlab`（含 Codeberg 与 Huma-Num 等科研代码平台）、`sourceforge`
- R 注册表 CRAN 与 R-universe（`cran`）、其他软件包仓库（`packages`：PyPI、npm、crates.io），以及 RePEc 索引的 Stata SSC 模块（`stata`）
- 科研软件目录：SSH Open Marketplace 与 Research Software Directory（`registries`）
- 数据仓储：四个 Dataverse 站点（`dataverse`）、Zenodo 与 DataCite（`zenodo`）
- AI 平台 `huggingface`
- 软件与数据论文：经 OpenAlex 收录的 JOSS、Journal of Open Humanities Data 与 Research Data Journal（`journals`）
- Programming Historian 教程（`lessons`）
- 项目与研究所独立网站：`academic-web`

每条已核验记录 $`r_i \in \mathcal{C}`$ 都带有 {{sources_n}} 位来源掩码 $`\sigma_i \in [1, 2^{ {{sources_n}} }-1]`$，各位记录哪些发现通道 $`s \in \mathcal{S}`$（`len(SOURCES) == {{sources_n}}`）找到了它：

```math
\sigma_i = \sum_{k=0}^{|\mathcal{S}|-1} \mathbf{1}_{\{s_k \text{ recalled } r_i\}}\,2^k,
\qquad
c_i = \operatorname{popcount}(\sigma_i) \ge 1.
```

当前目录共有 **{{total}}** 个已核验工具：GitHub 上 **{{gh}}** 个，GitHub 之外 **{{non_gh}}** 个。捕获-再捕获重数 $`c_i`$ 衡量各通道的互补程度：

- **{{ch1}} 条记录（`{{ch1_pct}}%`）** 只被单一通道发现（$`c_i = 1`$），少了这个通道就会漏掉。例如只在 CRAN 发布的 R 包、Stata 模块、Dataverse 复现数据，以及只有项目网页的数据集。
- **{{ch_multi}} 个工具（`{{ch_multi_pct}}%`）** 被两个或更多通道确认：$`c_i=2`$ 的 {{ch2}} 个，$`c_i=3`$ 的 {{ch3}} 个，$`c_i \ge 4`$ 的 {{ch4p}} 个。

外部爬虫找到的 GitHub 链接还会回流给 GitHub 爬虫（`channel_external_links`）。因此被 SSH Open Marketplace、CRAN、PyPI 或 Zenodo 链接的 GitHub 仓库，会在其规范卡片上保留这些来源位。

---

## 2. 抗同名词的相关度评分（`score_relevance`）

历史与政治词汇经常与无关软件撞名：

- shell、浏览器与 git 的 `history`（`atuinsh/atuin`、`remix-run/history`、各类历史记录查看器）
- 合并冲突（merge `conflict`）、Java `WAR` 包与 `third-party` 依赖
- 分布式系统中的 `leader election`、`vote` 与拜占庭共识（`hashicorp/raft`）
- 强化学习中的 `policy` 网络
- 历史题材的电子游戏与模组、`party` 聚会策划、`court` 球场预订应用
- 历史股价与交易回测
- 顺带提到某个历史数据集的通用计算机视觉或聊天机器人项目
- 核对大模型输出是否「属实」的工具：它们自称 fact-checking，却与政治信息核查无关
- 中文等语言里的日常用法：浏览历史、历史天气、考研政治、`historia clínica`（病历）。[`EVERYDAY_PHRASES_RE`](../scripts/taxonomy.py) 先把这些短语从文字里去掉，再数领域词
- 借热门话题标签传播的假安装包仓库（`is_malware_lure`）

[`score_relevance`](../scripts/taxonomy.py) 累加几类证据：

- 种子直通（`120` 分）与 fork 扣分（`-50` 分）
- 负边界谓词（`TRAP_RE` 加上分布式系统、强化学习、游戏与通用机器学习等上下文守卫）。推翻守卫需要多个不同的强领域术语，或一个严格领域话题。
- 托管在可信人文与社会科学平台（`TRUSTED_DOMAIN_HOSTS`：`gitlab.huma-num.fr`、`gitlab.gwdg.de/dariah-de`、`gitlab.inria.fr/almanach`……）上的仓库加 `25` 分
- 来源与元数据证据

```math
S_{\mathrm{rel}}(r) = \sum_{s \in \sigma(r)} w_s + w_{\mathrm{org}}\mathbf{1}_{\mathrm{org}} + w_{\mathrm{host}}\mathbf{1}_{\mathrm{trusted\ host}} + w_{\mathrm{topic}}\bigl(\lvert T \cap T_{\mathrm{strict}}\rvert\bigr) + w_{\mathrm{dom}}\bigl(\lvert U_{\mathrm{dom}}\rvert\bigr) + w_{\mathrm{meta}}(r).
```

`FORBIDDEN_TRAPS` 中的每个仓库都必须不在目录里，包括 `hashicorp/raft`、`atuinsh/atuin`、`remix-run/history`、`gitkraken/vscode-gitlens`、`electron/electron` 与 `ollama/ollama`。单元测试（[`test_taxonomy.py`](../scripts/tests/test_taxonomy.py)）与目录门禁（[`verify_catalog.py`](../scripts/verify_catalog.py)，以及 [`verify_methodology.py`](../scripts/verify_methodology.py) 第 14 项）负责保证这一点。

---

## 3. 多标签位掩码分类、香农熵与学科交叉（`classify_repo`）

工具与数据经常跨越领域边界。例如 `eventdata/ConfliBERT` 同属 `political-text` 与 `conflict-ir`，`sjankin/UnitedNations` 同属 `conflict-ir` 与 `political-text`。OpenHistPolIndex 用 {{domains_n}} 位掩码 $`m_i^{\mathrm{dom}}`$ 加主领域索引 $`d_i^{\star}`$ 表示学科归属，二者满足成员不变量：

```math
m_i^{\mathrm{dom}} = \sum_{d \in D_i} 2^d \neq 0,
\qquad
\bigl(m_i^{\mathrm{dom}} \mathbin{\&} 2^{d_i^\star}\bigr) \neq 0.
```

全部 **{{total}}** 条记录与 **{{subs_n}} 个子方向**中，学科归属总数为 $`\sum_{d} N_d = {{dom_assign_tex}}`$，即平均每个工具 **{{avg_doms}}** 个学科。记学科占比 $`p_d = N_d / \sum_{k} N_k`$，香农熵为：

```math
H(D) = -\sum_{d} p_d \log_2 p_d = {{entropy}}\text{ bits}
\qquad
\left(\frac{H(D)}{\log_2 {{domains_n}}} = {{entropy_pct}}\%\text{ of maximum uniformity}\right).
```

归一化熵达到 $`{{entropy_pct}}\%`$，说明各领域覆盖均衡：从数字文本、档案与历史地理信息，到计量史学与人物志、政治文本、选举、立法机构、民意调查、冲突、比较治理、政策与法律、研究方法，再到研究基础设施与教学。

**时期与地区。** [`facets.py`](../scripts/facets.py) 另外给每条记录两个掩码：`eraMask`（{{eras_n}} 个历史时期）与 `regionMask`（{{regions_n}} 个世界地区）。只有名称、简介或话题明确写出时期、朝代、年代或地名时才标注，不作推断，所以没有标注只表示「文字里没写」。目前 {{era_tagged}} 条（`{{era_tagged_pct}}%`）有时期，{{region_tagged}} 条（`{{region_tagged_pct}}%`）有地区。种子文件里手工填写的 `eras` 与 `regions` 优先于自动识别。

---

## 4. 归一化质量评分、对数饱和与指数衰减（`compute_quality_and_flags`）

CRAN 包、Stata 模块、Dataverse 复现数据、带引用次数的数据论文、Hugging Face 模型与 GitHub 旗舰库积累的热度信号差别很大。[`compute_quality_and_flags`](../scripts/taxonomy.py) 把它们统一映射到有界评分 $`Q(r) \in [1.0, 100.0]`$：

```math
Q(r) = \operatorname{clip}_{[1,100]}\!\Bigl(I_p(s, d) + R(\Delta t) + H_{\mathrm{hyg}}(r) + P_{\mathrm{prov}}(r) - 18\,\mathbf{1}_{\mathrm{archived}}\Bigr).
```

### 4.1 按平台压缩的影响力 $`I_p(s, d) \in [0, 45]`$

对有 $`s \ge 0`$ 颗星的 GitHub 仓库，影响力按对数增长，在 $`45.0`$ 分处饱和：

```math
I_{\mathrm{GH}}(s) = \min\!\bigl(45.0,\; 13.5\log_{10}(s + 1)\bigr),
\qquad
s^{\star} = 10^{45/13.5} - 1 \approx 2{,}153.43\text{ stars}.
```

超过饱和点 $`s^{\star} \approx 2{,}153`$ 星后，更多星标不再增加影响力分，这样超高人气仓库不会淹没 $`200\text{–}2{,}000`$ 星的学科关键代码。其他平台把星标或点赞与对数下载量（$`\log_{10}(d+1)`$）结合，并设有人工登记库保底分：种子 `26–28` 分，CRAN、软件目录与 Programming Historian `18` 分，项目网站 `20` 分，数据存档 `16` 分。期刊存的是引用次数，按对数计分，保底 `12` 分。

### 4.2 指数活跃度衰减 $`R(\Delta t) \in [0, 22]`$

维护活跃分随 $`\Delta t \ge 0`$（距最近一次提交或发布的天数）平滑衰减：

```math
R(\Delta t) = 22.0 \exp\!\left(-\frac{\Delta t}{365}\right),
\qquad
t_{1/2} = 365\ln 2 \approx 253.00\text{ days},
\qquad
R(365) = \frac{22}{e} \approx 8.093.
```

### 4.3 工程规范度、来源分与归档扣分

- **规范度 $`H_{\mathrm{hyg}} \in [0, 20]`$**：有正式发布标签（`release_tag`）得 `8` 分，有明确 SPDX 许可证得 `6` 分，描述不少于 15 个字符得 `6` 分。
- **来源分 $`P_{\mathrm{prov}} \in [0, 13]`$**：$`\min(13.0, S_{\mathrm{rel}} / 10.0)`$。
- **归档扣分**：`is_archived` 为真时扣 `18.0` 分，第 4 项核验检查该值是否精确。

全部 {{total}} 条记录的质量分范围为 $`[{{q_min}}, {{q_max}}]`$，中位数 **{{q_median}}**，均值 **{{q_mean}}**。

---

## 5. 星标长尾集中度（洛伦兹曲线、基尼系数）与小众宝藏

把 GitHub 仓库按星标从小到大排列为 $`s_{(1)} \le s_{(2)} \le \dots \le s_{(N)}`$（$`N = {{gh_tex}}`$），基尼系数为：

```math
G = \frac{\sum_{i=1}^{N} (2i - N - 1)\,s_{(i)}}{N \sum_{i=1}^{N} s_{(i)}} = {{gini}}.
```

分布极度偏斜（$`G = {{gini}}`$）：**前 1% 的仓库拥有 {{top1_pct}}% 的星标**，而 **{{lt60_pct}}% 的 GitHub 仓库不足 60 星**。因此 OpenHistPolIndex 设有**小众宝藏**识别（`flags & 4`）：

```math
\begin{aligned}
\mathrm{IsNicheGem}(r) \iff\; & \neg \mathrm{archived} \;\land\; s < 60 \;\land\; \bigl(\Delta t \le 365 \lor \mathrm{has\_release}\bigr) \\
& \land\; \bigl(S_{\mathrm{rel}} \ge 35 \lor \mathrm{curated\ signal}\bigr).
\end{aligned}
```

人工信号指种子、JOSS 论文、研究机构成员身份，或 arXiv 代码链接。对 GitHub 之外的记录，活跃窗口放宽到 $`\Delta t \le 540`$ 天；CRAN、Stata、软件目录、Programming Historian、Dataverse 与 Zenodo 视为活跃，引用类平台（期刊）不参与；下载量须低于 $`d < 50{,}000`$。当前目录中共有 **{{niche}} 条记录（`{{niche_pct}}%`）** 属于活跃小众宝藏。

---

## 6. 规范身份与跨平台去重（`merge_all_platforms`）

[`merge_all_platforms.py`](../scripts/merge_all_platforms.py) 合并各爬虫结果与种子时不会产生重复卡片，它使用两层身份：

1. **GitHub 仓库名**：[`extract_github_slug`](../scripts/normalizers.py) 把任意 GitHub URL（`https://www.github.com/quanteda/quanteda.git`、`/releases/...`）映射为小写 `owner/repo` 键，并忽略非仓库路径（`topics`、`orgs`、`marketplace`）。CRAN、PyPI、Stata、SSH Open Marketplace、Dataverse、Zenodo 或期刊记录指向已有仓库时，会并入该 GitHub 记录，其来源位（`src_mask`）、安装命令（`prefer_install_cmd`）、主页与同行评审位（`flags & 8`）一并保留。
2. **DOI、URL 与主页**：其他记录还按以下键去重：
   - 规范化 DOI（[`extract_doi`](../scripts/normalizers.py)）
   - 规范 URL（`https://host/path`）
   - 项目的专属主页
   - `(platform, id)` 二元组

   [`normalizers.py`](../scripts/normalizers.py) 还会规范 SPDX 许可证（不区分大小写）、语言别名与 URL。因此全部 $`{{total_tex}}`$ 条记录中 **`full_name` 重复数为零**（第 15 项核验）。

**软件包只算自己的星标。** 软件包仓库会把包链接到它的源码仓库。如果包只是某个大仓库里的一个插件，那个仓库的星标与它无关。[`is_own_repo`](../scripts/normalizers.py) 比对两者的名字：只有当包就是仓库的主体时才继承星标；如果该仓库已在目录中，这个包就变成仓库的安装命令，而不是第二张卡片（`settle_registry_packages`）。

---

## 7. 列式位掩码编码与前端检索（`loadCatalog.ts`、`searchEngine.ts`）

浏览器无需后端服务器即可即时筛选全部 {{total}} 条记录。`public/data/repos.json` 把每条记录压成 **{{fields_n}} 元组**：语言（`langIdx`）与许可证（`licIdx`）用字典编码，`flags`、`domMask`、`srcMask` 是整数位掩码。在当前目录上实测：

- 列式 `repos.json` 为 **`{{repos_mb}} MB`**，键值对象 JSON 则为 **`{{keyed_mb}} MB`**，压缩比 **{{compression}}×**（体积减少 **{{savings_pct}}%**，gzip 传输约 `{{repos_gz_mb}} MB`）。
- 前端加载（[`hydrateCatalog`](../src/data/loadCatalog.ts)）依次完成：
  - 一次性转小写
  - 把每条记录自身的文本（名称、简介、话题、精选中文简介）按约 1,024 条一组打包。含中日韩或其他宽字符的记录单独成组，其余文本在 V8 中保持单字节存储
  - 清洗 URL（`safeHttpUrl`）
  - 缓存掩码展开结果
  - 合并 `public/data/desc_zh.json`（`{{desc_zh_n}}` 条精选中文简介）
- 查询（[`filterAndSortRepos`](../src/data/searchEngine.ts)）解析 `lang:`、`license:`、`platform:`、`domain:`、`era:`、`region:`、`stars:>`、`-排除词`、`"精确短语"` 等结构化运算符，展开中英同义词组（选举 ↔ election、议会 ↔ parliament、手写识别 ↔ HTR……），再执行按位 `AND` 过滤（`domMask & domBit`、`srcMask & srcBit`）。每个检索词每次查询只编译一次：命中学科、子方向、平台、登记源与语言标签的部分转成位掩码；命中记录文本的部分对每个分组做一次原生 `indexOf` 扫描，而不是对每条记录各调用一次 `includes`。若某个同义词包含另一个更短的同义词，其命中必为子集，直接跳过。[`verify_frontend.mjs`](../scripts/verify_frontend.mjs) 为每条基准查询与学科过滤计时，任何单次查询达到 60 ms 即判构建失败。

---

## 8. 容错的每周自动化与「理论 ↔ 代码 ↔ 核验」对照表

每周一 `03:00 UTC`，[`.github/workflows/weekly-sync.yml`](../.github/workflows/weekly-sync.yml) 依次执行：

1. 备份 `public/data/{meta,repos}.json`。
2. 运行外部爬虫：
   - [`crawl_science_ai.py`](../scripts/crawl_science_ai.py)：SSH Open Marketplace、RSD、Programming Historian、CRAN、R-universe、Stata SSC、Dataverse、Zenodo、Hugging Face、OpenAlex
   - [`crawl_forges_pkgs.py`](../scripts/crawl_forges_pkgs.py)：GitLab、Codeberg、Huma-Num、SourceForge
   - [`crawl_ecosystems_ext.py`](../scripts/crawl_ecosystems_ext.py)：经 ecosyste.ms 的 PyPI、CRAN、npm、crates.io

   每个连接器独立失败；遇到外部故障时保留上一份已核验快照。
3. 运行 [`crawl_github.py`](../scripts/crawl_github.py)，其中包含外部链接通道。
4. 用 `merge_all_platforms.py` 合并（完整模式加 `--reclassify`）。如果目录规模将跌破上一版的 85%，熔断器会中止同步。
5. 强制通过 `verify_catalog.py` 与 `verify_methodology.py`。
6. 重新生成确定性 SVG 与 README 数字，重建 Vite 应用；仓库开启 GitHub Pages 后再自动部署。

| 概念 / 不变量 | 表达式 / 定义 | 实现 | 自动核验 |
|---|---|---|---|
| 来源位掩码 | $`\sigma_i = \sum_{k} \mathbf{1}_k 2^k`$，$`\operatorname{popcount}(\sigma_i)\ge 1`$ | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #10、#18 |
| 同名词守卫 | 负向正则 + 分布式系统/强化学习/游戏/通用机器学习守卫 + 可信平台 | [`taxonomy.py`](../scripts/taxonomy.py) | [`test_taxonomy.py`](../scripts/tests/test_taxonomy.py)、#14 |
| 多标签位掩码 | $`m_i^{\mathrm{dom}} \neq 0`$，$`(m_i^{\mathrm{dom}} \mathbin{\&} 2^{d_i^\star}) \neq 0`$ | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #9、#17 |
| 影响力饱和 | $`I_{\mathrm{GH}} = \min(45, 13.5\log_{10}(s+1))`$（$`s^\star = 2{,}153`$） | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #1、#3 |
| 活跃度半衰期 | $`R(\Delta t) = 22 e^{-\Delta t/365}`$（$`t_{1/2} = 253\text{ d}`$） | [`taxonomy.py`](../scripts/taxonomy.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #2、#4 |
| 星标洛伦兹曲线与基尼系数 | $`G = \frac{\sum (2i-N-1)s_{(i)}}{N\sum s_{(i)}} = {{gini}}`$ | [`InsightsView.tsx`](../src/components/InsightsView.tsx) | [`verify_methodology.py`](../scripts/verify_methodology.py) #11、#12 |
| 划分守恒 | 平台 = 语言 = 许可证 = $`{{total_tex}}`$ | [`merge_all_platforms.py`](../scripts/merge_all_platforms.py) | [`verify_methodology.py`](../scripts/verify_methodology.py) #5–#7、#15 |
| 规范去重 | `extract_github_slug` + DOI + 规范 URL/主页 | [`normalizers.py`](../scripts/normalizers.py)、[`merge_all_platforms.py`](../scripts/merge_all_platforms.py) | [`test_merge_dedup.py`](../scripts/tests/test_merge_dedup.py)、#13 |
| 列式检索 | {{fields_n}} 列元组（`{{compression}}×`），运算符 + 位掩码过滤（单次 < 60 ms） | [`loadCatalog.ts`](../src/data/loadCatalog.ts)、[`searchEngine.ts`](../src/data/searchEngine.ts) | [`verify_frontend.mjs`](../scripts/verify_frontend.mjs)、#19 |
