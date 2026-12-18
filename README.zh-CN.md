<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="OpenHistPolIndex logo">

<h1>OpenHistPolIndex</h1>

<p><b>每周更新的历史学与政治学开源工具、代码与公开数据多平台图谱</b><br>
13 大平台 · 24 条发现渠道 · 14 个领域 · 72 个子方向 · 中英双语检索</p>

<p><a href="README.md">English</a> · <b>简体中文</b></p>

</div>

> **第一次完整抓取尚未完成。** 本页是占位说明。第一次抓取通过校验后，每周同步流程会用完整生成的 README（收录数字、领域表格、图表与方法论）替换本页。

## 这是什么

OpenHistPolIndex 收录历史学、数字人文与政治学研究中使用的开源软件、代码仓库与公开数据集。来源包括 GitHub，以及这类工作真正集中的地方：CRAN 与 R-universe、PyPI、Stata SSC、SSH Open Marketplace 与 Research Software Directory、Programming Historian 教程、Dataverse 复现数据仓储、Zenodo、Hugging Face、OpenAlex 收录的数据论文、GitLab 与 Huma-Num 等科研代码托管、SourceForge，以及 V-Dem、Correlates of War 等项目官网。

每条记录都会跨平台去重，归入 14 个领域与 72 个子方向，配上中英双语简介，并按公开的公式排序。简介只描述工具或数据本身能做什么，不表达任何政治立场。

## 目录结构

- `scripts/`：爬虫、跨平台合并、校验关卡、图表与文档生成
- `data/`：发现配置、精选种子与中文简介分片
- `src/`：React + Vite 网页图谱
- `docs/templates/`：由实时数据渲染的 README 与方法论模板

姊妹项目：[OpenChemIndex](https://github.com/FelixJiashengFu/open-chem-index) · [OpenPhysIndex](https://github.com/FelixJiashengFu/open-phys-index) · [OpenMathIndex](https://github.com/FelixJiashengFu/open-math-index)。

协议：[MIT](LICENSE)。
