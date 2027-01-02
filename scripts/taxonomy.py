"""
OpenHistPolIndex 14-Domain History & Political-Science Taxonomy, Disambiguator & Quality Scorer.

Classifies open-source software and open datasets for history, the digital humanities and political
science across 14 domains and 75 subfields, while filtering out the many products that merely borrow
the vocabulary: leader election in Raft/Paxos clusters, Byzantine fault tolerance, git/browser/shell
"history", reinforcement-learning and IAM "policies", third-party and party-game apps, email and ad
"campaigns", zip/tar "archives", Redux "state", DAO and token "governance", blockchain "voting" apps,
grand-strategy video games and mods, PowerShell Empire, game "lobbies", and generic ML tutorials.

Labels only describe what a tool or dataset does. They never rate a party, a country, a politician or a
historical position: the taxonomy is deliberately neutral.
"""

from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from typing import Any

# ---------------------------------------------------------------------------
# 14 Primary Domains + 75 Subfields
# ---------------------------------------------------------------------------

DOMAINS: list[dict[str, Any]] = [
    {
        "id": "texts-editions",
        "name_zh": "数字文本与学术编辑",
        "name_en": "Digital Texts & Scholarly Editions",
        "desc_zh": "TEI/XML 学术编辑、历史文献 OCR 与手写识别 (HTR)、历史语言 NLP、文本复用与文体计量、历史语料库与写本研究。",
        "desc_en": "TEI/XML scholarly editions, OCR & handwritten text recognition for historical documents, historical NLP, text reuse & stylometry, corpora and manuscripts.",
        "icon": "ScrollText",
        "subcategories": [
            {"id": "scholarly-editions", "name_zh": "TEI 与数字学术编辑", "name_en": "TEI & Digital Scholarly Editions"},
            {"id": "ocr-htr", "name_zh": "历史文献 OCR 与手写识别", "name_en": "OCR & Handwritten Text Recognition"},
            {"id": "historical-nlp", "name_zh": "历史语言 NLP 与命名实体", "name_en": "Historical NLP & Named Entities"},
            {"id": "text-reuse-stylometry", "name_zh": "文本复用、文体计量与作者归属", "name_en": "Text Reuse, Stylometry & Authorship"},
            {"id": "historical-corpora", "name_zh": "历史语料库与文本标注", "name_en": "Historical Corpora & Annotation"},
            {"id": "manuscripts-epigraphy", "name_zh": "写本、古文字、铭文与纸草", "name_en": "Manuscripts, Palaeography & Epigraphy"},
        ],
    },
    {
        "id": "archives-heritage",
        "name_zh": "档案、图书馆与文化遗产",
        "name_en": "Archives, Libraries & Cultural Heritage",
        "desc_zh": "IIIF 图像互操作、数字馆藏平台、档案著录与关联数据元数据、数字长期保存、网页存档，以及博物馆/图书馆开放接口与数字化报刊。",
        "desc_en": "IIIF imaging, digital collections platforms, archival description & linked-data metadata, digital preservation, web archiving, GLAM APIs and digitised newspapers.",
        "icon": "Landmark",
        "subcategories": [
            {"id": "iiif-imaging", "name_zh": "IIIF 与数字图像浏览", "name_en": "IIIF & Digital Image Viewers"},
            {"id": "collections-platforms", "name_zh": "数字馆藏与展览平台", "name_en": "Digital Collections & Exhibit Platforms"},
            {"id": "archival-metadata", "name_zh": "档案著录、元数据与关联数据", "name_en": "Archival Description, Metadata & Linked Data"},
            {"id": "digital-preservation", "name_zh": "数字长期保存", "name_en": "Digital Preservation"},
            {"id": "web-archiving", "name_zh": "网页存档与回放", "name_en": "Web Archiving & Replay"},
            {"id": "glam-apis-newspapers", "name_zh": "GLAM 开放接口与数字化报刊", "name_en": "GLAM APIs & Digitised Newspapers"},
            {"id": "oral-history-av", "name_zh": "口述史、访谈与音视频档案", "name_en": "Oral History, Interviews & Audiovisual Archives"},
        ],
    },
    {
        "id": "spatial-history",
        "name_zh": "历史地理信息与空间史",
        "name_en": "Historical GIS & Spatial History",
        "desc_zh": "古地图配准与矢量化、历史地名志、历史行政边界与地图集、时空可视化与时间轴，以及考古数据与计算考古。",
        "desc_en": "Georeferencing & vectorising old maps, historical gazetteers, historical boundaries & atlases, spatiotemporal visualisation & timelines, and archaeological computing.",
        "icon": "Map",
        "subcategories": [
            {"id": "historical-maps", "name_zh": "古地图配准与矢量化", "name_en": "Historical Map Georeferencing"},
            {"id": "gazetteers-placenames", "name_zh": "历史地名志与地名解析", "name_en": "Gazetteers & Place-Name Resolution"},
            {"id": "historical-boundaries", "name_zh": "历史行政边界与地图集", "name_en": "Historical Boundaries & Atlases"},
            {"id": "spatiotemporal-viz", "name_zh": "时空可视化与时间轴", "name_en": "Spatiotemporal Visualisation & Timelines"},
            {"id": "archaeology", "name_zh": "考古数据与计算考古", "name_en": "Archaeological Data & Computing"},
        ],
    },
    {
        "id": "quantitative-history",
        "name_zh": "历史人口、经济与计量史学",
        "name_en": "Historical Demography, Economy & Quantitative History",
        "desc_zh": "人口普查微观数据与历史人口学、家谱与谱牒记录、经济史数据 (价格/工资/贸易/GDP)、年代学与历法换算、计量史学与长时段宏观史数据库。",
        "desc_en": "Census microdata & historical demography, genealogy records, economic-history data (prices, wages, trade, GDP), chronology & calendars, cliometrics and macro-history databases.",
        "icon": "Hourglass",
        "subcategories": [
            {"id": "census-demography", "name_zh": "人口普查与历史人口学", "name_en": "Census & Historical Demography"},
            {"id": "genealogy-records", "name_zh": "家谱、族谱与人事记录", "name_en": "Genealogy & Vital Records"},
            {"id": "economic-history", "name_zh": "经济史数据 (价格/工资/贸易)", "name_en": "Economic History Data"},
            {"id": "chronology-calendars", "name_zh": "年代学与历法换算", "name_en": "Chronology & Calendar Conversion"},
            {"id": "cliometrics-macrohistory", "name_zh": "计量史学与宏观史数据库", "name_en": "Cliometrics & Macro-History Databases"},
        ],
    },
    {
        "id": "networks-prosopography",
        "name_zh": "人物志、网络与历史关联数据",
        "name_en": "Prosopography, Networks & Linked Historical Data",
        "desc_zh": "人物志 (prosopography) 数据库、历史社会网络分析、书信与通信网络、历史知识图谱与 Wikidata 工具。",
        "desc_en": "Prosopographical databases, historical social network analysis, correspondence networks, and historical knowledge graphs & Wikidata tooling.",
        "icon": "Network",
        "subcategories": [
            {"id": "prosopography", "name_zh": "人物志数据库", "name_en": "Prosopography Databases"},
            {"id": "historical-networks", "name_zh": "历史社会网络分析", "name_en": "Historical Network Analysis"},
            {"id": "correspondence", "name_zh": "书信与通信网络", "name_en": "Correspondence & Letters"},
            {"id": "knowledge-graphs", "name_zh": "历史知识图谱与 Wikidata", "name_en": "Historical Knowledge Graphs & Wikidata"},
        ],
    },
    {
        "id": "political-text",
        "name_zh": "政治文本与话语分析",
        "name_en": "Political Text & Discourse Analysis",
        "desc_zh": "文本即数据方法 (主题模型、立场标度)、议会演讲语料、新闻与社交媒体中的政治传播，以及信息可信度、事实核查与宣传研究。",
        "desc_en": "Text-as-data methods (topic models, position scaling), parliamentary speech corpora, political communication in news & social media, and misinformation, fact-checking & propaganda research.",
        "icon": "MessageSquareText",
        "subcategories": [
            {"id": "text-as-data", "name_zh": "文本即数据方法与立场标度", "name_en": "Text-as-Data Methods & Scaling"},
            {"id": "parliamentary-speech", "name_zh": "议会演讲与辩论语料", "name_en": "Parliamentary Speech Corpora"},
            {"id": "political-communication", "name_zh": "新闻与社交媒体政治传播", "name_en": "Political Communication & Media"},
            {"id": "misinformation-factcheck", "name_zh": "事实核查、主张验证与信息可信度", "name_en": "Fact-Checking, Claim Verification & Credibility"},
            {"id": "fake-news-detection", "name_zh": "虚假新闻检测模型与数据集", "name_en": "Fake-News Detection Models & Datasets"},
            {"id": "influence-operations", "name_zh": "宣传、协同操纵与影响行动研究", "name_en": "Propaganda & Influence Operations Research"},
            {"id": "political-nlp-models", "name_zh": "政治领域语言模型与标注数据", "name_en": "Political NLP Models & Labelled Data"},
        ],
    },
    {
        "id": "elections-voting",
        "name_zh": "选举与投票",
        "name_en": "Elections & Voting",
        "desc_zh": "选举结果数据、选举预测与民调汇总、选举制度与社会选择、选区划分分析，以及选举管理与审计工具。",
        "desc_en": "Election results data, forecasting & poll aggregation, electoral systems & social choice, redistricting analysis, and election administration & auditing.",
        "icon": "Vote",
        "subcategories": [
            {"id": "election-results", "name_zh": "选举结果与选民数据", "name_en": "Election Results & Voter Data"},
            {"id": "forecasting-polls", "name_zh": "选举预测与民调汇总", "name_en": "Election Forecasting & Poll Aggregation"},
            {"id": "electoral-systems", "name_zh": "选举制度、计票规则与社会选择", "name_en": "Electoral Systems & Social Choice"},
            {"id": "redistricting", "name_zh": "选区划分与选区形状分析", "name_en": "Redistricting & Districting Analysis"},
            {"id": "election-administration", "name_zh": "选举管理与审计", "name_en": "Election Administration & Auditing"},
        ],
    },
    {
        "id": "legislatures-parties",
        "name_zh": "立法机构、政党与政治精英",
        "name_en": "Legislatures, Parties & Political Elites",
        "desc_zh": "唱名表决与理想点估计、立法与议会数据接口、政党与竞选纲领数据、政治人物与内阁数据，以及法院与司法政治数据。",
        "desc_en": "Roll-call votes & ideal points, legislative & parliamentary data APIs, party & manifesto data, politicians & cabinets, and courts & judicial politics.",
        "icon": "Building2",
        "subcategories": [
            {"id": "roll-call-ideal-points", "name_zh": "唱名表决与理想点估计", "name_en": "Roll-Call Votes & Ideal Points"},
            {"id": "legislative-data", "name_zh": "立法与议会数据接口", "name_en": "Legislative & Parliamentary Data"},
            {"id": "parties-manifestos", "name_zh": "政党与竞选纲领数据", "name_en": "Parties & Manifesto Data"},
            {"id": "political-elites", "name_zh": "政治人物、内阁与精英数据", "name_en": "Politicians, Cabinets & Elites"},
            {"id": "courts-judicial", "name_zh": "法院与司法政治数据", "name_en": "Courts & Judicial Politics"},
        ],
    },
    {
        "id": "public-opinion",
        "name_zh": "民意与调查研究",
        "name_en": "Public Opinion & Survey Research",
        "desc_zh": "调查数据集获取、抽样权重与 MRP、调查实验与联合分析、问卷平台，以及潜变量测量与量表。",
        "desc_en": "Survey dataset access, weighting & MRP, survey experiments & conjoint analysis, questionnaire platforms, and latent measurement & scaling.",
        "icon": "ClipboardList",
        "subcategories": [
            {"id": "survey-datasets", "name_zh": "调查数据集与访问工具", "name_en": "Survey Datasets & Access"},
            {"id": "survey-weighting-mrp", "name_zh": "抽样权重、加权与 MRP", "name_en": "Weighting, Raking & MRP"},
            {"id": "survey-experiments", "name_zh": "调查实验与联合分析", "name_en": "Survey Experiments & Conjoint"},
            {"id": "survey-platforms", "name_zh": "问卷与实验平台", "name_en": "Questionnaire & Experiment Platforms"},
            {"id": "measurement-scaling", "name_zh": "潜变量测量与量表 (IRT)", "name_en": "Measurement & Scaling (IRT)"},
        ],
    },
    {
        "id": "conflict-ir",
        "name_zh": "冲突、安全与国际关系",
        "name_en": "Conflict, Security & International Relations",
        "desc_zh": "冲突事件数据、国家间关系数据集、事件编码与风险预测、抗议与社会运动数据，以及外交、条约与联合国投票数据。",
        "desc_en": "Conflict event data, interstate relations datasets, event coding & forecasting, protest & social-movement data, and diplomacy, treaties & UN voting.",
        "icon": "Globe2",
        "subcategories": [
            {"id": "conflict-events", "name_zh": "冲突与政治暴力事件数据", "name_en": "Conflict & Political Violence Event Data"},
            {"id": "interstate-relations", "name_zh": "国家间关系与国际关系数据集", "name_en": "Interstate Relations Datasets"},
            {"id": "event-coding-forecasting", "name_zh": "事件编码与风险预测", "name_en": "Event Coding & Forecasting"},
            {"id": "protest-movements", "name_zh": "抗议与社会运动数据", "name_en": "Protest & Social-Movement Data"},
            {"id": "diplomacy-treaties", "name_zh": "外交、条约与联合国投票", "name_en": "Diplomacy, Treaties & UN Voting"},
        ],
    },
    {
        "id": "comparative-governance",
        "name_zh": "比较政治、民主与治理",
        "name_en": "Comparative Politics, Democracy & Governance",
        "desc_zh": "民主与政体指数、国家-年份面板与国家代码工具、宪法与政治制度数据，以及腐败与治理质量指标。",
        "desc_en": "Democracy & regime indices, country-year panels and country-code tools, constitutions & institutions data, and corruption & quality-of-government indicators.",
        "icon": "Scale",
        "subcategories": [
            {"id": "democracy-indices", "name_zh": "民主与政体指数", "name_en": "Democracy & Regime Indices"},
            {"id": "country-panels", "name_zh": "国家-年份面板与国家代码", "name_en": "Country-Year Panels & Country Codes"},
            {"id": "constitutions-institutions", "name_zh": "宪法与政治制度数据", "name_en": "Constitutions & Institutions"},
            {"id": "governance-indicators", "name_zh": "腐败与治理质量指标", "name_en": "Corruption & Governance Indicators"},
        ],
    },
    {
        "id": "policy-law-government",
        "name_zh": "公共政策、法律与政府",
        "name_en": "Public Policy, Law & Government",
        "desc_zh": "政策议程与政策扩散、法律文本与立法信息学、开放政府数据平台、政治资金与游说透明度、公民科技与公众参与，以及预算与公共财政数据。",
        "desc_en": "Policy agendas & diffusion, legal text & legislative informatics, open-government data platforms, money-in-politics transparency, civic tech & participation, and budgets & public finance.",
        "icon": "Gavel",
        "subcategories": [
            {"id": "policy-agendas", "name_zh": "政策议程与政策扩散", "name_en": "Policy Agendas & Diffusion"},
            {"id": "law-legal-text", "name_zh": "法律文本与立法信息学", "name_en": "Legal Text & Legislative Informatics"},
            {"id": "open-government-data", "name_zh": "开放政府数据平台", "name_en": "Open Government Data Platforms"},
            {"id": "money-in-politics", "name_zh": "政治资金、游说与信息公开", "name_en": "Campaign Finance, Lobbying & FOI"},
            {"id": "civic-participation", "name_zh": "公民科技与公众参与", "name_en": "Civic Tech & Participation"},
            {"id": "public-finance", "name_zh": "预算与公共财政数据", "name_en": "Budgets & Public Finance"},
        ],
    },
    {
        "id": "methods-css",
        "name_zh": "政治方法论与计算社会科学",
        "name_en": "Political Methodology & Computational Social Science",
        "desc_zh": "因果推断 (双重差分/断点/合成控制/匹配)、多层与时间序列截面模型、基于主体的社会模拟、社会网络分析、可复现研究工具，以及面向社会科学的 AI 与大模型。",
        "desc_en": "Causal inference (DiD, RD, synthetic control, matching), multilevel & TSCS models, agent-based social simulation, social network analysis, replication tooling, and AI & LLMs for social science.",
        "icon": "Sigma",
        "subcategories": [
            {"id": "causal-inference", "name_zh": "因果推断 (DiD/RD/合成控制)", "name_en": "Causal Inference (DiD/RD/Synth)"},
            {"id": "statistical-models", "name_zh": "多层、面板与时间序列截面模型", "name_en": "Multilevel, Panel & TSCS Models"},
            {"id": "agent-based-simulation", "name_zh": "基于主体的社会模拟", "name_en": "Agent-Based Social Simulation"},
            {"id": "social-network-analysis", "name_zh": "社会网络分析", "name_en": "Social Network Analysis"},
            {"id": "replication-reproducibility", "name_zh": "可复现研究与复制材料", "name_en": "Replication & Reproducibility"},
            {"id": "ai-for-social-science", "name_zh": "面向社会科学的 AI 与大模型", "name_en": "AI & LLMs for Social Science"},
        ],
    },
    {
        "id": "infrastructure-education",
        "name_zh": "研究基础设施、教学与综合",
        "name_en": "Research Infrastructure, Teaching & General",
        "desc_zh": "研究数据仓储与客户端、数据清洗与人工标注工具、教程与课程 (如 Programming Historian)、Awesome 资源列表，以及通用数字人文与社会科学工具。",
        "desc_en": "Research data repositories & clients, data cleaning & annotation tools, tutorials & courses (e.g. Programming Historian), awesome lists, and general DH & social-science tools.",
        "icon": "BookOpen",
        "subcategories": [
            {"id": "data-repositories", "name_zh": "研究数据仓储与客户端", "name_en": "Research Data Repositories & Clients"},
            {"id": "annotation-curation", "name_zh": "数据清洗、标注与整理", "name_en": "Data Cleaning, Annotation & Curation"},
            {"id": "tutorials-courses", "name_zh": "教程、课程与教材", "name_en": "Tutorials, Courses & Lessons"},
            {"id": "awesome-directories", "name_zh": "Awesome 列表与资源目录", "name_en": "Awesome Lists & Directories"},
            {"id": "general-research", "name_zh": "通用数字人文与社会科学工具", "name_en": "General DH & Social-Science Tools"},
        ],
    },
]

DOMAIN_INDEX = {d["id"]: i for i, d in enumerate(DOMAINS)}
SUBCATEGORY_LIST: list[dict[str, str]] = []
SUBCATEGORY_INDEX: dict[str, int] = {}
for _dom in DOMAINS:
    for _sub in _dom["subcategories"]:
        SUBCATEGORY_INDEX[_sub["id"]] = len(SUBCATEGORY_LIST)
        SUBCATEGORY_LIST.append({**_sub, "domain_id": _dom["id"]})

GENERIC_SUBCATEGORIES = {"general-research"}
FALLBACK_DOMAIN = "infrastructure-education"
FALLBACK_SUBCATEGORY = "general-research"

# ---------------------------------------------------------------------------
# 13 Platforms & 24 Discovery Sources (29-bit safe for JS bitwise ops)
# ---------------------------------------------------------------------------

PLATFORMS: list[dict[str, str]] = [
    {"id": "github", "name_zh": "GitHub", "name_en": "GitHub"},
    {"id": "gitlab", "name_zh": "GitLab / Codeberg / Huma-Num 等科研代码托管", "name_en": "GitLab, Codeberg & Research Forges"},
    {"id": "cran", "name_zh": "CRAN / R-universe", "name_en": "CRAN & R-universe"},
    {"id": "packages", "name_zh": "PyPI / npm / crates 等包仓库", "name_en": "PyPI, npm, crates & Package Registries"},
    {"id": "stata", "name_zh": "Stata SSC 模块 (RePEc)", "name_en": "Stata SSC Modules (RePEc)"},
    {"id": "registries", "name_zh": "SSH Open Marketplace 与科研软件目录", "name_en": "SSH Open Marketplace & Software Directories"},
    {"id": "dataverse", "name_zh": "Dataverse 社会科学数据仓储", "name_en": "Dataverse Data Repositories"},
    {"id": "zenodo", "name_zh": "Zenodo / DataCite 归档", "name_en": "Zenodo & DataCite"},
    {"id": "huggingface", "name_zh": "Hugging Face 模型/数据集", "name_en": "Hugging Face Hub"},
    {"id": "journals", "name_zh": "软件与数据论文 (JOSS / JOHD / OpenAlex)", "name_en": "Software & Data Papers (JOSS, JOHD, OpenAlex)"},
    {"id": "lessons", "name_zh": "Programming Historian 开放课程", "name_en": "Programming Historian Lessons"},
    {"id": "sourceforge", "name_zh": "SourceForge 经典软件", "name_en": "SourceForge"},
    {"id": "academic-web", "name_zh": "学术官网与独立数据项目", "name_en": "Academic & Standalone Projects"},
]

PLATFORM_INDEX: dict[str, int] = {p["id"]: i for i, p in enumerate(PLATFORMS)}

PLATFORM_ALIASES: dict[str, str] = {
    "codeberg": "gitlab",
    "bitbucket": "gitlab",
    "gitlab-inst": "gitlab",
    "huma-num": "gitlab",
    "framagit": "gitlab",
    "hf": "huggingface",
    "datacite": "zenodo",
    "figshare": "zenodo",
    "r-universe": "cran",
    "runiverse": "cran",
    "r": "cran",
    "pypi": "packages",
    "npm": "packages",
    "crates": "packages",
    "julia": "packages",
    "conda": "packages",
    "ssc": "stata",
    "repec": "stata",
    "sshoc": "registries",
    "ssh-open-marketplace": "registries",
    "rsd": "registries",
    "harvard-dataverse": "dataverse",
    "borealis": "dataverse",
    "openalex": "journals",
    "joss": "journals",
    "johd": "journals",
    "journal": "journals",
    "programming-historian": "lessons",
    "proghist": "lessons",
    "academic": "academic-web",
    "standalone": "academic-web",
}

SOURCES: list[str] = [
    "topic", "readme", "org", "awesome", "joss", "crates", "npm", "seed", "arxiv",
    "gitlab", "cran", "runiverse", "pypi", "stata", "sshoc", "rsd", "proghist",
    "dataverse", "zenodo", "datacite", "huggingface", "openalex", "sourceforge", "academic",
]

SOURCE_BIT: dict[str, int] = {s: (1 << i) for i, s in enumerate(SOURCES)}

SOURCE_ALIASES: dict[str, str] = {
    "codeberg": "gitlab",
    "bitbucket": "gitlab",
    "huma-num": "gitlab",
    "ecosystems": "pypi",
    "r-universe": "runiverse",
    "ssc": "stata",
    "repec": "stata",
    "ssh-open-marketplace": "sshoc",
    "marketplace": "sshoc",
    "programming-historian": "proghist",
    "figshare": "zenodo",
    "hf": "huggingface",
    "johd": "openalex",
    "non_github_seed": "seed",
    "curated": "seed",
}


def normalize_platform(platform: str | None) -> str:
    p = (platform or "github").strip().lower()
    if p in PLATFORM_INDEX:
        return p
    return PLATFORM_ALIASES.get(p, "academic-web")


def normalize_source(source: str | None) -> str | None:
    if not source:
        return None
    base = source.strip().lower().split(":")[0]
    if base in SOURCE_BIT:
        return base
    return SOURCE_ALIASES.get(base)


# ---------------------------------------------------------------------------
# Strict Topics vs Ambiguous Topics & False-Positive Traps
# ---------------------------------------------------------------------------

STRICT_DOMAIN_TOPICS = {
    # Digital humanities & history (general)
    "digital-humanities", "digitalhumanities", "digital-history", "computational-humanities", "humanities",
    "humanities-computing", "history-research", "historical-research", "historical-data", "historical-documents",
    "historical-texts", "historical-sources", "historical-records", "historiography", "historians",
    "public-history", "oral-history", "history-of-science", "medieval", "medieval-studies", "early-modern",
    "ancient-history", "ancient-greek", "classics", "classical-studies", "latin-texts", "philology",
    "computational-philology", "digital-philology", "egyptology", "assyriology", "sinology", "byzantine-studies",
    # Texts & editions
    "tei", "tei-xml", "tei-c", "text-encoding-initiative", "scholarly-edition", "scholarly-editions",
    "digital-edition", "digital-editions", "digital-scholarly-editions", "critical-edition", "collation",
    "historical-ocr", "htr", "handwritten-text-recognition", "handwriting-recognition-historical", "transkribus",
    "escriptorium", "ocr-d", "ocrd", "kraken-ocr", "page-xml", "alto-xml", "historical-nlp", "historical-linguistics",
    "historical-newspapers", "stylometry", "text-reuse", "authorship-attribution", "manuscripts", "manuscript",
    "palaeography", "paleography", "epigraphy", "papyrology", "codicology", "diplomatics",
    # Archives, libraries & heritage
    "cultural-heritage", "glam", "iiif", "iiif-presentation", "iiif-image-api", "mirador", "universal-viewer",
    "archives", "archival", "archival-description", "archivesspace", "atom-archives", "archivematica",
    "digital-preservation", "bagit", "web-archiving", "web-archive", "warc", "wayback-machine", "pywb",
    "heritrix", "internet-archive", "omeka", "omeka-s", "islandora", "collectiveaccess", "ead", "cidoc-crm",
    "dublin-core", "linked-art", "museum", "museums", "museum-collections", "digital-library", "digital-libraries",
    "library-science", "galleries-libraries-archives-museums", "europeana", "dpla", "chronicling-america",
    # Spatial history
    "historical-gis", "hgis", "historical-maps", "old-maps", "georeferencing", "map-georeferencing",
    "gazetteer", "gazetteers", "toponyms", "toponymy", "place-names", "historical-geography", "spatial-humanities",
    "archaeology", "digital-archaeology", "computational-archaeology", "archaeological-data", "numismatics",
    # Quantitative history
    "census", "census-data", "historical-demography", "demography", "population-registers", "ipums",
    "genealogy", "gedcom", "family-history", "family-tree", "economic-history", "cliometrics", "cliodynamics",
    "quantitative-history", "seshat", "chronology", "historical-calendars", "calendar-conversion",
    # Networks & prosopography
    "prosopography", "historical-network-analysis", "correspondence-networks", "letters-edition",
    # Political science (general)
    "political-science", "politicalscience", "polisci", "political-data", "politics", "political",
    "comparative-politics", "international-relations", "political-economy", "public-policy", "policy-analysis",
    "political-methodology", "american-politics", "european-politics", "computational-social-science",
    "social-science", "social-sciences", "sociology", "political-sociology",
    # Political text & communication
    "text-as-data", "political-text", "political-speech", "political-communication", "parliamentary-debates",
    "parliamentary-speeches", "parlamint", "quanteda", "wordfish", "wordscores", "misinformation", "disinformation",
    "fact-checking", "factchecking", "propaganda", "computational-propaganda", "fake-news-detection", "media-bias",
    # Elections & voting
    "elections", "election", "election-data", "election-results", "electoral-data", "election-forecasting",
    "election-polls", "opinion-polls", "polling-data", "voter-data", "voter-file", "voter-registration",
    "turnout", "redistricting", "gerrymandering", "districting", "apportionment", "social-choice",
    "social-choice-theory", "voting-theory", "voting-rules", "ranked-choice-voting", "instant-runoff-voting",
    "proportional-representation", "electoral-systems", "risk-limiting-audits", "election-audit",
    "election-security", "election-administration",
    # Legislatures, parties & elites
    "legislative-data", "legislation", "legislatures", "parliament", "parliaments", "parliamentary-data",
    "congress", "us-congress", "uscongress", "senate", "house-of-representatives", "bundestag", "european-parliament",
    "roll-call", "roll-call-votes", "ideal-points", "nominate", "dw-nominate", "political-parties", "party-manifestos",
    "manifesto-project", "politicians", "members-of-parliament", "cabinets", "courts", "judicial-politics",
    "supreme-court", "scotus", "court-decisions", "case-law",
    # Public opinion & surveys
    "public-opinion", "survey-data", "survey-research", "survey-methodology", "survey-weighting", "raking",
    "mrp", "multilevel-regression-and-poststratification", "conjoint-analysis", "conjoint", "survey-experiments",
    "list-experiment", "anes", "european-social-survey", "world-values-survey", "afrobarometer", "item-response-theory",
    # Conflict & IR
    "conflict-data", "armed-conflict", "political-violence", "conflict-research", "peace-research", "acled",
    "ucdp", "gdelt", "icews", "event-data", "correlates-of-war", "militarized-disputes", "geopolitics",
    "diplomacy", "treaties", "un-voting", "united-nations", "sanctions", "human-rights", "protest",
    "protests", "protest-events", "social-movements", "terrorism-research", "early-warning",
    # Comparative governance
    "democracy", "democratization", "autocracy", "authoritarianism", "regime-types", "v-dem", "vdem", "polity",
    "freedom-house", "country-codes", "countrycode", "constitutions", "constitutional-law", "comparative-constitutions",
    "quality-of-government", "corruption", "anti-corruption", "governance-indicators",
    # Policy, law & government
    "policy-agendas", "comparative-agendas", "policy-diffusion", "legal-informatics", "law", "legal-text",
    "legal-nlp", "legaltech", "legal-tech", "legislative-drafting", "akoma-ntoso", "open-government",
    "opengov", "open-government-data", "government-data", "e-government", "egovernment", "govtech",
    "civic-tech", "civictech", "civic-technology", "civic-engagement", "e-participation", "participatory-democracy",
    "participatory-budgeting", "deliberative-democracy", "decidim", "consul-democracy", "petitions",
    "campaign-finance", "lobbying", "foia", "freedom-of-information", "transparency", "public-finance",
    "public-budget", "government-spending", "public-procurement", "open-contracting", "public-administration",
    # Methods
    "causal-inference-social-science", "difference-in-differences", "regression-discontinuity", "synthetic-control",
    "event-study", "instrumental-variables", "matching-methods", "agent-based-social-simulation",
    "social-simulation", "social-network-analysis", "replication", "replication-data", "reproducible-research-social-science",
}

AMBIGUOUS_TOPICS = {
    # Calibrated after the first full crawl: these also tag finance, VPN, security and app repos.
    "geopolitics", "historical-data", "wayback-machine", "country-codes", "civic-tech", "fact-checking", "factchecking", "archival", "family-history", "digital-library",
    "history", "historical", "archive", "archiving", "ocr", "maps", "map", "timeline", "timelines", "gis",
    "network-analysis", "nlp", "text-analysis", "text-mining", "topic-modeling", "topic-models", "sentiment-analysis",
    "ner", "named-entity-recognition", "linked-data", "linked-open-data", "knowledge-graph", "wikidata", "rdf",
    "sparql", "xml", "xslt", "metadata", "library", "libraries", "open-data", "opendata", "data-journalism",
    "government", "governance", "policy", "vote", "voting", "polls", "polling", "survey", "surveys", "party",
    "campaign", "state", "states", "war", "conflict", "news", "twitter", "social-media", "media", "economics",
    "econometrics", "statistics", "causal-inference", "r-package", "stata", "data-science", "machine-learning",
    "deep-learning", "llm", "language-model", "simulation", "agent-based-modeling", "abm", "game-theory",
    "visualization", "dataset", "datasets", "data", "time-series", "panel-data", "bayesian", "multilevel-models",
    "annotation", "transcription", "handwriting-recognition", "image-viewer", "geocoding", "calendar",
}

MEGA_NON_DOMAIN_ORGS = {
    "bytedance", "google", "google-research", "microsoft", "facebook", "meta", "openai", "anthropic",
    "ollama", "langchain-ai", "vllm-project", "paddlepaddle", "sindresorhus", "vinta", "karpathy",
    "nvidia", "adobe", "apache", "aws", "amazon", "aws-samples", "apple", "ibm", "intel",
    "huggingface", "pytorch", "tensorflow", "keras-team", "significant-gravitas", "run-llama",
    "ocornut", "geerlingguy", "practical-tutorials", "josephmisiti", "fffaraz", "vsouza", "kde", "gnome",
    "electron", "mozilla", "unity-technologies", "godotengine", "epicgames", "valvesoftware", "dotnet",
    "azure", "azure-samples", "googlecloudplatform", "kubernetes", "hashicorp", "vercel", "jetbrains", "github",
    "spotify", "netflix", "twitter", "alibaba", "tencent", "baidu", "ultralytics", "open-mmlab",
    "lllyasviel", "comfyanonymous", "automatic1111", "etcd-io", "hashicorp", "redux", "reduxjs",
    "remix-run", "ethereum", "openzeppelin", "aragon", "snapshot-labs", "compound-finance", "paradoxinteractive",
    "freeciv", "yairm210", "bc-security", "empireproject", "powershellempire",
}

HARD_BLOCKED_REPOS = {
    "goldfire/democracy.js", "superwesleyhys-ux/factcircuit", "horace-maxwell/factpack", "noel-research-group/robochem_flex",
    "emirertorer/ink-away.koplugin", "m4bwav/dotnetrandomnamegenerator", "xptree/netsmf", "vladimir-human/humanizer-ru",
    "simonlin1212/factreach", "faruheaisha/writing-loop", "vikast908/writingagent", "bpodhalicz/hotkeys-supply-skills",
    "tznthou/claude-prism", "rezkymaulanaidh/rezky-agent-skill", "mattbusel/llm-hallucination-detection-script",
    "yoldaolmak/pennovia", "pro777/alcove-dux", "pkharsimran/website-downloader", "vitalik3-code/website-downloader",
    "wenyan-lang/book", "wenyan-lang/wenyan", "antfu/wenyan-lang-vscode", "kska32/ebooks", "jningwei/chinese_history",
    "cirosantilli/x86-bare-metal-examples", "cirosantilli/china-dictatorship", "cirosantilli/china-dictatroship-7",
    "cirosantilli/cirosantilli", "gege-circle/.github", "pxvr-official/1", "don-jimmy/kongshoudao-fangdai",
    "mikered580/proxy-node", "jettbrains/-l-", "roc-camera/blackjack-game21-web-blazor",
    "gaohan984526940/code-archaeology-agent", "10291124jcjc-dotcom/ancient-rap-battle", "lifearchiveproject/historyhub",
    "katewxp/soul-history-quiz", "silindan/silindan.github.io", "sanxiaoxing/timeline", "rainweb521/java_book_management", "jconorgrogan/jamesgpt", "opntec/parliament-scraper-artwork", "momozi1996/awesome-ai-persona-skills",
    "guaner-334/civ-atlas", "fighting41love/funnlp", "inaringt-ofiicial/dsh-bili-humanism",
    "abm9111/chamber", "mbrcic/ai-safety-formalization-atlas", "patrickschiller/sourcebraid",
    "trasta298/keifu", "zandy700/ultimater", "mbk-dev/okama", "qcadoo/mes", "chengqing198-lang/paper-ai-detector",
    "aperivue/medsci-skills", "npm:spdx-correct", "npm:spdx-expression-parse", "npm:geocodio-library-node",
    "npm:@zukhruf/election", "nuget:musoq.datasources.archives", "hf:trentmkelly/polymarket_historical_data",
    "hunkim/deep_architecture_genealogy", "syedrazackimran/countrycodepicker",
    "etcd-io/etcd", "etcd-io/raft", "hashicorp/raft", "hashicorp/consul", "hashicorp/vault",
    "remix-run/history", "reactjs/react-router", "reduxjs/redux", "pmndrs/zustand", "statelyai/xstate",
    "bc-security/empire", "empireproject/empire", "powershellempire/powershellempire",
    "freeciv/freeciv", "yairm210/unciv", "openzeppelin/openzeppelin-contracts", "snapshot-labs/snapshot",
    "aragon/aragon", "zsh-users/zsh-history-substring-search", "atuinsh/atuin", "cantino/mcfly",
    "dvorka/hstr", "junegunn/fzf", "open-policy-agent/opa", "kyverno/kyverno", "openai/baselines",
    "dlr-rm/stable-baselines3", "thu-ml/tianshou", "partykit/partykit", "voting-app/voting-app",
    "dockersamples/example-voting-app", "mozilla/lockbox", "libarchive/libarchive", "mholt/archiver",
    "ip7z/7zip", "the-paradox/paradox", "hoi4modding/hoi4", "microsoft/terminal",
    "constitution-dev/constitution", "chaos-mesh/chaos-mesh",
    # December 2026 audit of every entry above 250 stars
    "duo-labs/parliament", "traildb/traildb", "vmrp/vmrp", "apache/ofbiz-framework", "tor2web/tor2web",
    "123jjck/cdn-ip-ranges", "mailgun/holster", "gopkg.in/mailgun/holster.v3", "swapniljariwala/nsepy", "tradecraft-nse",
    "homebridge-weather-station-extended", "phyloseq", "roboflow/dji-aerial-georeferencing", "hellohaptik/chatbot_ner",
    "chatbot-ner", "duyunzhoudyz/dyz-med-paper-skills", "agamrossen/volanti", "michaelzhang-ai/text2video",
    "ambitioneng/django-pghistory", "ukplab/easynmt", "boyang-hu/website-rebuild-skill", "questdb/questdb", "mholt/archives",
    "github.com/mholt/archiver", "gopkg.in/mholt/archiver.v3", "@corsair-dev/geocodio", "bogus.text", "react-cookie-banner",
    "cookie-consent-js", "tvdatafeed", "pykalshi", "forkdb", "colorsafe", "spdx", "peacenotwar", "dse-stock-mcp",
    "threeheartsdigital/email-marketing-regulations", "datamade/usaddress", "datamade/probablepeople", "npm:uswds",
    "nuget:web-design-standards", "casual-silva/newscrawl", "tidyhydat", "chain.bitmex.net", "m-media-group/covid-19-api",
    "stereobooster/programming-languages-genealogical-tree", "tractorjuice/arc-kit",
}

TRAP_KEYWORDS = [
    "spdx", "s&p 500", "investment portfolio", "prediction markets", "manufacturing execution", "zarf",
    # Distributed systems & security homonyms
    "leader election", "raft consensus", "raft protocol", "paxos", "consensus algorithm", "consensus protocol",
    "byzantine fault", "byzantine-fault", "byzantine generals", "bft consensus", "zookeeper", "etcd",
    "distributed lock", "gossip protocol", "quorum read", "powershell empire", "empire c2", "c2 framework",
    "red team", "penetration testing", "pentest", "exploit", "malware", "ransomware", "trojan", "botnet",
    # "history" in software
    "git history", "commit history", "browser history", "shell history", "bash history", "zsh history",
    "command history", "clipboard history", "chat history", "conversation history", "undo history",
    "version history", "edit history", "history api", "html5 history", "history.pushstate", "react-router",
    "price history", "stock history", "order history", "transaction history", "purchase history",
    "watch history", "search history", "location history", "historical stock", "historical prices",
    "historical candles", "historical klines", "ohlc", "ohlcv", "candlestick", "backtest", "backtesting",
    # "policy" in ML/security
    "policy gradient", "policy gradients", "policy network", "policy optimization", "proximal policy",
    "ppo agent", "actor-critic", "q-learning", "deep q-network", "reinforcement learning agent",
    "open policy agent", "iam policy", "iam policies", "network policy", "network policies",
    "security policy", "content security policy", "cors policy", "retention policy", "password policy",
    "privacy policy generator", "cookie policy", "cookie consent", "rbac policy", "abac",
    # "party", "campaign", "lobby" etc.
    "third-party", "third party", "party game", "party games", "party app", "watch party", "partykit",
    "birthday party", "party planner", "jackbox", "email campaign", "email campaigns", "marketing campaign",
    "marketing campaigns", "ad campaign", "ad campaigns", "drip campaign", "newsletter campaign",
    "game lobby", "lobby server", "matchmaking", "multiplayer lobby",
    # "archive" as file format
    "zip archive", "tar archive", "archive extractor", "archive manager", "archive format", "7z", "unrar",
    "unzip", "decompress", "compression library", "rar archive", "archive utility",
    # "state" & UI
    "state management", "state machine", "state machines", "redux", "zustand", "react state", "vue state",
    "timeline component", "react timeline", "vertical timeline", "timeline ui", "activity timeline",
    "twitter timeline", "tweet timeline", "gantt chart",
    # Votes & polls in apps
    "voting classifier", "majority voting", "ensemble voting", "soft voting", "hard voting", "upvote",
    "upvotes", "downvote", "reddit clone", "poll bot", "discord poll", "strawpoll", "telegram poll",
    "long polling", "polling interval", "short polling", "poll interval", "polling loop",
    "online voting system", "voting system project", "voting app", "e-voting system using blockchain",
    "blockchain voting", "blockchain based voting", "voting dapp", "dao voting", "on-chain voting",
    "governance token", "dao governance", "snapshot voting", "token voting",
    # Governance in enterprise IT
    "data governance", "cloud governance", "it governance", "api governance", "model governance",
    "governance risk compliance", "grc platform", "access governance",
    # Games & entertainment
    "game mod", "modding", "europa universalis", "hearts of iron", "crusader kings", "stellaris",
    "victoria 3", "victoria ii", "paradox interactive", "total war", "age of empires", "civilization vi",
    "civilization v", "freeciv", "unciv", "warcraft", "war thunder", "warzone", "world of tanks",
    "world of warships", "battlefield", "call of duty", "minecraft", "roblox", "rpg", "roguelike",
    "strategy game", "grand strategy", "board game", "card game", "video game", "game engine", "gamedev",
    "game development", "unity3d", "unreal engine", "godot", "game jam", "dungeons & dragons", "d&d",
    "tabletop", "chess engine", "diplomacy game", "webdiplomacy",
    # Generic web & commerce
    "wordpress theme", "shopify", "woocommerce", "discord bot", "telegram bot", "chrome extension",
    "browser extension", "vscode theme", "icon pack", "wallpaper", "ui kit", "landing page",
    "portfolio website", "personal website", "resume template", "spotify", "music player",
    "cryptocurrency", "erc20", "solidity", "ethereum", "defi", "web3", "bitcoin", "solana", "nft",
    "smart contract", "trading bot", "stock prediction", "forex", "quant trading", "algorithmic trading",
    "spring boot", "microservices", "kubernetes operator", "helm chart", "astrology", "horoscope", "tarot",
    "war file", "tomcat", "apache tomcat", "rome tools", "athena query", "amazon athena", "apollo graphql",
    "apollo client", "apollo server", "hermes engine", "victoriametrics", "victoria metrics", "spartan",
    "constitutional ai", "constitution file", "senate of the code", "election of the best",
    "chatbot", "prompt engineering", "coding agent", "agent framework", "rag pipeline", "llm agent",
    "seo", "growth hacking", "viral marketing",
]

STRONG_DOMAIN_TERMS_RE = re.compile(
    r"\b("
    # Humanities & history
    r"digital humanit\w*|computational humanit\w*|humanities (?:research|scholars?|data|computing|projects?)|"
    r"humanists?|digital histor\w*|historians?|historiograph\w*|histor(?:y|ical) (?:research|scholarship|"
    r"documents?|texts?|sources?|records?|newspapers?|maps?|data(?:sets?)?|census\w*|demograph\w*|"
    r"linguistics|corpora|corpus|archives?|atlas\w*|gis|geograph\w*|events?|figures?|persons?|places?|"
    r"photographs?|letters?|manuscripts?|books?|periodicals?|languages?|spelling|ocr|handwriting|"
    r"boundar\w*|statistics|economics|prices?|wages?|climate|weather|trade|population|elections?|"
    r"parliaments?|legislat\w*|treat(?:y|ies)|conflicts?|wars?|empires?|cartograph\w*)|"
    r"history of (?:science|medicine|art|ideas|economics|technology|the [a-z]+)|"
    r"medieval|middle ages|early modern|ancient (?:greek|latin|history|texts?|world|egypt\w*|rome|china|near east)|"
    r"classical (?:antiquity|studies|philology|latin|greek|chinese)|antiquity|egyptolog\w*|assyriolog\w*|"
    r"sinolog\w*|byzantin(?:e empire|e studies|ist\w*)|ottoman|qing dynasty|ming dynasty|tang dynasty|"
    r"han dynasty|dynast(?:y|ies|ic) (?:history|china)|imperial (?:china|russia|archives?)|colonial (?:history|archives?|records?)|"
    r"world war (?:i|ii|one|two|1|2)|first world war|second world war|cold war|holocaust|"
    r"philolog\w*|palaeograph\w*|paleograph\w*|epigraph\w*|papyr\w*|codicolog\w*|"
    r"medieval manuscripts?|manuscript (?:studies|collections?|images?|transcriptions?|catalogu\w*|culture|tradition)|"
    r"incunabula|inscriptions?|scholarly editions?|digital editions?|critical editions?|"
    r"text encoding initiative|tei[- ]?(?:xml|p5|c|encoded|corpus|documents?|files?|editions?)|"
    r"handwritten text recognition|htr|transkribus|escriptorium|ocr-d|page-?xml|alto xml|"
    r"stylometr\w*|text reuse|authorship attribution|"
    r"cultural heritage|heritage (?:collections?|institutions?|data|sites?)|glam|iiif|"
    r"archiv(?:al|ists?|es (?:and|&) (?:libraries|museums?|records)|al description|al records|al science)|"
    r"archivesspace|archivematica|digital preservation|web archiv\w*|warc|wayback machine|"
    r"museums?|galleries,? libraries|digital librar(?:y|ies)|special collections|finding aids?|"
    r"omeka|islandora|cidoc[- ]crm|dublin core|linked art|europeana|chronicling america|"
    r"newspaper archives?|digiti[sz]ed (?:newspapers?|books?|collections?|archives?|texts?|maps?)|"
    r"gazetteers?|toponym\w*|place[- ]names?|georeferenc\w*|old maps?|historical gis|spatial humanit\w*|"
    r"archaeolog\w*|excavations?|numismat\w*|"
    r"genealog\w*|gedcom|family trees?|family history|parish registers?|vital records|"
    r"censuses|census (?:data|records?|microdata|tracts?|bureau|returns?)|ipums|historical demograph\w*|"
    r"demographic (?:history|transition)|population registers?|"
    r"economic history|cliometric\w*|cliodynamic\w*|prosopograph\w*|"
    # Political science
    r"politic(?:s|al|ally|ians?)|polisci|political scien\w*|"
    r"elections?|electoral|electorates?|voters?|voting (?:behaviou?r|records?|data|advice|patterns|rights|districts?|systems?|methods|rules|power)|"
    r"ballots?|turnout|referend(?:um|a|ums)|candidates? (?:data|lists?|positions?)|"
    r"redistricting|gerrymander\w*|apportionment|districting|social choice|condorcet|"
    r"ranked[- ]choice|instant[- ]runoff|single transferable vote|proportional representation|"
    r"d'hondt|sainte-lagu\w*|risk-limiting audits?|"
    r"parliament\w*|legislat(?:ive|ion|ors?|ures?)|congress(?:ional|men|women|persons?)?|senat(?:e|ors?)|"
    r"house of (?:representatives|commons|lords)|bundestag|european parliament|riksdag|knesset|lok sabha|"
    r"roll[- ]call(?: votes?)?|ideal points?|nominate scores?|bills? (?:text|data|tracking)|"
    r"manifestos?|party (?:systems?|positions?|manifestos?|families|politics|members|competition)|political part(?:y|ies)|"
    r"politicians?|cabinets?|prime ministers?|presidents?|presidential|heads? of (?:state|government)|"
    r"judicial|judiciary|supreme court|constitutional court|court (?:decisions?|rulings?|opinions?|cases?)|case law|"
    r"public opinion|opinion polls?|polls? (?:data|aggregat\w*|of polls)|pollsters?|survey (?:data|research|methodolog\w*|weights?|weighting|experiments?|respondents?)|"
    r"conjoint (?:analysis|experiments?|designs?)|list experiments?|post-?stratification|"
    r"multilevel regression (?:and|with) post-?stratification|"
    r"anes|general social survey|european social survey|world values survey|afrobarometer|latinobarometer|"
    r"eurobarometer|asian barometer|cces|ces survey|"
    r"conflicts? (?:data|events?|research|studies)|armed conflicts?|civil wars?|political violence|"
    r"insurgen\w*|terroris\w*|counterterror\w*|peace (?:research|agreements?|processes|keeping)|peacekeeping|"
    r"genocide|atrocit\w*|militar(?:y|ized) (?:disputes?|expenditure|interventions?|coups?)|coups? d'?(?:é|e)tat|coups|"
    r"international relations|geopolit\w*|diploma(?:cy|tic|ts?)|treat(?:y|ies)|sanctions|"
    r"united nations|un general assembly|un votes?|human rights|refugees?|migration polic\w*|"
    r"acled|ucdp|gdelt|icews|correlates of war|(?:political|conflict|protest) event data|protests?|social movements?|"
    r"democra(?:cy|cies|tic|ti[sz]ation)|autocra\w*|authoritarian\w*|dictatorships?|political regimes?|"
    r"regime (?:types?|change|transitions?|data|classification)|"
    r"v-dem|varieties of democracy|polity (?:iv|5|scores?)|freedom house|"
    r"constitution(?:s|al (?:law|courts?|design|history|texts?))|comparative constitutions|"
    r"corruption|anti-corruption|quality of government|governance (?:indicators?|data|index|research)|"
    r"good governance|public governance|"
    r"public polic\w*|policy (?:agendas?|analysis|diffusion|making|makers?|documents?|research|evaluation|instruments?)|"
    r"comparative agendas|legal (?:texts?|informatics|documents?|nlp|corpus|corpora)|statutes?|"
    r"law ?making|lawmakers?|akoma ntoso|"
    r"open government|government (?:data|transparency|documents?|spending|records?|agencies|websites?)|"
    r"e-?government|govtech|civic (?:tech\w*|engagement|participation|hackers?|data)|e-participation|"
    r"participatory (?:democracy|budgeting|processes)|deliberat(?:ive|ion)|citizens? (?:assembl\w*|participation|engagement)|"
    r"petitions?|campaign finance|campaign contributions?|lobby(?:ing|ists?)|freedom of information|foia|"
    r"public (?:finance|budgets?|procurement|administration|sector|spending|records)|open contracting|"
    r"political (?:econom\w*|methodolog\w*|behaviou?r|communication|science|scientists?)|"
    r"comparative politics|"
    r"social scien(?:ce|ces|tists?)|computational social|sociolog\w*|"
    r"propaganda|disinformation|misinformation|fact[- ]?check\w*|fake news|media bias|"
    r"text[- ]as[- ]data|quanteda|wordfish|wordscores|"
    r"municipalit\w*|local government|city council|mayors?|ministr(?:y|ies)|"
    r"public sector|state legislat\w*|federalism|nation[- ]states?"
    r")\b",
    re.IGNORECASE,
)

TRAP_RE = re.compile(
    r"(?<![a-z0-9])(?:" + "|".join(re.escape(k) for k in TRAP_KEYWORDS) + r")(?![a-z0-9])",
    re.IGNORECASE,
)

# Strong traps: rejected unless the record shows very strong history/politics evidence
STRONG_TRAPS = {
    "leader election", "raft consensus", "paxos", "consensus algorithm", "byzantine fault", "byzantine generals",
    "powershell empire", "empire c2", "c2 framework", "malware", "ransomware", "git history", "commit history",
    "browser history", "shell history", "bash history", "zsh history", "command history", "clipboard history",
    "chat history", "history api", "react-router", "policy gradient", "proximal policy", "actor-critic",
    "q-learning", "open policy agent", "iam policy", "network policy", "content security policy",
    "third-party", "party game", "watch party", "email campaign", "marketing campaign", "ad campaign",
    "zip archive", "tar archive", "archive extractor", "state management", "redux", "voting classifier",
    "majority voting", "ensemble voting", "long polling", "dao voting", "on-chain voting", "governance token",
    "dao governance", "data governance", "cloud governance", "europa universalis", "hearts of iron",
    "crusader kings", "paradox interactive", "total war", "age of empires", "freeciv", "unciv", "minecraft",
    "roblox", "game mod", "modding", "cryptocurrency", "blockchain voting", "smart contract", "trading bot",
    "stock prediction", "historical stock", "historical prices", "backtesting", "ohlc", "ohlcv",
    "victoriametrics", "apollo graphql", "constitutional ai", "game lobby", "lobby server",
}

# Distributed-systems vocabulary that turns "election", "vote" and "byzantine" into computing terms
DISTSYS_RE = re.compile(
    r"\b(leader election|leader-citizen|elects? a leader|unicast discovery|raft|paxos|consensus (?:algorithm|protocol|module)|byzantine (?:fault|generals|agreement)|"
    r"bft|zookeeper|etcd|distributed (?:lock|consensus|systems?|database|key-value)|gossip protocol|quorum|"
    r"replicated log|state machine replication)\b",
    re.IGNORECASE,
)

# Reinforcement-learning vocabulary that turns "policy" into an ML term
RL_RE = re.compile(
    r"\b(reinforcement learning|policy gradients?|policy networks?|proximal policy|ppo|actor[- ]critic|"
    r"q-learning|dqn|markov decision process|multi-armed bandits?|gymnasium|openai gym|stable-baselines)\b",
    re.IGNORECASE,
)

# Video games and mods (history-themed grand-strategy games are entertainment, not research software)
GAME_RE = re.compile(
    r"\b(video ?games?|games?(?! theor)|gameplay|mods?|modding|modpack|steam workshop|paradox interactive|"
    r"europa universalis|hearts of iron|crusader kings|victoria (?:2|ii|3)|stellaris|total war|"
    r"civilization (?:iv|v|vi|vii)|freeciv|unciv|age of empires|minecraft|roblox|rpg|roguelike|"
    r"game engine|unity3d|unreal engine|godot|multiplayer|matchmaking|discord bot)\b",
    re.IGNORECASE,
)

# Generic computer-vision / chatbot repos that mention a historical or political dataset in passing
GENERIC_ML_RE = re.compile(
    r"\b(mnist|cifar|imagenet|coco dataset|yolo\w*|object detection|face (?:recognition|detection)|"
    r"stable diffusion|image classification|chatbot|style transfer|"
    r"house price|titanic|iris dataset|stock price|cats? (?:vs|and) dogs?)\b",
    re.IGNORECASE,
)

# Homonyms found in the December 2026 audit. Each family shares one keyword with the taxonomy and
# nothing else: MRP (manufacturing or a phone emulator, not poststratification), microbiome "census",
# AWS IAM "parliament", stock "historical data", cookie "consent", archive file formats ...
NOISE_RE = re.compile(
    r"\b(erp|material requirements planning|manufacturing resource planning|mrp emulator|microbiome|metagenom\w*|"
    r"single[- ]cell|aws iam|iam (?:linting|polic\w+)|cloudformation|terraform|homebridge|homekit|home assistant|"
    r"nse india|national stock exchange|bse india|stock market|stock exchange data|equity/index|tradingview|tvdatafeed|bitmex|binance|"
    r"kalshi|polymarket|crypto(?:currency)?|cookie (?:banner|consent)|cookies? consent|spdx|time[- ]series database|"
    r"ip address ranges|cdn ip|tor hidden services?|drone detection|acoustic drone|talking-head|"
    r"cab[- ]archives?|tarballs?|compress (?:and|&) decompress|"
    r"github profile|profile readme|dotfiles|omarchy|(?:vs ?code|ide|terminal) theme|weather (?:station|plugin)|"
    r"face swap|photo album|e-?commerce|recipe app|fitness|workout|dating app|"
    r"(?:git|code|software|repo(?:sitory)?|codebase|commit) archa?eology|archa?eology of (?:code|git|a codebase)|"
    r"paid scraping|scraping service|for-hire scraper|"
    r"ziweidoushu|astrology|horoscope|divination|tarot|natal chart|birth chart|zodiac|fortune[- ]?telling|bazi|feng ?shui|"
    r"heart[- ]?(?:disease|health|attack|failure)[- ]?(?:prediction|classification|detection|risk)?|hearthealthprediction|"
    r"diabetes[- ]?(?:prediction|classification|detection)|"
    r"(?:breast|lung|skin|brain)[- ]?(?:cancer|tumor)[- ]?(?:prediction|classification|detection)|"
    r"disease[- ]?prediction|clinical[- ]?(?:prediction|decision support)|"
    r"patient[- ]?(?:readmission|mortality|survival)[- ]?prediction|"
    r"stroke[- ]?prediction|pneumonia[- ]?detection|"
    r"alzheimer'?s?[- ]?(?:prediction|detection|classification)|parkinson'?s?[- ]?(?:prediction|detection))\b|"
    r"代爬(?:取|虫)?|爬虫练习|js逆向|逆向案例|需要(?:数据)?可联系|有偿(?:代)?爬|接单爬虫|定制爬虫|"
    r"紫微斗数|紫微排盘|八字排盘|生辰八字|四柱八字|算命|塔罗牌?|占星(?:术|盘|学)?|星盘|奇门遁甲|梅花易数|六爻|排盘算法|命理(?:分析|系统|预测)?|风水(?:罗盘|测算)?|运势(?:预测|分析)?",
    re.IGNORECASE,
)

# "Fact-checking" of AI output is software testing, not misinformation research
# Fake "installer" repositories that spread malware under borrowed topics ("Render In 2026 full version",
# "Wayback Machine Repack Version ... Activated Installer").
MALWARE_LURE_RE = re.compile(
    r"\brepack\b|activated installer|download the full version|full version .{0,40}\bwindows 1[01]\b|direct installer"
    r"|pre-?activated|\bkeygen\b|(?:license|activation|serial) key (?:generator|free)|pre-configured environment for seamless"
    r"|[-_]latest[-_]version[-_]20\d\d\b",
    re.I,
)


# Copies of one polemic page that carry hundreds of unrelated search words to surface in every query
KEYWORD_STUFFING_RE = re.compile(r"cirosantilli|反中共政治宣传库|小粉红小朋友|王沪宁愚弄", re.I)


def is_malware_lure(name: str, text: str, topics: list[str]) -> bool:
    if MALWARE_LURE_RE.search(f"{name} {text}"):
        return True
    guides = {t[6:] for t in topics if t.startswith("guide-")}
    return any(t.startswith("install-") and t[8:] in guides for t in topics)


AI_OUTPUT_CHECK_RE = re.compile(
    r"\b(hallucinat\w*|ai[- ](?:agents?|answers?|drafts?|outputs?|assistants?|responses?|written|generated text|council|second opinion)|"
    r"llm[- ](?:agents?|outputs?|answers?|responses?|council|judge)|tool-using agents?|coding agents?|claude code|codex|cursor|agent skills?|"
    r"rag|mcp server|groundedness|deep[- ]research|web[- ]research(?:er)?|multi-?agent)\b",
    re.IGNORECASE,
)
MISINFO_CONTEXT_RE = re.compile(
    r"\b(news|misinformation|disinformation|propaganda|politic\w*|politicians?|journalis\w*|newsrooms?|elections?|rumou?rs?|"
    r"claimreview|claim (?:detection|extraction)|climate|social media|tweets?|twitter|telegram|whatsapp|youtube|instagram|tiktok|"
    r"broadcasts?|speeches|debates?|videos?|public health|covid\w*|media literacy)\b",
    re.IGNORECASE,
)
# Words that settle the matter: ancient DNA is archaeology, a historical atlas is a historical atlas
DEEP_PAST_RE = re.compile(
    r"\b(ancient|archaeolog\w*|palaeo\w*|paleo\w*|medieval|historical atlas|historians?|liquid democracy|democracies)\b", re.IGNORECASE
)
FACTCHECK_TERM_RE = re.compile(r"^fact[- ]?check\w*$", re.IGNORECASE)

# History, politics and law words in scripts and languages the English term list cannot see.
# CJK has no word boundaries, so those alternatives are matched as substrings.
MULTILINGUAL_TERMS_RE = re.compile(
    r"历史|歷史|史料|史学|史記|史记|古籍|古文|文言|典籍|朝代|考古|文物|家谱|族谱|宗谱|档案|檔案|博物馆|博物館|文化遗产|文化遺產|"
    r"选举|選舉|投票率|议会|議會|人大代表|政治学|政治學|政治|国际关系|國際關係|外交|条约|法律法规|法律|法规|裁判文书|政府公报|政府数据|公共政策|人口普查|"
    r"歴史|古文書|くずし字|選挙|国会|議員|議会|政党|家系図|条例|法令|"
    r"역사|선거|국회|정치|법령|판례|족보|문화재|"
    r"\b(?:geschichte|historische[nrs]?|geschichtswissenschaft\w*|handschriften|urkunden|archivgut|ahnenforschung|stammbaum|"
    r"wahl(?:en|ergebnis\w*|kreis\w*|programm\w*)|bundestag\w*|landtag\w*|bundesrat|politik|politisch\w*|gesetze|"
    r"histoire|historique[s]?|archives départementales|généalogie|patrimoine|élections?|législatives|présidentielles?|"
    r"assemblée nationale|sénat|députés|politique[s]?|"
    r"historia|históric[oa]s?|patrimonio|genealogía|elecciones|electorales?|congreso|senado|diputados|política|leyes|"
    r"história|genealogia|eleiç(?:ão|ões)|eleitoral|deputados|câmara municipal|legislação|"
    r"storia|storic[oaie]|elezioni|parlamento|archivio|"
    r"geschiedenis|verkiezingen|tweede kamer|val(?:resultat|manifest)|riksdagen|folketinget|wybory|sejm|"
    r"история|исторические?|выборы|парламент|архив|генеалогия|вибори|верховна рада)\b",
    re.IGNORECASE,
)

# Phrases in which "history", "politics", "archive" or "law" is not the subject: browsing history, exam politics,
# medical files, legal disclaimers. They are taken out of the text before domain words are counted.
EVERYDAY_PHRASES_RE = re.compile(
    r"历史(?:的)?(?:聊天|搜索|浏览|访问|播放|观看|消息|记录|紀錄|数据|版本|行情|价格|低价|会话|天气|气象|订单|动态|命令|输入|剪贴板|文件|任务|"
    r"项目|对话|提交|说说|截图|报警|告警|股价|走势|净值|成交|k线|开奖|最高|最低|最佳|新高|曲线|查询|列表|缓存|状态|日志|收益|回测|遗留|上的今天)|"
    r"(?:浏览|搜索|聊天|播放|观看|访问|剪贴板|剪切板|输入|命令|会话|对话|操作|修改|更新|下载|版本|开奖|天气|股票|价格|通话|查询|学习|消费|提交|编辑|"
    r"阅读|订单|空间|动态|笔记|变更|记录|全部|播放器|消息)(?:的)?历史(?!学|人|事|地|文|研|上)|"
    r"(?:考研|高考|中考|高中|初中|公考|肖秀荣|思想)[^，。；,;]{0,8}政治|政治[^，。；,;]{0,6}(?:考研|题库|刷题|背诵|选择题)|政治(?:任务|正确|面貌)|"
    r"(?:客户|患者|病人|员工|学生|个人|健康|会员|宠物|车辆|设备|用户|人物全?|电子病历)档案|"
    r"(?:遵守|违反|触犯|符合)[^，。；,;]{0,10}(?:法律法规|法律|法规)|法律(?:责任|声明|风险|免责|后果)|"
    r"(?:leader|master|主节点|领导者?|集群|主备|raft)\s*选举|"
    r"\bhistori(?:a|as|al) (?:cl[ií]nicas?|m[eé]dicas?|de usu[aá]rios?|de compras|de navegaci[oó]n|do usu[aá]rio)\b|"
    r"\bhist[oó]ri(?:a|as) (?:cl[ií]nicas?|de usu[aá]rios?|do usu[aá]rio)\b|"
    r"\bpol[ií]ticas? de (?:privacidade?|seguridad|seguran[cç]a|cookies|uso|devoluci[oó]n)\b|\bpolitique de confidentialit[eé]\b|"
    r"\bhistorique (?:des? |du |d['’])(?:achats?|commandes?|navigation|recherches?|conversations?|messages?|chat|prix|modifications?|transactions?)\b|"
    r"история (?:чат\w*|покупок|заказов|браузер\w*|сообщени\w*|операций|просмотр\w*|поиска)",
    re.IGNORECASE,
)

# Code hosted on a humanities or social-science institution's own forge is in scope by provenance
TRUSTED_DOMAIN_HOSTS = {
    "gitlab.huma-num.fr", "git.huma-num.fr", "gitlab.com/calincs", "gitlab.com/ocr-d",
    "gitlab.com/dariah-de", "gitlab.gwdg.de/dariah-de", "gitlab.com/teic", "gitlab.com/programminghistorian",
    "framagit.org/lab-ihrim", "gitlab.inria.fr/almanach", "gitlab.com/scripta", "gitlab.lrz.de/dhvlab",
    "git.uni-paderborn.de/zenmem", "gitlab.ub.uni-bielefeld.de", "gitlab.dainst.org", "gitlab.oeaw.ac.at",
    "gitlab.com/litteraturbanken", "gitlab.com/scholarly-editions",
}


def _url_host(url: str) -> str:
    m = re.match(r"https?://([^/]+)(/[^/]+)?", (url or "").strip().lower())
    if not m:
        return ""
    host = m.group(1)
    if host in ("bitbucket.org", "gitlab.com", "gitlab.gwdg.de", "framagit.org", "gitlab.inria.fr", "gitlab.lrz.de", "git.uni-paderborn.de") and m.group(2):
        return f"{host}{m.group(2)}"
    return host


def _norm_text(repo: dict[str, Any]) -> str:
    parts = [
        repo.get("full_name") or "",
        repo.get("description") or "",
        " ".join(repo.get("topics") or []),
        repo.get("readme_snippet") or "",
    ]
    return " ".join(parts).lower()


# Registries whose every entry is humanities / social-science material by construction
DOMAIN_VERTICALS = {"sshoc", "proghist", "academic", "stata"}


def score_relevance(
    repo: dict[str, Any],
    signals: set[str],
    seed_entry: dict[str, Any] | None = None,
    domain_orgs: set[str] | None = None,
) -> tuple[bool, int, str]:
    """
    Decide whether a repo/tool/dataset from any platform is genuinely history, digital-humanities
    or political-science material. Returns (accepted, score, reason).
    """
    full_name = (repo.get("full_name") or "").strip()
    lower_name = full_name.lower()
    unprefixed_name = lower_name.split(":", 1)[1] if ":" in lower_name else lower_name
    owner = unprefixed_name.split("/")[0] if "/" in unprefixed_name else ""
    platform = normalize_platform(repo.get("platform") or "github")
    norm_signals = {ns for s in signals if (ns := normalize_source(s))}

    if lower_name in HARD_BLOCKED_REPOS or unprefixed_name in HARD_BLOCKED_REPOS:
        return False, -100, "hard_blocked"

    if seed_entry is not None:
        return True, 120, "seed"

    if repo.get("is_fork"):
        return False, -50, "fork"

    desc = (repo.get("description") or "").strip()
    # arXiv channel stores its search query ("arxiv-cs-cl and (abs:historical ...)") as a topic: not evidence
    raw_topics = [t for t in (repo.get("topics") or []) if not str(t).lower().startswith("arxiv-")]
    arxiv_query_topics = {str(t).lower() for t in (repo.get("topics") or []) if str(t).lower().startswith("arxiv-")}
    topics = {t.lower() for t in raw_topics}
    if arxiv_query_topics:
        repo = {**repo, "topics": raw_topics}
    stars = int(repo.get("stars") or 0)
    downloads = int(repo.get("downloads") or 0)
    has_release = bool(repo.get("release_tag"))

    text = EVERYDAY_PHRASES_RE.sub(" ", _norm_text(repo))
    raw_head = f"{lower_name} {desc.lower()} {' '.join(sorted(topics))}"
    head_text = EVERYDAY_PHRASES_RE.sub(" ", raw_head)

    trap_hits = TRAP_RE.findall(text)
    term_hits = STRONG_DOMAIN_TERMS_RE.findall(text)
    unique_hits = {m.lower() for m in term_hits}
    head_hits = {m.lower() for m in STRONG_DOMAIN_TERMS_RE.findall(head_text)}
    strict_topic_hits = topics & STRICT_DOMAIN_TOPICS
    in_vertical = bool(norm_signals & DOMAIN_VERTICALS)
    # SSH Open Marketplace also lists general tools (speech recognition, diagram editors, databases):
    # for GitHub repos it raises the score but is not domain evidence by itself.
    if platform == "github" and in_vertical and not (norm_signals & (DOMAIN_VERTICALS - {"sshoc"})):
        in_vertical = False

    # A lone CJK or non-English domain word counts as evidence like an English one
    multilingual_hits = {m.lower() for m in MULTILINGUAL_TERMS_RE.findall(head_text)}
    unique_hits |= multilingual_hits
    head_hits |= multilingual_hits

    if platform == "github" and is_malware_lure(unprefixed_name.split("/")[-1], desc, sorted(topics)):
        return False, -90, "trap:malware_lure"
    if KEYWORD_STUFFING_RE.search(f"{lower_name} {desc}"):
        return False, -90, "trap:keyword_stuffing"

    # Families of software homonyms from the December 2026 audit
    # (judged without the owner: an account called "yoni-crypto" may well publish a historical atlas)
    ownerless_text = f"{unprefixed_name.split('/')[-1]} {desc.lower()} {' '.join(sorted(topics))}"
    if (
        NOISE_RE.search(ownerless_text)
        and len(head_hits) < 3
        and len(strict_topic_hits) < 2
        and not in_vertical
        and not DEEP_PAST_RE.search(ownerless_text)
    ):
        if not (norm_signals & {"joss", "openalex", "dataverse"}) and owner not in (domain_orgs or set()):
            return False, -45, "trap:software_homonym"
    if (
        head_hits
        and all(FACTCHECK_TERM_RE.match(h) for h in head_hits)
        and AI_OUTPUT_CHECK_RE.search(head_text)
        and not MISINFO_CONTEXT_RE.search(head_text)
        and not strict_topic_hits
    ):
        return False, -45, "trap:ai_output_checking"

    # Replication archives of social-science journals: a survey about games or S&P 500 firms is still a survey
    if "dataverse" in norm_signals and (unique_hits or strict_topic_hits):
        in_vertical = True

    # Homonym traps unless counterbalanced by strong domain evidence
    if trap_hits and len(unique_hits) < 2 and not strict_topic_hits and not in_vertical:
        return False, -40, f"trap:{trap_hits[0].lower()}"
    if trap_hits and len(unique_hits) < 3 and len(strict_topic_hits) <= 1 and not in_vertical:
        strong_trap = {t.lower() for t in trap_hits} & STRONG_TRAPS
        if strong_trap:
            return False, -45, f"trap:{sorted(strong_trap)[0]}"

    # "election", "vote", "byzantine" in distributed systems
    if DISTSYS_RE.search(head_text) and len(head_hits - {"elections", "election", "electoral", "voters", "voter"}) < 2 and not in_vertical:
        if not (strict_topic_hits - {"election", "elections", "voting"}):
            return False, -40, "trap:distributed_systems"

    # "policy" in reinforcement learning
    if RL_RE.search(head_text) and len(unique_hits) < 3 and not (strict_topic_hits - {"policy", "public-policy"}) and not in_vertical:
        return False, -40, "trap:reinforcement_learning"

    # History-themed or politics-themed video games and mods
    if GAME_RE.search(head_text) and len(unique_hits) < 3 and len(strict_topic_hits) < 2 and not in_vertical:
        if not re.search(r"\b(serious games?|educational games?|game theor\w*|simulation of (?:elections?|voting)|wargaming research)\b", head_text):
            return False, -35, "trap:game"

    # Generic CV/ML repos that only mention a historical or political dataset
    if GENERIC_ML_RE.search(head_text) and not strict_topic_hits and len(unique_hits) < 2 and not in_vertical:
        return False, -35, "trap:generic_ml"

    score = 0
    pure_orgs = ({o.lower() for o in domain_orgs} - MEGA_NON_DOMAIN_ORGS) if domain_orgs else set()
    is_trusted_org = bool(owner and owner in pure_orgs)
    if is_trusted_org:
        score += 35
    if "org" in norm_signals and owner not in MEGA_NON_DOMAIN_ORGS:
        score += 15
    if "joss" in norm_signals:
        score += 15
    if "awesome" in norm_signals:
        score += 15
    if "readme" in norm_signals:
        score += 15
    if "arxiv" in norm_signals:
        score += 15

    # Multi-platform provenance weights (humanities/social-science registries vs general platforms)
    if norm_signals & {"sshoc", "proghist", "stata"}:
        score += 35
    if norm_signals & {"academic", "openalex", "dataverse"}:
        score += 25 if (unique_hits or strict_topic_hits) else 12
    if norm_signals & {"rsd", "cran", "runiverse"}:
        score += 15
    if norm_signals & {"gitlab", "zenodo", "datacite", "sourceforge", "pypi", "huggingface", "crates", "npm"}:
        score += 10

    ambig_topic_hits = topics & AMBIGUOUS_TOPICS
    score += min(60, len(strict_topic_hits) * 30)
    if ambig_topic_hits and not strict_topic_hits:
        score += 10

    score += min(45, len(unique_hits) * 15)
    if multilingual_hits:
        score += 10  # one CJK or non-English domain word is as specific as two English ones

    has_trusted_vertical = in_vertical
    preprint_topics = {t for t in (topics | arxiv_query_topics) if t in _ARXIV_TOPIC_TO_SUB}
    if preprint_topics and unique_hits and owner not in MEGA_NON_DOMAIN_ORGS:
        has_trusted_vertical = True
        score += 10
    if _url_host(str(repo.get("url") or "")) in TRUSTED_DOMAIN_HOSTS and not trap_hits:
        has_trusted_vertical = True
        score += 25
    # Institution accounts also hold admin scripts, slides and profiles: a clean org repo with no
    # domain words needs some outside traction.
    has_clean_org = is_trusted_org and bool(desc) and not trap_hits and (bool(unique_hits or strict_topic_hits) or stars >= 5)

    # Reject generic awesome lists lacking explicit domain evidence
    if (
        ("awesome" in norm_signals or "awesome" in lower_name)
        and not unique_hits
        and not strict_topic_hits
        and not has_clean_org
    ):
        return False, score, "awesome_off_domain"

    # Require explicit domain evidence unless from a domain registry or a clean domain org
    if not unique_hits and not strict_topic_hits and not has_trusted_vertical and not has_clean_org:
        if MULTILINGUAL_TERMS_RE.search(head_text) is None and MULTILINGUAL_TERMS_RE.search(raw_head):
            return False, score, "trap:everyday_phrase"  # the only domain word was "浏览历史", "考研政治", "historia clínica" ...
        reason = "non_github_no_domain_evidence" if platform != "github" else "no_domain_evidence"
        return False, score, reason

    # A lone generic word ("politics", "museum", "census") in a big general-purpose repo is not enough
    if (
        platform == "github"
        and stars >= 2000
        and not strict_topic_hits
        and len(unique_hits) < 2
        and not (norm_signals & ({"org", "joss", "seed", "arxiv"} | DOMAIN_VERTICALS))
    ):
        return False, score, "weak_domain_evidence"

    # Topic-only homework dumps with nothing else to go on
    if (
        platform == "github"
        and stars == 0
        and not desc
        and not has_release
        and not (norm_signals & ({"org", "joss", "awesome", "seed", "arxiv"} | DOMAIN_VERTICALS))
    ):
        return False, 0, "empty_zero_star"

    if platform != "github" and stars == 0 and downloads == 0 and not desc and not has_trusted_vertical:
        return False, 0, "empty_record"

    if score >= 25:
        return True, score, "accepted"

    return False, score, "insufficient_evidence"


# Reasons that only say "the text at hand is too thin". The catalog keeps no README, so an entry that was
# accepted on README evidence must not be purged for these when it is re-audited from its stored row.
EVIDENCE_REASONS = {
    "no_domain_evidence", "non_github_no_domain_evidence", "insufficient_evidence", "weak_domain_evidence",
    "awesome_off_domain", "empty_record", "empty_zero_star",
}


# Back-compat aliases (merge/crawler code ported from OpenChemIndex / OpenBioIndex)
score_domain_relevance = score_relevance


# ---------------------------------------------------------------------------
# Multi-Domain & Subfield Classification Rules
# ---------------------------------------------------------------------------

SUBCATEGORY_RULES: dict[str, list[str]] = {
    # 1. Digital Texts & Scholarly Editions
    "scholarly-editions": ["tei", "tei-xml", "tei xml", "tei p5", "text encoding initiative", "text-encoding-initiative", "scholarly edition", "scholarly editions", "scholarly-edition", "scholarly-editions", "digital edition", "digital editions", "digital-edition", "digital-editions", "digital scholarly edition", "critical edition", "critical apparatus", "collation", "collatex", "juxta", "edition visualization technology", "evt", "teipublisher", "tei publisher", "tapas", "oxygen tei", "roma odd", "odd customization", "xslt", "xquery", "exist-db", "existdb", "basex", "standoff markup", "textgrid", "ediarum", "leiden+", "epidoc", "mei", "music encoding initiative", "dts", "distributed text services", "cts urn", "canonical text services", "capitains", "edition numérique", "digitale edition", "edizione digitale", "edición digital", "sources chrétiennes", "校勘", "数字出版", "tei publisher app", "xml-tei", "tei lex-0", "ota texts"],
    "ocr-htr": ["ocr", "optical character recognition", "historical ocr", "historical-ocr", "htr", "handwritten text recognition", "handwritten-text-recognition", "handwriting recognition", "transkribus", "escriptorium", "kraken ocr", "kraken-ocr", "ocr-d", "ocrd", "ocropy", "ocropus", "calamari", "tesseract", "pero ocr", "pylaia", "layout analysis", "page segmentation", "baseline detection", "page-xml", "page xml", "alto", "alto xml", "hocr", "ground truth transcription", "post-ocr correction", "ocr post-correction", "ocr correction", "blackletter", "fraktur", "printed books ocr", "manuscript transcription", "transcription platform", "crowdsourced transcription", "fromthepage", "scribe", "loghi", "trocr historical", "古籍 ocr", "古籍识别", "古籍数字化", "手写识别", "kuzushiji", "くずし字", "ndlocr", "handschrifterkennung", "ocr for historical", "manuscript ocr", "htr-united", "trocr", "document layout", "kraken model"],
    "historical-nlp": ["historical nlp", "historical-nlp", "historical language", "historical languages", "historical linguistics", "historical-linguistics", "spelling normalization", "spelling normalisation", "historical spelling", "early modern english", "middle english", "old english", "middle high german", "old french", "classical chinese", "literary chinese", "ancient greek", "ancient-greek", "latin nlp", "latin lemmatizer", "lemmatization latin", "cltk", "classical language toolkit", "named entity recognition historical", "historical ner", "entity linking historical", "toponym resolution", "historical word embeddings", "diachronic", "semantic change", "lexical semantic change", "macberth", "histbert", "latinbert", "greberta", "philberta", "stanza latin", "spacy latin", "ottoman turkish", "sanskrit nlp", "coptic", "akkadian", "cuneiform", "hieroglyphs", "hieroglyphic", "古文", "文言文", "古汉语", "古代汉语", "甲骨文", "classical-chinese", "ancient chinese", "old norse", "old church slavonic", "classical arabic", "syriac", "ge'ez", "old japanese", "classical japanese", "egyptian hieroglyphs", "sumerian", "hittite", "tibetan", "pali", "sanskrit", "latin language", "latin dictionary", "latin corpus", "latin-nlp", "latin texts", "historical german", "historical dutch", "guwen"],
    "text-reuse-stylometry": ["text reuse", "text-reuse", "stylometry", "stylometric", "stylo", "authorship attribution", "authorship-attribution", "authorship verification", "author profiling", "plagiarism detection historical", "intertextuality", "quotation detection", "passim", "tracer", "blast text reuse", "textpair", "text alignment", "sequence alignment texts", "burrows delta", "delta measure", "computational literary studies", "distant reading", "literary text analysis", "rolling stylometry"],
    "historical-corpora": ["historical corpus", "historical corpora", "corpus", "corpora", "annotated corpus", "treebank", "treebanks", "perseus", "perseus digital library", "open greek and latin", "eebo", "eebo-tcp", "ecco", "old bailey", "hansard corpus", "corpus linguistics", "concordance", "concordancer", "kwic", "keyword in context", "antconc", "voyant", "voyant tools", "corpus query", "cqp", "cwb", "sketch engine", "korp", "text corpus", "corpus building", "corpus annotation", "linguistic annotation", "dts corpus", "gutenberg corpus", "chinese text project", "ctext", "kanseki", "shiji", "二十四史", "四库全书", "史记", "资治通鉴", "古籍", "史料", "诗经", "全唐诗", "chinese-poetry", "dynastic histories", "twenty-four histories", "sikuquanshu", "quran corpus", "bible corpus", "patrologia", "buddhist canon", "tripitaka", "cbeta", "历史文献", "historische texte", "corpus historique"],
    "manuscripts-epigraphy": ["manuscript", "manuscripts", "medieval manuscripts", "palaeography", "paleography", "codicology", "epigraphy", "inscriptions", "inscription", "papyrology", "papyri", "papyrus", "diplomatics", "charters", "incunabula", "early printed books", "watermarks", "scribal hands", "script identification", "handwriting style", "manuscript catalogue", "e-codices", "fragmentarium", "papyri.info", "trismegistos", "edh", "epigraphic database", "pleiades inscriptions", "cuneiform tablets", "seal impressions", "oracle bone", "bamboo slips", "写本", "铭文", "碑刻", "竹简", "敦煌", "dunhuang", "甲骨", "金石", "古文書", "urkunden", "handschriften", "manuscrits", "manuscritos", "runes", "runic", "sigillography", "seals", "rune stones", "stone inscriptions", "scroll", "scrolls", "dead sea scrolls"],
    # 2. Archives, Libraries & Cultural Heritage
    "iiif-imaging": ["iiif", "international image interoperability framework", "iiif-presentation", "iiif image api", "iiif presentation api", "iiif manifest", "iiif manifests", "mirador", "universal viewer", "universalviewer", "openseadragon", "cantaloupe", "iipimage", "iip image", "deep zoom", "image annotation", "annotorious", "web annotation", "w3c web annotation", "storiiies", "exhibit", "tify", "clover iiif", "image server", "high-resolution images", "zoomable images", "digitised images", "digitized images"],
    "collections-platforms": ["omeka", "omeka-s", "omeka s", "omeka classic", "collectiveaccess", "collective access", "islandora", "fedora commons", "samvera", "hyrax", "hydra", "spotlight", "blacklight", "arclight", "dspace", "eprints", "invenio", "koha", "evergreen ils", "folio", "integrated library system", "ils", "digital collections", "digital-collections", "digital library", "digital-library", "digital libraries", "online exhibition", "online exhibitions", "virtual museum", "virtual exhibition", "collection management", "collections management", "museum collections", "museum-collections", "collectionspace", "ca collective", "wax", "collectionbuilder", "jekyll exhibit", "minimal computing", "static site humanities", "neatline", "scalar", "mukurtu", "archipelago", "access to memory", "atom", "数字博物馆", "数字图书馆", "virtual tour museum", "digital museum", "digital archive platform", "archive management system", "museum management", "archivo digital", "archives numériques", "digitales archiv"],
    "archival-metadata": ["archival description", "archival-description", "ead", "encoded archival description", "eac-cpf", "archivesspace", "archives space", "atom archives", "access to memory archives", "finding aid", "finding aids", "records management", "records in contexts", "ric-o", "cidoc-crm", "cidoc crm", "linked art", "linked-art", "dublin core", "dublin-core", "mods", "mets", "marc", "marc21", "marcxml", "bibframe", "rda", "lido", "premis metadata", "schema.org cultural", "linked data", "linked-data", "linked open data", "linked-open-data", "lod", "rdf", "sparql", "skos", "thesaurus", "controlled vocabulary", "authority files", "authority records", "viaf", "gnd", "getty vocabularies", "aat", "tgn", "ulan", "metadata crosswalk", "metadata harvesting", "oai-pmh", "oai pmh", "metadata", "cataloguing", "cataloging", "catalogue records", "档案", "档案管理", "archivalware", "archivkunde", "ark identifiers", "persistent identifiers", "records in context", "ead3", "eac", "nomisma ontology", "crmarchaeo", "rico ontology"],
    "digital-preservation": ["digital preservation", "digital-preservation", "long-term preservation", "archivematica", "bagit", "bag-it", "bagger", "fixity", "checksums preservation", "premis", "oais", "format identification", "droid", "siegfried", "fido", "jhove", "veraPDF", "verapdf", "file format registry", "pronom", "emulation as a service", "emulation preservation", "preservation planning", "repository preservation", "ocfl", "oxford common file layout", "brunnhilde", "bitcurator", "forensic imaging archives", "born-digital", "born digital", "email archiving", "epadd", "ratom"],
    "web-archiving": ["web archiving", "web-archiving", "web archive", "web-archive", "web archives", "warc", "warc files", "wacz", "wayback", "wayback machine", "wayback-machine", "pywb", "openwayback", "heritrix", "brozzler", "browsertrix", "webrecorder", "archiveweb.page", "replayweb.page", "internet archive", "internet-archive", "archive.org", "archive-it", "memento", "timemap", "cdx", "cdxj", "warcio", "archivebox", "social media archiving", "twarc", "tweet archiving", "website preservation", "archiveteam", "warcprox", "archive.today", "archive.is", "single file html", "singlefile", "ftp-grab", "tracker-items", "网页存档", "common crawl warc"],
    "glam-apis-newspapers": ["glam", "galleries libraries archives museums", "cultural heritage", "cultural-heritage", "heritage data", "museum api", "museum apis", "library api", "europeana", "europeana api", "dpla", "digital public library of america", "trove", "trove api", "chronicling america", "chroniclingamerica", "library of congress api", "loc api", "gallica", "british library", "rijksmuseum", "smithsonian open access", "met museum api", "harvard art museums", "national archives api", "nara", "digitized newspapers", "digitised newspapers", "historical newspapers", "historical-newspapers", "newspaper archive", "newspaper archives", "impresso", "newseye", "living with machines", "delpher", "papers past", "europeana newspapers", "hathitrust", "hathi trust", "internet archive books", "biodiversity heritage library", "open access images", "collections api", "museum", "museums", "art collection", "open access collection", "newspapers", "newspaper", "periodicals", "magazines archive", "digitised books", "digitized books", "national library", "bnf", "kb.nl", "e-rara", "ndl", "nakala", "wikisource", "wikimedia commons", "报刊", "博物馆", "文化遗产", "patrimoine", "patrimonio cultural", "kulturerbe", "denkmal", "monuments", "listed buildings", "built heritage", "intangible heritage", "非遗", "非物质文化遗产"],
    "oral-history-av": ["oral history", "oral-history", "oral histories", "oral history metadata synchronizer", "ohms", "interview archive", "interview collection", "interview transcripts", "life stories", "testimony", "testimonies", "survivor testimonies", "shoah foundation", "audiovisual archive", "audiovisual archives", "audio-visual archive", "av preservation", "sound archive", "sound archives", "film archive", "television archive", "tv archive", "radio archive", "home movies", "口述史", "口述历史", "音视频档案"],
    # 3. Historical GIS & Spatial History
    "historical-maps": ["historical maps", "historical-maps", "historic maps", "old maps", "old-maps", "map georeferencing", "georeferencing", "georeference", "georeferencer", "map warper", "mapwarper", "allmaps", "maphub", "map digitization", "map vectorization", "map vectorisation", "map text recognition", "map text spotting", "mapkurator", "machines reading maps", "historical cartography", "cartographic heritage", "map collections", "sanborn maps", "tithe maps", "cadastral maps historical", "rumsey", "david rumsey", "oldmapsonline", "old maps online", "historic ordnance survey", "map rectification", "古地图", "altkarten", "historische karten", "cartes anciennes", "mapas antiguos", "carte de cassini", "cassini map", "ordnance survey maps", "topographic maps historical", "map-digitization", "georeferenced maps", "warped maps", "historical atlas maps"],
    "gazetteers-placenames": ["gazetteer", "gazetteers", "historical gazetteer", "world historical gazetteer", "whg", "pleiades", "pleiades gazetteer", "geonames", "toponym", "toponyms", "toponymy", "place names", "place-names", "placename", "placenames", "place name resolution", "geoparsing", "geoparser", "edinburgh geoparser", "toponym resolution", "geocoding historical", "historical geocoding", "linked places", "linked places format", "chgis", "china historical gis", "tgaz", "pelagios", "recogito", "peripleo", "地名", "地名志", "place name", "place-name", "toponymic", "toponymie", "ortsnamen", "geonames gazetteer", "who's on first", "whosonfirst", "historical places"],
    "historical-boundaries": ["historical boundaries", "historical boundary", "boundary changes", "administrative boundaries", "historical administrative", "historical atlas", "historical atlases", "atlas of historical", "nhgis", "historical county boundaries", "county boundaries", "cshapes", "geoboundaries", "historical gis", "historical-gis", "hgis", "spatial history", "historical geography", "historical-geography", "territorial changes", "border changes", "euratlas", "great britain historical gis", "mosaic historical", "ancient world mapping", "awmc", "roman roads", "orbis", "itiner-e", "历史地图", "历史地理", "historical countries", "historical borders", "country borders over time", "empire borders", "historical shapefiles", "administrative history", "行政区划沿革", "政区沿革", "territorial evolution", "historical-basemaps", "world borders history", "历史疆域"],
    "spatiotemporal-viz": ["timeline", "timelines", "timeline js", "timelinejs", "knightlab", "storymap", "storymaps", "storymapjs", "story map", "chronology visualization", "time map", "timemapper", "spatiotemporal", "spatio-temporal", "space-time", "temporal gis", "animated maps", "spatial humanities", "spatial-humanities", "deep mapping", "literary mapping", "mapping texts", "palladio", "nodegoat", "historical visualization", "historical visualisation", "data visualization humanities", "kepler.gl historical", "leaflet humanities", "peripleo", "heurist", "时间轴", "时间线", "历史时间线", "history timeline", "historical timeline", "historical-timeline", "interactive timeline", "world history timeline", "chronological visualization", "chronozoom", "history map", "histography", "zeitstrahl", "zeitleiste", "frise chronologique", "línea de tiempo"],
    "archaeology": ["archaeology", "archaeological", "archeology", "archaeological-data", "digital archaeology", "digital-archaeology", "computational archaeology", "computational-archaeology", "excavation", "excavations", "stratigraphy", "harris matrix", "harris-matrix", "radiocarbon", "radiocarbon dating", "14c", "oxcal", "rcarbon", "bchron", "c14", "seriation", "lithics", "ceramics", "pottery", "zooarchaeology", "osteology", "archaeometry", "photogrammetry archaeology", "lidar archaeology", "site recording", "field recording", "ark archaeology", "open context", "tdar", "ads archaeology", "ariadne", "arches project", "arches heritage", "numismatics", "coins", "coin hoards", "nomisma", "remote sensing archaeology", "考古", "文物", "archäologie", "archéologie", "arqueologia", "arqueología", "archeologia", "dendrochronology", "paleolithic", "palaeolithic", "neolithic", "bronze age", "iron age", "rock art", "petroglyphs", "burial", "mortuary", "artefact", "artefacts", "artifact database", "shipwrecks", "archaeobotany", "bioarchaeology", "archaeogenetics", "ancient dna", "adna", "megaliths"],
    # 4. Historical Demography, Economy & Quantitative History
    "census-demography": ["census", "censuses", "census data", "census-data", "census microdata", "ipums", "nhgis", "historical census", "historical demography", "historical-demography", "demographic history", "demography", "population history", "population registers", "population-registers", "mortality history", "fertility history", "life tables historical", "family reconstitution", "parish registers", "household structure", "occupational coding", "hisco", "hiscam", "occupations historical", "linking census", "census linking", "record linkage historical", "historical record linkage", "census-tree", "lifem", "north atlantic population project", "napp", "mosaic", "uk census", "us census", "tidycensus", "censusapi", "census api", "acs data", "american community survey", "decennial census", "人口普查", "population census", "volkszählung", "recensement", "censo", "censo demográfico", "census-tracts", "census tract", "census tracts", "census bureau", "public use microdata", "pums", "population statistics", "human mortality database", "life tables", "migration history", "historical migration"],
    "genealogy-records": ["genealogy", "genealogical", "family tree", "family trees", "family-tree", "family history", "family-history", "gedcom", "gramps", "webtrees", "geneweb", "familysearch", "ancestry", "pedigree", "kinship", "vital records", "birth records", "marriage records", "death records", "civil registration", "baptism records", "burial records", "military records", "personnel records", "immigration records", "passenger lists", "naturalization records", "biographical records", "家谱", "族谱", "宗谱", "giapha", "gia phả", "stammbaum", "ahnenforschung", "généalogie", "genealogía", "genealogia", "家系図", "족보", "soy ağacı", "родословная", "генеалогия", "kinship terms", "surname", "surnames", "lineage", "ancestors", "heraldry", "coat of arms", "coats of arms", "cemetery", "gravestones", "headstones"],
    "economic-history": ["economic history", "economic-history", "historical prices", "price history data", "historical wages", "wage series", "real wages", "maddison", "maddison project", "historical gdp", "historical national accounts", "historical trade", "trade history data", "historical exchange rates", "monetary history", "financial history", "historical financial statistics", "jordà-schularick-taylor", "macrohistory database", "clio infra", "clio-infra", "historical statistics", "slave voyages", "transatlantic slave trade database", "plantation records", "account books", "ledgers", "business history", "company archives", "colonial trade", "east india company", "voc records", "sound toll", "commodity prices historical", "经济史", "history of economics", "economic historians", "historical economics", "historical-economics", "price revolution", "historical inflation", "historical interest rates", "gold standard", "industrial revolution", "slave trade", "slavery", "plantation", "guild", "guilds", "great depression", "world inequality", "wealth inequality history", "historical income", "historical stock exchange", "currency history", "banking history", "colonial economy", "trade routes", "silk road"],
    "chronology-calendars": ["chronology", "calendar conversion", "calendar-conversion", "calendar converter", "historical calendars", "historical-calendars", "julian calendar", "gregorian calendar", "julian day", "hijri", "islamic calendar", "hebrew calendar", "chinese calendar", "lunisolar", "japanese era", "nengo", "regnal years", "french republican calendar", "mayan calendar", "maya calendar", "coptic calendar", "ethiopian calendar", "persian calendar", "solar hijri", "date normalization historical", "fuzzy dates", "uncertain dates", "edtf", "extended date time format", "periodo", "period gazetteer", "chronontology", "年号", "干支", "农历", "历法", "旧历", "和暦", "음력", "lunar calendar", "chinese-calendar", "chinese lunar", "lunar-calendar", "hebcal", "hebrew date", "hijri-calendar", "hijri date", "islamic-calendar", "jalali", "jalaali", "nepali calendar", "bikram sambat", "vietnamese calendar", "roman calendar", "julian date", "julian dates", "easter date", "computus", "historical date", "historical dates", "date conversion historical", "era names", "reign", "reigns", "chronological", "ancient calendar", "maya long count", "tibetan calendar", "buddhist calendar", "saka calendar"],
    "cliometrics-macrohistory": ["cliometrics", "cliodynamics", "quantitative history", "quantitative-history", "seshat", "seshat databank", "macrohistory", "macro-history", "world history data", "global history database", "long-run data", "long run data", "our world in data", "historical datasets", "historical-data", "historical data", "historical statistics", "historical indicators", "historical panel", "secular cycles", "state formation data", "deep history", "big history", "databank", "dariah history", "historical database", "historical databases", "历史数据", "history dataset", "history datasets", "historical dataset", "historical-datasets", "history database", "histdata", "world history", "global history", "battles", "historical battles", "wars dataset", "empires", "dynasties", "朝代", "历代", "historical events", "historical-events", "on this day", "this day in history", "history api data", "colonialism", "decolonization"],
    # 5. Prosopography, Networks & Linked Historical Data
    "prosopography": ["prosopography", "prosopographical", "prosopographic", "biographical database", "biographical dictionary", "biographical data", "people database", "persons database", "factoid", "factoid model", "cbdb", "china biographical database", "dprr", "roman republic prosopography", "pase", "poms", "people of medieval scotland", "biography network", "nodegoat", "fasti", "office holders", "officeholders", "elite networks historical", "who's who", "sprosopography", "romans", "ancient persons", "人物志", "人物传记", "历史人物", "biographies", "biographical", "biography", "historical figures", "historical persons", "historical people", "persons of the past", "national biography", "who was who", "clergy database", "soldiers database", "students database", "repertorium academicum", "matricula", "slave biographies", "enslaved people", "notable people", "科举", "进士", "academicians"],
    "historical-networks": ["historical network analysis", "historical-network-analysis", "historical networks", "historical social network", "network history", "networks in history", "historical sna", "kinship networks", "trade networks historical", "family networks", "elite networks", "network visualization humanities", "palladio networks", "gephi humanities", "relationship extraction historical", "social networks in history", "network analysis history", "network analysis of historical", "network of historical", "historical relationships", "kinship network", "intellectual networks", "intellectual network", "merchant networks", "diplomatic networks", "citation network history", "character network", "character networks", "co-occurrence network", "interlocking directorates", "elite network", "patronage", "six degrees of francis bacon", "medieval network", "medici", "padgett", "ancient networks", "archaeological networks", "social network of", "gephi", "palladio", "network-visualization", "人物关系", "历史人物关系"],
    "correspondence": ["correspondence", "letters", "letter edition", "letters-edition", "epistolary", "epistolography", "correspondence network", "correspondence networks", "correspondence-networks", "correspSearch", "correspsearch", "cmif", "correspondence metadata interchange format", "early modern letters online", "emlo", "republic of letters", "mapping the republic of letters", "darwin correspondence", "letter archive", "epistolae", "skillnet", "letter", "letters of", "letters from", "epistolarium", "briefe", "briefwechsel", "lettres", "correspondance", "lettere", "carteggio", "cartas", "diaries", "diary", "tagebuch", "journals and diaries", "wartime letters", "telegrams", "postcards", "书信", "尺牍", "书札"],
    "knowledge-graphs": ["knowledge graph", "knowledge graphs", "knowledge-graph", "wikidata", "wikibase", "factgrid", "openrefine reconciliation", "reconciliation service", "linked data history", "historical knowledge graph", "historical ontology", "ontology history", "cidoc crm knowledge", "event-centric", "named entity linking", "entity linking", "sparql endpoint", "triplestore", "semantic web humanities", "nanopublications", "researchspace", "metaphactory", "wikipedia history", "dbpedia"],
    # 6. Political Text & Discourse Analysis
    "text-as-data": ["text as data", "text-as-data", "political text", "political-text", "quanteda", "wordfish", "wordscores", "textmodel", "scaling text", "text scaling", "ideological scaling", "position scaling", "structural topic model", "structural topic models", "stm", "topic model", "topic models", "topic modeling", "topic modelling", "topic-modeling", "lda", "keyatm", "keyword assisted topic", "seeded topic", "dictionary methods", "lexicoder", "liwc", "sentiment political", "political sentiment", "stance detection", "framing detection", "frame detection", "text classification political", "readtext", "tidytext", "word embeddings political", "conText", "embedding regression", "text reuse legislation", "policy text", "social science text", "text analysis for social", "computational text analysis", "computational-text-analysis", "text scaling model", "wordfish model", "seededlda", "newsmap", "lsx", "latent semantic scaling", "bertopic", "文本分析"],
    "parliamentary-speech": ["parliamentary speech", "parliamentary speeches", "parliamentary-speeches", "parliamentary debates", "parliamentary-debates", "parliamentary debate", "hansard", "parlamint", "parlspeech", "congressional record", "speeches", "speech corpus", "legislative speeches", "debate transcripts", "plenary protocols", "plenarprotokolle", "open discourse", "europarl", "un general debate", "ungdc", "un general debate corpus", "presidential speeches", "state of the union", "political speeches", "political-speech", "speech data", "parliament speeches", "debates corpus", "house of commons debates", "bundestag speeches", "speech by politicians", "political debate", "political debates", "presidential debate", "presidential debates", "campaign speeches", "question time", "prime minister's questions", "国会会议录", "国会答弁", "plenarprotokoll", "discursos", "discours politiques", "议会辩论"],
    "political-communication": ["political communication", "political-communication", "news media", "news coverage", "media analysis", "media monitoring", "media bias", "media-bias", "news articles", "news archive", "news scraping", "news-please", "media cloud", "mediacloud", "gdelt news", "social media political", "political tweets", "politicians tweets", "twitter politics", "facebook ads", "political ads", "political advertising", "ad library", "ad archive", "campaign ads", "youtube politics", "telegram channels", "tiktok politics", "reddit politics", "public sphere", "agenda setting", "computational journalism", "data journalism", "data-journalism", "4cat", "twarc", "minet", "facepager", "crowdtangle", "polarization", "polarisation", "echo chambers", "news corpus", "news crawler", "news dataset", "news recommender politics", "online news", "press freedom", "journalism", "journalists", "election campaign", "campaign communication", "digital campaigning", "political marketing", "social media elections", "politicians on twitter", "mps on twitter", "tweets of politicians", "parties on social media", "political memes", "舆情", "新闻爬虫", "censorship", "internet censorship", "media framing", "framing analysis"],
    "misinformation-factcheck": ["misinformation", "disinformation", "fact checking", "fact-checking", "factchecking", "fact-checker", "fact-checkers", "fact check", "claim detection", "check-worthiness", "claim verification", "claimreview", "rumour detection", "rumor detection", "rumour verification", "infodemic", "credibility", "source credibility", "newsguard", "media literacy", "事实核查", "辟谣"],
    "fake-news-detection": ["fake news", "fake-news", "fake news detection", "fake-news-detection", "fake-news-detector", "fake news detector", "fake-news-classification", "fake news classifier", "fake-news-dataset", "fakenewsnet", "liar dataset", "satire detection", "clickbait detection", "假新闻"],
    "influence-operations": ["propaganda", "computational propaganda", "computational-propaganda", "propaganda detection", "coordinated inauthentic behavior", "coordinated behavior", "coordinated behaviour", "bot detection", "botometer", "social bots", "troll detection", "troll farm", "information operations", "influence operations", "influence-operations", "foreign interference", "information warfare", "astroturfing", "state media"],
    "political-nlp-models": ["political bert", "politicalbert", "polibert", "manifestoberta", "conflibert", "political language model", "political-language-model", "political classifier", "political ideology detection", "ideology detection", "partisan", "partisanship", "political stance", "political bias detection", "political text classification", "annotated political", "political dataset", "policy classification", "cap coding", "manifesto coding", "llm annotation political", "zero-shot political", "political-bias", "political bias", "political-bias-detection", "political leaning", "political ideology", "political-ideology", "political orientation", "party classification", "party prediction", "political affiliation", "political tweets classification", "political sentiment analysis", "political llm", "llm political bias", "political-compass", "political compass", "parlbert", "bert political", "partypress", "political entity", "political stance detection", "hyperpartisan", "hyperpartisan news", "legal-bert politics", "debate stance", "argument mining political"],
    # 7. Elections & Voting
    "election-results": ["election results", "election-results", "election data", "election-data", "electoral data", "electoral-data", "election returns", "precinct results", "precinct-level", "constituency results", "results data", "openelections", "open elections", "mit election lab", "medsl", "clea", "constituency-level elections archive", "election archive", "electoral archive", "voter file", "voter-file", "voter files", "voter data", "voter-data", "voter registration", "voter-registration", "voter rolls", "turnout", "voter turnout", "vote shares", "vote share", "ecological inference", "ei", "eiCompare", "precinct shapefiles", "election maps", "election map", "electoral maps", "election night", "election-night", "elections", "election", "electoral", "选举", "选举数据", "选举结果", "選挙", "開票", "선거", "개표", "wahlergebnisse", "bundestagswahl", "landtagswahl", "kommunalwahl", "wahlen", "wahlkreis", "résultats électoraux", "élections", "présidentielle", "législatives", "elecciones", "resultados electorales", "escrutinio", "eleições", "eleicoes", "elezioni", "pemilu", "pilkada", "seçim", "выборы", "lok sabha elections", "general election", "midterms", "midterm elections", "presidential election", "presidential-election", "primary election", "election-2024", "2024 election", "elecciones2024"],
    "forecasting-polls": ["election forecasting", "election-forecasting", "election forecast", "election model", "election models", "forecast model", "poll aggregation", "polling average", "poll average", "polls", "polling data", "polling-data", "opinion polls", "opinion-polls", "election polls", "election-polls", "pollster", "pollsters", "house effects", "seat projection", "seat projections", "nowcast", "nowcasting elections", "fivethirtyeight", "economist model", "pollbase", "wikipedia polls", "prediction markets", "betting odds elections", "electoral forecasting", "election prediction", "election-prediction", "predicting elections", "poll tracker", "poll of polls", "polling aggregator", "sondages", "umfragen", "encuestas electorales", "世论调查", "kalshi elections", "election simulation", "electoral college simulation", "swingometer", "us-elections forecast"],
    "electoral-systems": ["electoral systems", "electoral-systems", "electoral system", "voting systems", "voting rules", "voting-rules", "voting theory", "voting-theory", "social choice", "social-choice", "social choice theory", "social-choice-theory", "computational social choice", "condorcet", "borda", "approval voting", "score voting", "star voting", "ranked choice", "ranked-choice", "ranked-choice-voting", "ranked choice voting", "instant runoff", "instant-runoff-voting", "irv", "single transferable vote", "stv", "proportional representation", "proportional-representation", "d'hondt", "dhondt", "sainte-lague", "webster method", "largest remainder", "apportionment", "seat allocation", "seat apportionment", "preflib", "pref_voting", "pabutools", "abcvoting", "voting power", "banzhaf", "shapley-shubik", "tabulation", "voting method", "voting methods", "voting-methods", "voting-method", "election methods", "election-methods", "ranked voting", "ranked pairs", "schulze", "schulze method", "kemeny", "quadratic voting", "liquid democracy", "electoral college", "electoral-college", "electoral reform", "seat distribution", "sitzverteilung", "mixed member proportional", "tally", "droop quota", "social-choice-function", "participatory budgeting rules"],
    "redistricting": ["redistricting", "gerrymandering", "gerrymander", "districting", "district plans", "districting plans", "compactness", "polsby-popper", "reock", "ensemble analysis", "markov chain districting", "recom", "gerrychain", "maup", "redist", "mggg", "dave's redistricting", "districtr", "partisan symmetry", "efficiency gap", "mean-median", "seat-vote curve", "community of interest", "census blocks", "precinct assignment", "block assignment"],
    "election-administration": ["election administration", "election-administration", "election audit", "election-audit", "election audits", "risk-limiting audit", "risk-limiting audits", "risk-limiting-audits", "rla", "arlo", "ballot", "ballots", "ballot images", "cast vote records", "cvr", "vote tabulation", "tabulator", "election security", "election-security", "voting machines", "voting equipment", "electionguard", "end-to-end verifiable", "e2e verifiable voting", "verifiable voting", "polling places", "polling stations", "poll workers", "election officials", "vote-by-mail", "mail ballots", "absentee ballots", "election management", "candidate lists", "election calendar", "election observation", "voter guide", "voter information", "voter registration deadlines", "polling place", "polling place locator", "polling-station", "voting information project", "vote counting", "vote count", "ballot design", "ballot tracking", "election day", "poll worker", "voter turnout tools", "voter education", "election monitoring", "election-monitoring", "e-voting", "evoting", "electronic voting", "electronic-voting"],
    # 8. Legislatures, Parties & Political Elites
    "roll-call-ideal-points": ["roll call", "roll-call", "roll call votes", "roll-call-votes", "roll call voting", "voteview", "nominate", "dw-nominate", "w-nominate", "dwnominate", "ideal point", "ideal points", "ideal-points", "ideal point estimation", "idealstan", "pscl", "emirt", "item response legislative", "legislative voting", "voting records", "cohesion index", "rice index", "party unity", "agreement scores", "spatial voting", "spatial model of voting", "ideological positions", "ideology scores", "dime", "cfscores", "campaign finance scores"],
    "legislative-data": ["legislative data", "legislative-data", "legislation", "legislatures", "legislative process", "bills", "bill text", "bill tracking", "bill tracker", "legislative tracker", "congress", "us congress", "us-congress", "uscongress", "congress.gov", "congress api", "govinfo", "propublica congress", "govtrack", "unitedstates/congress", "openstates", "open states", "state legislatures", "parliament", "parliaments", "parliamentary data", "parliamentary-data", "parliament api", "bundestag", "european parliament", "european-parliament", "eur-lex", "votewatch", "howtheyvote", "theyworkforyou", "mysociety", "parlgov", "ipu parline", "legislative-informatics", "committee data", "plenary", "plenary sessions", "amendments", "lawmakers", "members-of-parliament", "members of parliament", "mps", "senators", "representatives", "国会", "立法院", "法案", "議会", "議員", "国会議員", "국회", "국회의원", "parlement", "assemblée nationale", "assemblee-nationale", "sénat", "congreso de los diputados", "câmara dos deputados", "camara-dos-deputados", "senado", "camera dei deputati", "sejm", "riksdag", "folketing", "stortinget", "eduskunta", "tweede kamer", "landtag", "nationalrat", "bundesrat", "knesset", "duma", "verkhovna rada", "lok sabha", "rajya sabha", "house of commons", "house of lords", "uk parliament", "uk-parliament", "city council", "council meetings", "councilmatic", "oparl", "open civic data", "opencivicdata", "openparliament", "mcp legislative", "state legislature", "lawmaking", "bill summaries"],
    "parties-manifestos": ["political parties", "political-parties", "party manifestos", "party-manifestos", "manifesto", "manifestos", "manifesto project", "manifesto-project", "manifestor", "comparative manifestos", "cmp", "marpor", "chapel hill expert survey", "ches", "party positions", "party families", "parlgov", "party system", "party systems", "party competition", "party ideology", "party membership", "populism", "populist parties", "partyfacts", "party facts", "v-party", "global party survey", "election manifestos", "coalition", "coalitions", "coalition governments", "party programme", "party programmes", "party program", "party platform", "party platforms", "wahlprogramm", "wahlprogramme", "wahl-o-mat", "voting advice application", "voting advice applications", "voting-advice-application", "election compass", "political quiz", "political test", "parteien", "partis politiques", "partidos políticos", "政党", "party finance", "communist party", "labour party", "democratic party", "republican party"],
    "political-elites": ["politicians", "politician", "political elites", "elites", "cabinets", "cabinet", "ministers", "prime ministers", "heads of state", "heads of government", "leaders", "archigos", "everypolitician", "every politician", "wikidata politicians", "members database", "biographies politicians", "legislators", "legislator", "congressmembers", "bioguide", "governors", "mayors", "ambassadors", "who governs", "political careers", "candidate data", "candidates", "candidate positions", "rulers", "monarchs", "regnal", "politicians dataset", "members of congress", "members-of-congress", "congresspeople", "senator", "senators dataset", "representative lookup", "find your representative", "elected officials", "elected-officials", "presidents", "us presidents", "us-presidents", "presidents of the united states", "prime minister", "head of state", "head of government", "governor", "mayor", "deputados", "deputies", "abgeordnete", "abgeordnetenwatch", "councillors", "council members", "political dynasties", "political leaders", "world leaders", "官员", "历任"],
    "courts-judicial": ["courts", "court", "judicial", "judicial-politics", "judicial politics", "judiciary", "judges", "supreme court", "supreme-court", "scotus", "constitutional court", "court decisions", "court-decisions", "court opinions", "case law", "case-law", "caselaw", "courtlistener", "free law project", "oyez", "supreme court database", "scdb", "echr", "hudoc", "cjeu", "curia", "judgments", "legal precedent", "citation network courts", "judicial behavior", "judicial ideology", "martin-quinn", "court documents", "pacer", "recap archive", "裁判文书", "判决书", "判例", "판례", "법원", "urteile", "bundesverfassungsgericht", "rechtsprechung", "jurisprudence", "jurisprudência", "sentencias", "tribunal", "tribunals", "court records", "court data", "court cases", "court-cases", "docket", "dockets", "judicial decisions", "legal judgment prediction", "judgment prediction", "indian courts", "ecourts", "supreme court of india", "european court of human rights"],
    # 9. Public Opinion & Survey Research
    "survey-datasets": ["public opinion", "public-opinion", "survey data", "survey-data", "survey datasets", "anes", "american national election studies", "cces", "ces", "cooperative election study", "gss", "general social survey", "ess", "european social survey", "european-social-survey", "world values survey", "world-values-survey", "wvs", "evs", "european values study", "issp", "afrobarometer", "latinobarometer", "arab barometer", "asian barometer", "eurobarometer", "pew research", "comparative study of electoral systems", "cses", "election studies", "national election study", "panel survey", "gesis", "icpsr", "roper center", "ukds", "uk data service", "harmonized survey", "survey harmonization", "ex-post harmonization", "codebook", "labelled data", "haven", "sjlabelled", "spss files", "stata files", "opinion survey", "social survey", "national survey", "household survey", "household surveys", "demographic and health surveys", "dhs", "cgss", "chinese general social survey", "cfps", "charls", "allbus", "soep", "psid", "nlsy", "understanding society", "british election study", "bes", "canadian election study", "german longitudinal election study", "gles", "anes-data", "survey responses", "社会调查"],
    "survey-weighting-mrp": ["survey weighting", "survey-weighting", "survey weights", "weighting", "raking", "rake", "iterative proportional fitting", "ipf", "calibration weights", "poststratification", "post-stratification", "mrp", "multilevel regression and poststratification", "multilevel-regression-and-poststratification", "small area estimation", "survey package", "srvyr", "complex survey", "complex surveys", "survey design", "design effects", "sampling weights", "nonresponse", "non-response adjustment", "propensity weighting", "quota sampling", "nonprobability samples", "autumn raking", "anesrake", "weightit"],
    "survey-experiments": ["survey experiment", "survey experiments", "survey-experiments", "conjoint", "conjoint analysis", "conjoint-analysis", "conjoint experiment", "cjoint", "cregg", "amce", "factorial survey", "vignette experiment", "vignettes", "list experiment", "list-experiment", "item count technique", "randomized response", "endorsement experiment", "priming experiment", "framing experiment", "experimental political science", "lab experiments", "field experiments", "field experiment", "randomization", "blocking", "pre-registration", "preregistration", "pap", "pre-analysis plan", "power analysis", "declaredesign", "declare design"],
    "survey-platforms": ["survey platform", "survey software", "questionnaire", "questionnaires", "online survey", "online surveys", "survey tool", "survey tools", "limesurvey", "kobotoolbox", "kobo toolbox", "odk", "open data kit", "surveycto", "formr", "qualtrics", "qualtrics api", "otree", "o-tree", "psychopy", "jspsych", "lab.js", "labjs", "pavlovia", "gorilla", "prolific", "mturk", "amazon mechanical turk", "crowdsourcing surveys", "computer-assisted interviewing", "capi", "cati", "cawi", "survey programming", "blaise", "survey solutions", "redcap"],
    "measurement-scaling": ["item response theory", "item-response-theory", "irt", "latent variable", "latent variables", "latent trait", "scaling", "measurement models", "measurement invariance", "factor analysis", "confirmatory factor analysis", "cfa", "sem", "structural equation", "lavaan", "mokken", "aldrich-mckelvey", "basicspace", "blackbox scaling", "ideological scaling survey", "dynamic latent", "dyadic ratios", "policy mood", "public mood", "latent opinion", "indices construction", "index construction", "composite indicators", "reliability", "cronbach", "measurement error", "psychometrics", "psychometric", "rasch", "rasch model", "graded response model", "differential item functioning", "bayesian factor", "latent class", "latent class analysis", "latent-class-analysis", "latent profile", "multidimensional scaling", "correspondence analysis", "unfolding", "ideal point survey", "survey measurement", "scale development", "validity", "construct validity", "index of", "indices", "democracy measurement", "expert survey aggregation", "expert surveys", "likert", "likert scale", "guttman"],
    # 10. Conflict, Security & International Relations
    "conflict-events": ["conflict data", "conflict-data", "conflict events", "conflict event data", "armed conflict", "armed-conflict", "armed conflicts", "political violence", "political-violence", "conflict research", "conflict-research", "acled", "ucdp", "ucdp ged", "uppsala conflict data", "prio", "gdelt", "gtd", "global terrorism database", "terrorism", "terrorism-research", "civil war", "civil wars", "insurgency", "violence against civilians", "battle deaths", "fatalities", "conflict fatalities", "war data", "war deaths", "atrocities", "mass killings", "genocide", "landmines", "cluster munitions", "peacekeeping", "peace agreements", "peace research", "peace-research", "views forecasting", "conflict mapping", "crisis mapping", "ushahidi", "liveuamap", "war crimes", "human rights violations", "casualties", "civilian casualties", "ukraine war", "russia ukraine war", "ukraine-war", "russo-ukrainian war", "gaza", "airstrikes", "air strikes", "airwars", "drone strikes", "mass atrocities", "massacre", "massacres", "political violence events", "war dataset", "conflict monitoring", "conflict map", "terror attacks"],
    "interstate-relations": ["international relations", "international-relations", "correlates of war", "correlates-of-war", "cow data", "militarized interstate disputes", "militarized-disputes", "mid data", "mids", "alliances", "alliance data", "atop", "rivalries", "dyads", "dyadic data", "peacesciencer", "interstate war", "great powers", "national material capabilities", "cinc", "trade data", "bilateral trade", "international trade data", "foreign aid", "aid data", "aiddata", "foreign direct investment", "international organizations", "igo", "geopolitics", "geopolitical", "military expenditure", "sipri", "arms transfers", "arms trade", "nuclear proliferation", "nuclear weapons data", "sanctions", "sanctions data", "economic sanctions", "ties sanctions", "gsdb", "foreign policy", "foreign-policy", "geopolitical risk", "world politics", "nato", "opensanctions", "military spending", "nuclear weapons", "nuclear", "deterrence", "wargame", "wargaming", "territorial disputes", "south china sea", "belt and road", "一带一路", "国际关系", "地缘政治"],
    "event-coding-forecasting": ["event coding", "event data", "event-data", "political event data", "petrarch", "phoenix event data", "icews", "pliers", "polecat", "cameo", "cameo codes", "plover", "eventdata", "early warning", "early-warning", "conflict forecasting", "conflict prediction", "risk forecasting", "political forecasting", "geopolitical forecasting", "instability forecasting", "coup forecasting", "crisis early warning", "views", "violence early-warning", "superforecasting", "good judgment"],
    "protest-movements": ["protest", "protests", "protest events", "protest-events", "protest event data", "mass mobilization", "mass mobilisation", "social movements", "social-movements", "social movement", "collective action", "contentious politics", "demonstrations data", "strikes data", "labor strikes", "riots", "civil resistance", "navco", "nonviolent resistance", "crowd counting", "activism", "activists", "petition data", "occupy", "climate protests", "labor movement history", "demonstrations", "strikes", "activist", "civil disobedience", "black lives matter", "blacklivesmatter", "occupy wall street", "arab spring", "women's march", "climate strike", "fridays for future", "mobilization", "riot", "uprising", "revolution", "revolutions"],
    "diplomacy-treaties": ["diplomacy", "diplomatic", "diplomats", "diplomatic cables", "foreign policy", "foreign relations", "frus", "treaties", "treaty", "treaty data", "international agreements", "un votes", "un voting", "un-voting", "unga voting", "un general assembly", "united nations", "united-nations", "un security council", "unsc", "un resolutions", "un documents", "human rights", "human-rights", "human rights treaties", "universal periodic review", "upr", "international law", "icj", "embassies", "consulates", "state visits", "summits", "un-general-assembly", "security council", "unga", "diplomatic documents", "wikileaks", "cablegate", "treaty series", "international treaties", "trade agreements", "trade agreement", "desta", "world bank documents", "international organizations", "international organisations", "igo", "multilateral", "sdg", "sustainable development goals", "外交", "条约"],
    # 11. Comparative Politics, Democracy & Governance
    "democracy-indices": ["democracy", "democracy indices", "democracy index", "democracy data", "democratization", "democratisation", "autocracy", "autocratization", "authoritarianism", "authoritarian", "regime types", "regime-types", "regime classification", "v-dem", "vdem", "varieties of democracy", "vdemdata", "polity", "polity iv", "polity5", "freedom house", "bmr democracy", "boix miller rosato", "lexical index", "democracy-dictatorship", "regimes of the world", "electoral democracy", "liberal democracy", "civil liberties", "political rights", "democratic backsliding", "coups", "coup data", "coup d'etat", "regime change", "transitions to democracy", "gwf autocratic regimes", "democracy-index", "backsliding", "democratic erosion", "democracies", "autocracies", "regime data", "regime type", "political regimes", "freedom in the world", "electoral integrity", "authoritarian regimes", "coup", "powell thyne", "dictators", "民主"],
    "country-panels": ["countrycode", "country codes", "country-codes", "country code", "iso3", "iso 3166", "cow codes", "gleditsch ward", "gw codes", "states", "states package", "state system", "state membership", "country-year", "country year", "country-year panel", "panel of countries", "cross-national", "cross-national data", "time-series cross-section", "tscs", "panel data countries", "political data yearbook", "comparative data", "democracy data merge", "democracyData", "qog", "quality of government dataset", "wdi", "world development indicators", "wbstats", "unvotes", "politicaldata", "pwt", "penn world table", "country names", "standardize country names", "country panel", "country-year data", "country data", "country-data", "countries of the world", "country level data", "cross national", "cross-country", "world bank data", "world-bank-data", "world-development-indicators", "worldbank", "penn-world-table", "united nations data", "un data", "undata", "imf data", "oecd data", "oecd", "country profiles", "state-level data", "state panel", "us states data", "subnational data", "subnational", "correlates of state policy", "country name", "iso country codes", "iso-3166", "cia world factbook", "world-factbook", "factbook"],
    "constitutions-institutions": ["constitution", "constitutions", "constitutional", "constitutional-law", "constitutional law", "comparative constitutions", "comparative-constitutions", "comparative constitutions project", "constitute project", "constituteproject", "constitutional design", "institutions", "political institutions", "institutional design", "federalism", "decentralization", "electoral institutions", "executive constraints", "checks and balances", "veto players", "presidentialism", "parliamentarism", "term limits", "judicial independence", "database of political institutions", "dpi", "bicameralism", "upper chambers", "宪法", "verfassung", "grundgesetz", "constitución", "constituição", "constitutional amendments", "constitutional history", "us constitution", "us-constitution", "bill of rights", "separation of powers", "executive power", "presidential powers", "executive orders", "state capacity", "bureaucracy", "civil service", "public administration"],
    "governance-indicators": ["corruption", "anti-corruption", "corruption perceptions", "transparency international", "quality of government", "quality-of-government", "governance indicators", "governance-indicators", "worldwide governance indicators", "wgi", "state capacity", "bureaucratic quality", "rule of law", "rule of law index", "world justice project", "public integrity", "integrity", "conflict of interest", "asset declarations", "beneficial ownership", "kleptocracy", "red flags procurement", "fiscal transparency", "open budget index", "press freedom", "media freedom", "rsf index", "civic space", "civil society", "good governance", "corruption perceptions index", "corruption-perceptions-index", "world governance indicators", "anticorruption", "human development index", "human-development-index", "hdi", "fragile states", "fragile states index", "state fragility", "doing business", "sdg indicators", "panama papers", "offshore leaks", "press freedom index", "world press freedom"],
    # 12. Public Policy, Law & Government
    "policy-agendas": ["policy agendas", "policy-agendas", "comparative agendas", "comparative-agendas", "comparative agendas project", "cap", "policy agendas project", "agenda setting", "punctuated equilibrium", "policy diffusion", "policy-diffusion", "policy adoption", "policy innovation", "spid", "state policy innovation", "policy analysis", "policy-analysis", "public policy", "public-policy", "policy evaluation", "policy research", "policy documents", "policy texts", "regulatory text", "regulations", "regulation", "federal register", "regulations.gov", "rulemaking", "public comments", "think tanks", "white papers", "policy instruments", "policy tracker", "covid policy tracker", "oxcgrt", "government response tracker", "policy database", "covid policy", "think tank", "policy brief", "policy simulation", "impact evaluation", "政策", "政策分析", "政策文件", "climate policy", "climate-policy", "ai policy", "ai-policy", "health policy", "education policy", "housing policy", "immigration policy", "energy policy", "urban policy"],
    "law-legal-text": ["law", "laws", "legal", "legal text", "legal-text", "legal texts", "legal documents", "legal informatics", "legal-informatics", "legal nlp", "legal-nlp", "legal ai", "legal-ai", "legal tech", "legal-tech", "legaltech", "law as code", "rules as code", "catala", "openfisca", "legislative drafting", "legislative-drafting", "akoma ntoso", "akoma-ntoso", "lexml", "eli", "european legislation identifier", "statutes", "statute", "us code", "code of federal regulations", "cfr", "legislation.gov.uk", "legal corpus", "lexglue", "legalbench", "contract analysis", "legal citation", "eyecite", "citation extraction legal", "legal entity", "legislation diff", "bill diff", "law versioning", "gesetze", "bundesrecht", "法律", "法规", "法律法规", "法令", "법령", "legge", "gesetz", "droit", "código civil", "leyes", "legislação", "legal research", "legal-research", "regulatory", "u.s. code", "ecfr", "civil code", "penal code", "law corpus"],
    "open-government-data": ["open government", "open-government", "open government data", "open-government-data", "opengov", "open data portal", "open data portals", "ckan", "dkan", "socrata", "opendatasoft", "udata", "data.gov", "data.gouv.fr", "govdata", "government data", "government-data", "government datasets", "public sector information", "psi", "e-government", "egovernment", "e-gov", "govtech", "gov.uk", "digital government", "government services", "public services", "public administration", "public-administration", "administrative data", "official statistics", "statistical office", "eurostat", "oecd data", "un data", "sdmx", "pxweb", "statistics api", "政府数据", "政府公报", "开放数据", "オープンデータ", "공공데이터", "open-data-portal", "government open data", "datos abiertos", "datos-abiertos", "dados abertos", "dados-abertos", "données ouvertes", "offene daten", "govdata.de", "data.gov.uk", "data.gov.in", "municipal data", "city data", "city open data", "public data", "public-data", "statistics office", "national statistics", "government websites", "federal government", "digital-government", "digital public infrastructure", "digital-public-goods", "公文", "government documents"],
    "money-in-politics": ["campaign finance", "campaign-finance", "campaign contributions", "political donations", "donations", "fec", "federal election commission", "fec api", "opensecrets", "followthemoney", "lobbying", "lobbyists", "lobby register", "lobbying disclosure", "transparency register", "foia", "freedom of information", "freedom-of-information", "foi requests", "foi", "muckrock", "alaveteli", "whatdotheyknow", "public records requests", "ethics disclosures", "financial disclosures", "revolving door", "political spending", "super pacs", "pacs", "dark money", "political finance", "party finance", "campaign finance data", "campaign-finance-data", "political donors", "donors", "pac", "lobbyist", "lobbying data", "lobbying-data", "financial disclosure", "congress trading", "congressional trading", "stock act", "conflict of interest", "conflicts of interest", "asset declarations", "party donations", "foia requests", "foia-requests", "informationsfreiheit", "transparency portal"],
    "civic-participation": ["civic tech", "civic-tech", "civictech", "civic technology", "civic-technology", "civic hacking", "code for america", "code for all", "civic engagement", "civic-engagement", "e-participation", "e-democracy", "edemocracy", "participatory democracy", "participatory-democracy", "participatory budgeting", "participatory-budgeting", "deliberative democracy", "deliberative-democracy", "deliberation", "citizens assembly", "citizens' assembly", "sortition", "decidim", "consul", "consul democracy", "consul-democracy", "pol.is", "polis", "loomio", "your priorities", "liquid democracy", "liquidfeedback", "petition", "petitions", "petition platform", "town hall", "public consultation", "consultations", "311", "open311", "fixmystreet", "write to your representative", "civic", "citizens", "constituents", "participatory", "participation platform", "civic-hacking", "civic engagement platform", "contact your representatives", "call your representatives", "volunteer", "volunteering", "mutual aid", "crowdsourced civic", "citizen science", "citizen reports", "neighborhood", "community organizing", "community-organizing", "town hall meetings", "democracy app", "digital democracy", "code for japan", "公民参与", "civictech projects", "brigade"],
    "public-finance": ["public finance", "public-finance", "public budget", "public-budget", "budget data", "government budget", "budgets", "government spending", "government-spending", "public spending", "public expenditure", "fiscal data", "fiscal", "taxation history", "tax policy", "public procurement", "public-procurement", "procurement data", "tenders", "tender data", "ted tenders", "open contracting", "open-contracting", "ocds", "open contracting data standard", "openspending", "open spending", "usaspending", "contracts finder", "government contracts", "grants data", "subsidies", "budget visualization", "where does my money go", "municipal budgets", "government budgets", "government-budget", "state budget", "city budget", "municipal budget", "federal budget", "federal spending", "government-contracts", "sam.gov", "tenders electronic daily", "procurement", "public tenders", "tender", "licitaciones", "licitações", "subsidy", "tax-policy", "taxation", "microsimulation", "tax-benefit", "tax benefit model", "policyengine", "tax calculator policy", "财政", "预算"],
    # 13. Political Methodology & Computational Social Science
    "causal-inference": ["causal inference", "causal-inference", "difference-in-differences", "difference in differences", "diff-in-diff", "did", "staggered adoption", "event study", "event-study", "two-way fixed effects", "twfe", "regression discontinuity", "regression-discontinuity", "rdd", "rdrobust", "rddensity", "synthetic control", "synthetic-control", "synth", "synthdid", "augsynth", "gsynth", "panel match", "panelmatch", "matching", "matching-methods", "matchit", "cem", "coarsened exact matching", "entropy balancing", "ebal", "propensity score", "instrumental variables", "instrumental-variables", "iv regression", "2sls", "mediation analysis", "sensitivity analysis", "sensemakr", "heterogeneous treatment effects", "causal forest", "doubly robust", "inverse probability weighting", "randomization inference", "ri2", "estimatr", "fixest", "did package", "csdid", "bacon decomposition", "honestdid", "staggered", "instrumental variable", "matching estimator", "treatment effects", "causal effects", "causal-effects", "causal mediation", "double machine learning"],
    "statistical-models": ["multilevel", "multilevel models", "multilevel-models", "hierarchical models", "mixed effects", "random effects", "fixed effects", "panel data", "panel-data", "time-series cross-section", "tscs", "pcse", "panel corrected standard errors", "clustered standard errors", "sandwich estimator", "robust standard errors", "duration models", "survival analysis", "event history", "count models", "zero-inflated", "spatial econometrics", "spatial regression", "spatial autocorrelation", "time series", "time-series", "vector autoregression", "var models", "bayesian", "bayesian inference", "stan", "rstan", "brms", "rstanarm", "jags", "multiple imputation", "amelia", "mice", "missing data", "zelig", "clarify", "marginal effects", "marginaleffects", "margins", "interaction effects", "interflex", "regression tables", "stargazer", "modelsummary", "texreg", "estout", "esttab", "outreg2"],
    "agent-based-simulation": ["agent-based model", "agent-based models", "agent-based modeling", "agent-based modelling", "agent based model", "abm", "agent-based-social-simulation", "social simulation", "social-simulation", "netlogo", "mesa", "repast", "gama platform", "opinion dynamics", "voter model", "bounded confidence", "polarization model", "segregation model", "schelling", "axelrod", "cultural dissemination", "artificial societies", "computational political science", "simulated electorate", "simulating elections", "spatial voting simulation", "llm agents social", "generative agents social", "synthetic population"],
    "social-network-analysis": ["social network analysis", "social-network-analysis", "sna", "network analysis", "network-analysis", "igraph", "networkx", "statnet", "ergm", "exponential random graph", "stochastic actor-oriented", "siena", "rsiena", "relational event", "relevent", "goldfish", "network inference", "community detection", "centrality", "homophily", "diffusion networks", "co-sponsorship networks", "cosponsorship", "elite networks", "twitter networks", "retweet networks", "hashtag networks", "network visualization", "gephi", "visone", "ucinet", "pajek"],
    "replication-reproducibility": ["replication", "replication data", "replication-data", "replication materials", "replication package", "replication files", "reproducible research", "reproducibility", "reproducible", "pre-registration", "dataverse", "harvard dataverse", "dataverse client", "pydataverse", "dataverse api", "osf", "open science framework", "osfr", "code ocean", "computational reproducibility", "research compendium", "rrtools", "targets pipeline", "renv", "packrat", "docker reproducibility", "replication crisis", "transparency open science", "data availability", "jop replication", "ajps replication", "apsr replication", "replication archive", "replication-package", "replication code", "replication material", "replication data for", "replication study", "reproduction package", "code and data for", "code for the paper", "code to reproduce", "paper replication", "ajps", "apsr", "american political science review", "american journal of political science", "journal of politics", "british journal of political science"],
    "ai-for-social-science": ["llm social science", "llms for social science", "large language models social", "ai for social science", "computational social science", "computational-social-science", "css", "silicon samples", "silicon subjects", "synthetic survey respondents", "llm annotation", "llm coding", "automated content analysis", "machine learning social science", "text classification social science", "supervised learning text", "active learning annotation", "zero-shot classification", "prompting social science", "ai polling", "digital trace data", "digital traces", "web tracking data", "data donation", "computational methods", "social media data", "api social science", "data collection social media", "llm survey", "silicon sampling", "synthetic respondents", "llm agents social", "social simulation llm", "llm for social science", "generative agents society", "ai scientist social", "human behavior simulation"],
    # 14. Research Infrastructure, Teaching & General
    "data-repositories": ["dataverse", "harvard dataverse", "borealis", "dataverse.nl", "zenodo", "figshare", "datacite", "data repository", "data repositories", "research data management", "rdm", "research data", "fair data", "fair", "data archive", "data archives", "data citation", "doi minting", "data paper", "data papers", "metadata schema", "ddi", "data documentation initiative", "ddi codebook", "colectica", "nesstar", "ckan research", "invenio rdm", "dspace", "data deposit", "data publishing", "data sharing", "persistent identifiers", "pid", "ark identifiers", "handle system"],
    "annotation-curation": ["annotation", "annotation tool", "annotation tools", "annotation platform", "text annotation", "corpus annotation", "inception", "webanno", "catma", "brat", "doccano", "label studio", "prodigy", "recogito", "hypothesis", "hypothes.is", "transcription", "transcription tool", "crowdsourcing", "crowdsourcing platform", "zooniverse", "panoptes", "openrefine", "open refine", "data cleaning", "data wrangling", "data curation", "reconciliation", "deduplication", "record linkage", "entity resolution", "fuzzy matching", "qualitative data analysis", "qualitative coding", "qda", "qda software", "taguette", "qualcoder", "rqda", "nvivo alternative", "oral history", "oral-history", "interview transcription", "ohms", "named entity annotation", "annotation-tool", "qualitative-data-analysis", "qualitative research", "qualitative-research", "caqdas", "thematic analysis", "deduplicate records"],
    "tutorials-courses": ["tutorial", "tutorials", "course", "courses", "lesson", "lessons", "programming historian", "the programming historian", "teaching", "teaching materials", "syllabus", "syllabi", "workshop", "workshops", "textbook", "book", "handbook", "guide", "introduction to", "learn", "learning", "training", "exercises", "notebooks", "jupyter notebooks", "carpentries", "library carpentry", "data carpentry", "humanities data", "intro to digital humanities", "methods course", "quantitative methods course", "pols", "polisci course", "summer school", "bootcamp", "cheat sheet", "cheatsheet", "replication exercises", "syllabi political", "seminar", "lecture notes", "lectures", "course materials", "course-materials", "teaching-materials", "study notes", "minicourse", "mini-course", "class project", "textbook companion", "jupyter book", "learning resources", "课程", "教程", "讲义"],
    "awesome-directories": ["awesome", "awesome-list", "awesome list", "awesome-digital-humanities", "awesome digital humanities", "awesome-political-science", "awesome-polisci", "awesome-computational-social-science", "curated list", "list of resources", "resources list", "directory", "registry", "catalogue", "catalog", "tool directory", "tools directory", "dh tools", "toolkit list", "link collection", "bibliography", "reading list", "literature list", "dirt directory", "tapor", "ssh open marketplace", "marketplace"],
    "general-research": ["digital humanities", "digital-humanities", "humanities", "history", "historical", "political science", "political-science", "politics", "political", "social science", "social-science", "social sciences", "research", "research software", "research tool", "scholarly", "academic", "toolkit", "utilities", "analysis", "data analysis", "visualization", "dataset", "datasets", "r package", "python package", "stata module", "library"],
}

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_ASCII_ALNUM = frozenset("abcdefghijklmnopqrstuvwxyz0123456789")


def _build_subcategory_patterns() -> dict[str, list[tuple[str, re.Pattern[str]]]]:
    return {
        sub_id: [
            (kw, re.compile(rf"(?<![a-z0-9]){re.escape(kw.lower())}(?![a-z0-9])"))
            for kw in keywords
        ]
        for sub_id, keywords in SUBCATEGORY_RULES.items()
    }


def __getattr__(name: str) -> Any:
    if name == "SUBCATEGORY_PATTERNS":
        patterns = _build_subcategory_patterns()
        globals()["SUBCATEGORY_PATTERNS"] = patterns
        return patterns
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")

# Keywords that are only trusted as exact topics (too generic or homonymous for free-text matching)
TOPIC_ONLY_KEYWORDS = {
    # Broad words added in December 2026: evidence as a topic or in the name, not in passing prose
    "museum", "museums", "newspaper", "newspapers", "monuments", "constitution", "constitutional", "letter", "letters",
    "letters of", "letters from", "diary", "diaries", "volunteer", "volunteering", "participatory", "neighborhood", "311",
    "nuclear", "alliances", "revolution", "revolutions", "uprising", "riot", "strikes", "demonstrations", "activist",
    "validity", "indices", "index of", "likert", "scaling", "unfolding", "lineage", "ancestors", "surname", "surnames",
    "slavery", "plantation", "empires", "dynasties", "battles", "world history", "presidents", "governor", "mayor",
    "representative", "senator", "tribunal", "legal", "statute", "statutes", "regulatory", "public data", "public-data",
    "city data", "pac", "donors", "tender", "procurement", "taxation", "subsidy", "seminar", "lectures", "lecture notes",
    "class project", "country data", "oecd", "factbook", "burial", "artefact", "artefacts", "iron age", "scroll", "scrolls",
    "seals", "tally", "vote count", "biography", "biographies", "biographical", "journalism", "journalists", "censorship",
    "psychometrics", "casualties", "refugee", "bureaucracy", "constitution", "corruption", "anti-corruption", "foi",
    "digital government", "federal government", "government documents", "polling station", "voter education", "testimony",
    "political quiz", "political test", "democracies", "historical events", "historical figures", "historical dates",
    "historical date", "reign", "reigns", "chronological", "treatment effects", "causal effects", "fuzzy matching",
    "tei", "ead", "mods", "mets", "marc", "rda", "lido", "aat", "tgn", "ulan", "gnd", "viaf", "lod", "rdf",
    "pid", "fair", "rdm", "ddi", "ark", "dts", "evt", "mei", "ocr", "htr", "alto", "atom", "ils", "folio",
    "wax", "scalar", "hydra", "spotlight", "ei", "cap", "cmp", "ches", "dpi", "wgi", "psi", "osf", "rla",
    "cvr", "irv", "stv", "pap", "irt", "cfa", "sem", "ipf", "mrp", "ess", "gss", "evs", "wvs", "cses",
    "ces", "cces", "anes", "issp", "mids", "atop", "igo", "cinc", "upr", "icj", "gtd", "views", "cameo",
    "prio", "states", "polity", "consul", "polis", "311", "foi", "fec", "pacs", "cfr", "eli", "fixest",
    "did", "rdd", "synth", "cem", "ebal", "twfe", "tscs", "pcse", "stan", "brms", "jags", "mice", "amelia",
    "abm", "mesa", "sna", "siena", "css", "stm", "lda", "liwc", "edh", "whg", "orbis", "c14", "14c",
    "nara", "loc api", "dpla", "trove", "voc records", "coins", "pottery", "ceramics", "lithics",
    "letters", "correspondence", "speeches", "court", "courts", "law", "laws", "legal", "states",
    "democracy", "corruption", "integrity", "coalition", "coalitions", "elites", "leaders", "cabinet",
    "cabinets", "candidates", "representatives", "senators", "bills", "plenary", "amendments", "regulation",
    "regulations", "fiscal", "budgets", "tenders", "donations", "subsidies", "civic", "citizens",
    "constituents", "petition", "deliberation", "consultations", "matching", "replication", "reproducible",
    "reproducibility", "weighting", "rake", "scaling", "reliability", "blocking", "randomization", "ballot",
    "ballots", "polls", "turnout", "election", "elections", "electoral", "protest", "protests", "activism",
    "activists", "riots", "treaty", "treaties", "diplomacy", "sanctions", "alliances", "dyads", "insurgency",
    "terrorism", "fatalities", "ancestry", "kinship", "pedigree", "ledgers", "corpus", "corpora", "concordance",
    "metadata", "thesaurus", "cataloguing", "cataloging", "manuscript", "manuscripts", "inscription",
    "inscriptions", "charters", "watermarks", "timeline", "timelines", "spatiotemporal", "chronology",
    "annotation", "transcription", "crowdsourcing", "deduplication", "tutorial", "tutorials", "course",
    "courses", "lesson", "lessons", "teaching", "syllabus", "syllabi", "workshop", "workshops", "textbook",
    "book", "handbook", "guide", "introduction to", "learn", "learning", "training", "exercises", "notebooks",
    "bootcamp", "cheat sheet", "cheatsheet", "pols", "awesome", "directory", "registry", "catalogue",
    "catalog", "bibliography", "marketplace", "history", "historical", "humanities", "politics", "political",
    "research", "scholarly", "academic", "toolkit", "utilities", "analysis", "data analysis", "visualization",
    "dataset", "datasets", "library", "r package", "python package", "stata module", "networkx", "igraph",
    "gephi", "centrality", "community detection", "homophily", "bayesian", "time series", "time-series",
    "panel data", "fixed effects", "random effects", "missing data", "margins", "marginal effects",
    "network analysis", "topic model", "topic models", "topic modeling", "topic modelling", "linked data",
    "sparql", "skos", "xslt", "xquery", "knowledge graph", "knowledge graphs", "entity linking", "dbpedia",
    "wikipedia history", "event data", "early warning", "ushahidi", "trade data", "foreign aid", "geopolitics",
    "geopolitical", "credibility", "bot detection", "partisan", "partisanship", "populism", "polarization",
    "polarisation", "news articles", "news archive", "news scraping", "media analysis", "media monitoring",
    "tesseract", "layout analysis", "page segmentation", "image server", "image annotation", "deep zoom",
    "exhibit", "dspace", "eprints", "invenio", "koha", "blacklight", "samvera", "hyrax", "fedora commons",
    "collection management", "cdx", "memento", "archivebox", "fixity", "droid", "siegfried", "fido", "jhove",
    "emulation preservation", "geonames", "geoparsing", "geoparser", "census api", "tidycensus", "censusapi",
    "acs data", "us census", "uk census", "mosaic", "lifem", "napp", "familysearch", "gramps", "webtrees",
    "geneweb", "account books", "business history", "company archives", "julian day", "hijri", "edtf",
    "fuzzy dates", "uncertain dates", "periodo", "databank", "historical data", "historical datasets",
    "historical statistics", "nodegoat", "factoid", "fasti", "office holders", "officeholders", "romans",
    "wikibase", "factgrid", "triplestore", "readtext", "tidytext", "lexicoder", "conText", "framing detection",
    "frame detection", "stance detection", "speech data", "speech corpus", "europarl", "data journalism",
    "public sphere", "agenda setting", "4cat", "twarc", "minet", "facepager", "crowdtangle", "infodemic",
    "fact check", "claimreview", "newsguard", "dime", "pscl", "emirt", "idealstan", "openstates", "govtrack",
    "govinfo", "mysociety", "theyworkforyou", "votewatch", "howtheyvote", "parlgov", "partyfacts", "v-party",
    "archigos", "everypolitician", "bioguide", "rulers", "monarchs", "regnal", "pacer", "oyez", "scdb", "echr",
    "hudoc", "cjeu", "curia", "judgments", "judges", "haven", "sjlabelled", "codebook", "labelled data",
    "srvyr", "survey package", "anesrake", "weightit", "cjoint", "cregg", "amce", "vignettes", "otree",
    "psychopy", "jspsych", "lab.js", "labjs", "pavlovia", "gorilla", "prolific", "mturk", "capi", "cati",
    "cawi", "blaise", "redcap", "lavaan", "mokken", "basicspace", "cronbach", "measurement error",
    "peacesciencer", "aiddata", "sipri", "petrarch", "pliers", "polecat", "plover", "eventdata", "navco",
    "occupy", "frus", "unsc", "un documents", "embassies", "consulates", "summits", "state visits",
    "countrycode", "iso3", "gw codes", "cow codes", "qog", "wdi", "wbstats", "unvotes", "pwt", "decentralization",
    "federalism", "institutions", "bicameralism", "presidentialism", "parliamentarism", "veto players",
    "rule of law", "press freedom", "civil society", "civic space", "spid", "oxcgrt", "rulemaking",
    "think tanks", "white papers", "catala", "openfisca", "lexml", "lexglue", "legalbench", "eyecite",
    "gesetze", "bundesrecht", "ckan", "dkan", "socrata", "opendatasoft", "udata", "data.gov", "sdmx", "pxweb",
    "eurostat", "official statistics", "opensecrets", "followthemoney", "muckrock", "alaveteli", "whatdotheyknow",
    "super pacs", "loomio", "sortition", "decidim", "liquidfeedback", "open311", "fixmystreet", "town hall",
    "ocds", "openspending", "usaspending", "contracts finder", "rdrobust", "rddensity", "synthdid", "augsynth",
    "gsynth", "matchit", "sensemakr", "estimatr", "ri2", "csdid", "honestdid", "zelig", "clarify", "interflex",
    "stargazer", "modelsummary", "texreg", "estout", "esttab", "outreg2", "rstan", "rstanarm", "netlogo",
    "repast", "schelling", "axelrod", "statnet", "ergm", "rsiena", "relevent", "goldfish", "visone", "ucinet",
    "pajek", "osfr", "code ocean", "rrtools", "renv", "packrat", "colectica", "nesstar", "inception",
    "webanno", "catma", "brat", "doccano", "label studio", "prodigy", "recogito", "hypothesis", "zooniverse",
    "panoptes", "taguette", "qualcoder", "rqda", "ohms", "programming historian", "carpentries", "tapor",
}


def _build_subcategory_index(
    rules: dict[str, list[str]],
    topic_only: set[str] | frozenset[str],
    *,
    lowercase_patterns: bool,
) -> tuple[
    dict[str, list[tuple[int, str, str, int, int, bool, bool]]],
    list[tuple[int, str, re.Pattern[str], bool]],
    list[tuple[int, str, re.Pattern[str], bool]],
    dict[str, list[tuple[int, str]]],
]:
    """Build first-token inverted index, ASCII/non-ASCII fallback lists, and O(1) topic map."""
    token_index: dict[str, list[tuple[int, str, str, int, int, bool, bool]]] = {}
    ascii_fallback_entries: list[tuple[int, str, re.Pattern[str], bool]] = []
    non_ascii_fallback_entries: list[tuple[int, str, re.Pattern[str], bool]] = []
    topic_to_entries: dict[str, list[tuple[int, str]]] = {}

    entry_id = 0
    for sub_id, keywords in rules.items():
        for kw in keywords:
            pat_kw = kw.lower() if lowercase_patterns else kw
            is_topic_only = kw in topic_only
            if kw == kw.lower():
                topic_to_entries.setdefault(kw, []).append((entry_id, sub_id))

            m = _TOKEN_RE.search(pat_kw)
            if m is None:
                pat = re.compile(rf"(?<![a-z0-9]){re.escape(pat_kw)}(?![a-z0-9])")
                entry = (entry_id, sub_id, pat, is_topic_only)
                if pat_kw.isascii():
                    ascii_fallback_entries.append(entry)
                else:
                    non_ascii_fallback_entries.append(entry)
            else:
                first_token = m.group(0)
                token_offset = m.start()
                kw_len = len(pat_kw)
                is_single_token = token_offset == 0 and len(first_token) == kw_len
                token_index.setdefault(first_token, []).append(
                    (entry_id, sub_id, pat_kw, token_offset, kw_len, is_topic_only, is_single_token)
                )
            entry_id += 1

    return token_index, ascii_fallback_entries, non_ascii_fallback_entries, topic_to_entries


(
    _SUBCATEGORY_TOKEN_INDEX,
    _SUBCATEGORY_ASCII_FALLBACK_ENTRIES,
    _SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES,
    _TOPIC_TO_ENTRIES,
) = _build_subcategory_index(
    SUBCATEGORY_RULES, TOPIC_ONLY_KEYWORDS, lowercase_patterns=True
)
_SUBCATEGORY_FALLBACK_ENTRIES = (
    _SUBCATEGORY_ASCII_FALLBACK_ENTRIES + _SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES
)


def _scan_field(
    text: str,
    matched: set[int],
    sub_scores: dict[str, float],
    weight: float,
    *,
    allow_topic_only: bool = False,
    topic_only_weight: float = 0.0,
) -> None:
    if not text:
        return
    token_index = _SUBCATEGORY_TOKEN_INDEX
    ascii_alnum = _ASCII_ALNUM
    text_len = len(text)
    for m in _TOKEN_RE.finditer(text):
        candidates = token_index.get(m.group(0))
        if not candidates:
            continue
        tok_start = m.start()
        for entry_id, sub_id, kw_pat, token_offset, kw_len, is_topic_only, is_single_token in candidates:
            if entry_id in matched:
                continue
            if is_topic_only and not allow_topic_only:
                continue
            if not is_single_token:
                start = tok_start - token_offset
                end = start + kw_len
                if start < 0 or end > text_len:
                    continue
                if text[start:end] != kw_pat:
                    continue
                if start > 0 and text[start - 1] in ascii_alnum:
                    continue
                if end < text_len and text[end] in ascii_alnum:
                    continue
            matched.add(entry_id)
            pts = topic_only_weight if is_topic_only else weight
            sub_scores[sub_id] = sub_scores.get(sub_id, 0.0) + pts

    if _SUBCATEGORY_ASCII_FALLBACK_ENTRIES:
        for entry_id, sub_id, pat, is_topic_only in _SUBCATEGORY_ASCII_FALLBACK_ENTRIES:
            if entry_id in matched:
                continue
            if is_topic_only and not allow_topic_only:
                continue
            if pat.search(text):
                matched.add(entry_id)
                pts = topic_only_weight if is_topic_only else weight
                sub_scores[sub_id] = sub_scores.get(sub_id, 0.0) + pts

    if _SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES and not text.isascii():
        for entry_id, sub_id, pat, is_topic_only in _SUBCATEGORY_NON_ASCII_FALLBACK_ENTRIES:
            if entry_id in matched:
                continue
            if is_topic_only and not allow_topic_only:
                continue
            if pat.search(text):
                matched.add(entry_id)
                pts = topic_only_weight if is_topic_only else weight
                sub_scores[sub_id] = sub_scores.get(sub_id, 0.0) + pts


def _score_subcategories(
    topic_set: set[str],
    name_text: str,
    desc: str,
    query_hints: str,
    readme: str,
) -> dict[str, float]:
    matched: set[int] = set()
    sub_scores: dict[str, float] = {}
    topic_to_entries = _TOPIC_TO_ENTRIES

    for t in topic_set:
        entries = topic_to_entries.get(t)
        if entries:
            for entry_id, sub_id in entries:
                if entry_id not in matched:
                    matched.add(entry_id)
                    sub_scores[sub_id] = sub_scores.get(sub_id, 0.0) + 5.0

    _scan_field(name_text, matched, sub_scores, 4.0, allow_topic_only=True, topic_only_weight=2.0)
    _scan_field(desc, matched, sub_scores, 3.0)
    _scan_field(query_hints, matched, sub_scores, 3.0)
    _scan_field(readme, matched, sub_scores, 1.5)

    for sub_id in list(sub_scores):
        if sub_id in GENERIC_SUBCATEGORIES:
            sub_scores[sub_id] *= 0.4

    return sub_scores

_FALLBACK_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("elections-voting", re.compile(r"(?<![a-z0-9])(elections?|electoral|voters?|ballots?|redistricting|gerrymander\w*)(?![a-z0-9])")),
    ("legislatures-parties", re.compile(r"(?<![a-z0-9])(parliament\w*|legislat\w*|congress\w*|senat\w*|political part\w*|politicians?|manifestos?)(?![a-z0-9])")),
    ("conflict-ir", re.compile(r"(?<![a-z0-9])(conflicts?|wars?|violence|terroris\w*|international relations|diploma\w*|treat(?:y|ies)|protests?)(?![a-z0-9])")),
    ("public-opinion", re.compile(r"(?<![a-z0-9])(surveys?|public opinion|opinion polls?|questionnaires?|respondents?)(?![a-z0-9])")),
    ("comparative-governance", re.compile(r"(?<![a-z0-9])(democra\w*|autocra\w*|regimes?|corruption|governance|constitution\w*)(?![a-z0-9])")),
    ("policy-law-government", re.compile(r"(?<![a-z0-9])(polic(?:y|ies)|laws?|legal|government\w*|civic|budgets?|procurement)(?![a-z0-9])")),
    ("political-text", re.compile(r"(?<![a-z0-9])(political (?:texts?|speech\w*|discourse|communication)|news|media|propaganda|misinformation|disinformation)(?![a-z0-9])")),
    ("archives-heritage", re.compile(r"(?<![a-z0-9])(archiv\w*|museums?|librar(?:y|ies)|heritage|collections?|preservation)(?![a-z0-9])")),
    ("texts-editions", re.compile(r"(?<![a-z0-9])(texts?|editions?|manuscripts?|ocr|transcriptions?|philolog\w*|corpus|corpora)(?![a-z0-9])")),
    ("spatial-history", re.compile(r"(?<![a-z0-9])(maps?|gis|spatial|gazetteers?|archaeolog\w*|geograph\w*|places?)(?![a-z0-9])")),
    ("quantitative-history", re.compile(r"(?<![a-z0-9])(census\w*|demograph\w*|genealog\w*|economic history|prices|wages|calendars?|chronolog\w*)(?![a-z0-9])")),
    ("networks-prosopography", re.compile(r"(?<![a-z0-9])(prosopograph\w*|networks?|letters|correspondence|biograph\w*|persons?)(?![a-z0-9])")),
    ("methods-css", re.compile(r"(?<![a-z0-9])(causal|regression|statistic\w*|simulation|agent-based|estimat\w*|models?)(?![a-z0-9])")),
]


# arXiv categories (kept as "arxiv-<cat>" pseudo-topics on records found via paper abstracts)
ARXIV_SUBCATEGORY: dict[str, str] = {
    "cs.dl": "data-repositories",
    "cs.cy": "ai-for-social-science",
    "cs.si": "social-network-analysis",
    "cs.gt": "electoral-systems",
    "cs.ma": "agent-based-simulation",
    "physics.soc-ph": "agent-based-simulation",
    "econ.gn": "economic-history",
    "stat.ap": "statistical-models",
    "cs.cl": "historical-nlp",
}


def arxiv_topic(category: str) -> str:
    cat = category.strip().lower()
    return "arxiv-" + cat.replace(".", "-")


_ARXIV_TOPIC_TO_SUB = {arxiv_topic(k): v for k, v in ARXIV_SUBCATEGORY.items()}


# When no keyword fires, a domain host or registry says more than the generic fallback does
_PLATFORM_PRIORS: list[tuple[str, tuple[str, str]]] = [
    ("dataverse:", ("methods-css", "replication-reproducibility")),
    ("proghist:", ("infrastructure-education", "tutorials-courses")),
    ("ssc:", ("methods-css", "statistical-models")),
    ("sshoc:", ("infrastructure-education", "general-research")),
    ("cran:", ("methods-css", "statistical-models")),
    ("tei-c/", ("texts-editions", "scholarly-editions")),
    ("teic/", ("texts-editions", "scholarly-editions")),
    ("iiif/", ("archives-heritage", "iiif-imaging")),
    ("projectmirador/", ("archives-heritage", "iiif-imaging")),
    ("omeka/", ("archives-heritage", "collections-platforms")),
    ("archivesspace/", ("archives-heritage", "archival-metadata")),
    ("artefactual/", ("archives-heritage", "digital-preservation")),
    ("webrecorder/", ("archives-heritage", "web-archiving")),
    ("iipc/", ("archives-heritage", "web-archiving")),
    ("ocr-d/", ("texts-editions", "ocr-htr")),
    ("openstates/", ("legislatures-parties", "legislative-data")),
    ("unitedstates/", ("legislatures-parties", "legislative-data")),
    ("openelections/", ("elections-voting", "election-results")),
    ("mggg/", ("elections-voting", "redistricting")),
    ("decidim/", ("policy-law-government", "civic-participation")),
    ("consuldemocracy/", ("policy-law-government", "civic-participation")),
    ("mysociety/", ("policy-law-government", "civic-participation")),
    ("codeforamerica/", ("policy-law-government", "civic-participation")),
    ("ckan/", ("policy-law-government", "open-government-data")),
    ("vdeminstitute/", ("comparative-governance", "democracy-indices")),
    ("programminghistorian/", ("infrastructure-education", "tutorials-courses")),
    ("archiveteam/", ("archives-heritage", "web-archiving")),
    ("internetarchive/", ("archives-heritage", "web-archiving")),
    ("harvard-lil/", ("archives-heritage", "web-archiving")),
    ("docnow/", ("archives-heritage", "web-archiving")),
    ("opencivicdata/", ("legislatures-parties", "legislative-data")),
    ("congress-gov/", ("legislatures-parties", "legislative-data")),
    ("usgpo/", ("policy-law-government", "open-government-data")),
    ("gsa/", ("policy-law-government", "open-government-data")),
    ("datagovuk/", ("policy-law-government", "open-government-data")),
    ("freelawproject/", ("legislatures-parties", "courts-judicial")),
    ("fecgov/", ("policy-law-government", "money-in-politics")),
    ("electionguard/", ("elections-voting", "election-administration")),
    ("votingworks/", ("elections-voting", "election-administration")),
    ("democracyworks/", ("elections-voting", "election-administration")),
    ("alarm-redist/", ("elections-voting", "redistricting")),
    ("planscore/", ("elections-voting", "redistricting")),
    ("cltk/", ("texts-editions", "historical-nlp")),
    ("openiti/", ("texts-editions", "historical-corpora")),
    ("perseusdl/", ("texts-editions", "historical-corpora")),
    ("opengreekandlatin/", ("texts-editions", "historical-corpora")),
    ("cbeta-org/", ("texts-editions", "historical-corpora")),
    ("kanripo/", ("texts-editions", "historical-corpora")),
    ("acdh-oeaw/", ("texts-editions", "scholarly-editions")),
    ("pelagios/", ("spatial-history", "gazetteers-placenames")),
    ("allmaps/", ("spatial-history", "historical-maps")),
    ("gramps-project/", ("quantitative-history", "genealogy-records")),
    ("familysearch/", ("quantitative-history", "genealogy-records")),
    ("ipums/", ("quantitative-history", "census-demography")),
    ("kosukeimai/", ("methods-css", "causal-inference")),
    ("iqss/", ("methods-css", "statistical-models")),
    ("ropengov/", ("policy-law-government", "open-government-data")),
]


def _platform_prior(full_name: str, url: str) -> tuple[str, str] | None:
    for prefix, prior in _PLATFORM_PRIORS:
        if full_name.startswith(prefix):
            return prior
    host = _url_host(url)
    if host and host in TRUSTED_DOMAIN_HOSTS:
        return ("infrastructure-education", "general-research")
    return None


def classify_repo(
    repo: dict[str, Any],
    signals: set[str],
    seed_entry: dict[str, Any] | None = None,
) -> tuple[str, list[str], list[str], bool]:
    """
    Assign (primary_domain, domains_list, subcategories_list, is_awesome_list).
    """
    full_name = (repo.get("full_name") or "").lower()
    desc = (repo.get("description") or "").lower()
    topics = [t.lower() for t in (repo.get("topics") or [])]
    topic_set = set(topics)
    readme = (repo.get("readme_snippet") or "").lower()
    query_hints = " ".join(s for s in signals if ":" in s).lower()

    text = f"{full_name} {desc} {' '.join(topics)} {readme} {query_hints}"

    if seed_entry:
        doms = [d for d in (seed_entry.get("domains") or []) if d in DOMAIN_INDEX]
        subs = [s for s in (seed_entry.get("subcategories") or []) if s in SUBCATEGORY_INDEX]
        if doms:
            is_awesome = "awesome" in full_name or "awesome-directories" in subs
            return doms[0], doms[:3], subs[:4], is_awesome

    # Names split on separators so "awesome-dh" and "tei_publisher" match word-wise
    name_text = re.sub(r"[/_.:]", " ", full_name)

    sub_scores = _score_subcategories(topic_set, name_text, desc, query_hints, readme)

    for t in topic_set:
        hint_sub = _ARXIV_TOPIC_TO_SUB.get(t)
        if hint_sub:
            sub_scores[hint_sub] = sub_scores.get(hint_sub, 0) + (1.2 if hint_sub in GENERIC_SUBCATEGORIES else 3.0)

    dom_scores: dict[str, float] = {}
    for sub_id, pts in sub_scores.items():
        dom_id = SUBCATEGORY_LIST[SUBCATEGORY_INDEX[sub_id]]["domain_id"]
        dom_scores[dom_id] = dom_scores.get(dom_id, 0) + pts

    # Generic-only matches defer to a domain-specific fallback pattern when one fires
    only_generic = bool(sub_scores) and set(sub_scores) <= GENERIC_SUBCATEGORIES
    if not dom_scores or only_generic:
        for dom_id, pat in _FALLBACK_PATTERNS:
            if pat.search(text):
                dom_scores[dom_id] = dom_scores.get(dom_id, 0) + 2.5
                break
        prior = _platform_prior(full_name, str(repo.get("url") or ""))
        if prior and prior[1] not in GENERIC_SUBCATEGORIES and not set(sub_scores) - GENERIC_SUBCATEGORIES:
            dom_scores[prior[0]] = dom_scores.get(prior[0], 0) + 3.0
            sub_scores[prior[1]] = sub_scores.get(prior[1], 0) + 3.0
        if not dom_scores:
            dom_id, sub_id = prior or (FALLBACK_DOMAIN, FALLBACK_SUBCATEGORY)
            dom_scores[dom_id] = 1
            sub_scores[sub_id] = 1

    sorted_doms = sorted(dom_scores.items(), key=lambda kv: (-kv[1], kv[0]))
    sorted_subs = sorted(sub_scores.items(), key=lambda kv: (-kv[1], kv[0]))

    # Keep secondary domains only when they carry real weight relative to the primary
    top_score = sorted_doms[0][1]
    domains_out = [d for d, s in sorted_doms[:3] if s >= max(2.0, top_score * 0.34)] or [sorted_doms[0][0]]
    primary_dom = domains_out[0]
    subs_out = [s for s, _ in sorted_subs if SUBCATEGORY_LIST[SUBCATEGORY_INDEX[s]]["domain_id"] in domains_out][:4]

    is_awesome = "awesome" in full_name or "awesome-directories" in subs_out or (
        "awesome" in desc and ("curated" in desc or "list" in desc or "resources" in desc)
    )
    if is_awesome and "infrastructure-education" not in domains_out:
        domains_out = (domains_out + ["infrastructure-education"])[:3]
        if "awesome-directories" not in subs_out:
            subs_out = (subs_out + ["awesome-directories"])[:4]

    return primary_dom, domains_out, subs_out, is_awesome




# Platforms whose `stars` field holds citation counts rather than stars or likes
CITATION_PLATFORMS = {"journals"}


def compute_quality_and_flags(
    repo: dict[str, Any],
    relevance_score: int,
    pushed_days_ago: int,
    created_days_ago: int,
    signals: set[str],
    is_awesome: bool,
) -> tuple[float, int]:
    """
    Return (quality_score, flags_bitmask).
    flags_bitmask:
      bit 0 (1): archived
      bit 1 (2): is_new (created <= 14d OR newly discovered in weekly sync)
      bit 2 (4): is_niche_gem (stars < 60, active <= 365d or released, relevance >= 35)
      bit 3 (8): peer-reviewed (JOSS / data or software paper indexed in OpenAlex, or curated flag)
      bit 4 (16): is_awesome_list
      bit 5 (32): is_non_github (platform != "github")
    """
    platform = normalize_platform(repo.get("platform") or "github")
    norm_signals = {ns for s in signals if (ns := normalize_source(s))}
    stars = int(repo.get("stars") or 0)
    downloads = int(repo.get("downloads") or 0)
    archived = bool(repo.get("is_archived"))
    has_release = bool(repo.get("release_tag"))
    has_license = bool(repo.get("license"))
    has_desc = len((repo.get("description") or "").strip()) >= 15
    is_seed = "seed" in norm_signals

    # Normalized multi-platform impact score (0..45)
    if platform == "github":
        impact_pts = min(45.0, math.log10(stars + 1) * 13.5)
    elif platform in ("gitlab", "sourceforge"):
        star_sig = math.log10(stars + 1) * 15.0
        dl_sig = math.log10(downloads + 1) * 7.5 if downloads > 0 else 0.0
        seed_floor = 26.0 if is_seed else 0.0
        impact_pts = min(45.0, max(star_sig, dl_sig, seed_floor))
    elif platform == "huggingface":
        like_sig = math.log10(stars + 1) * 16.0
        dl_sig = math.log10(downloads + 1) * 8.0 if downloads > 0 else 0.0
        bonus = 4.0 if (stars > 0 and downloads > 0) else 0.0
        impact_pts = min(45.0, max(like_sig, dl_sig) + bonus)
    elif platform in ("cran", "packages", "stata"):
        star_sig = math.log10(stars + 1) * 13.5
        dl_sig = math.log10(downloads + 1) * 7.2 if downloads > 0 else 0.0
        # CRAN packages pass automated checks and a manual submission review
        base = 18.0 if platform == "cran" else 14.0
        curated_floor = 28.0 if is_seed else (16.0 if (stars == 0 and downloads == 0) else base)
        impact_pts = min(45.0, max(star_sig, dl_sig, curated_floor))
    elif platform in CITATION_PLATFORMS:
        # stars holds citation counts (OpenAlex cited_by_count)
        curated_floor = 28.0 if is_seed else 12.0
        impact_pts = min(45.0, max(curated_floor, math.log10(stars + 1) * 15.0 + 8.0))
    else:
        # registries, dataverse, zenodo, lessons, academic-web
        if is_seed:
            curated_floor = 28.0
        elif platform == "academic-web":
            curated_floor = 20.0
        elif platform in ("registries", "lessons"):
            curated_floor = 18.0
        else:
            curated_floor = 16.0
        star_dl = max(
            math.log10(stars + 1) * 14.0,
            math.log10(downloads + 1) * 7.5 if downloads > 0 else 0.0,
        )
        impact_pts = min(45.0, max(curated_floor, star_dl))

    if pushed_days_ago >= 9999 and platform != "github":
        recency_pts = 10.0 if (is_seed or platform in ("academic-web", "journals", "registries", "lessons", "cran")) else 6.0
    else:
        recency_pts = max(0.0, 22.0 * math.exp(-pushed_days_ago / 365.0))

    hygiene_pts = (8.0 if has_release else 0.0) + (6.0 if has_license else 0.0) + (6.0 if has_desc else 0.0)
    provenance_pts = min(13.0, relevance_score / 10.0)
    archive_penalty = 18.0 if archived else 0.0

    quality = round(min(100.0, max(1.0, impact_pts + recency_pts + hygiene_pts + provenance_pts - archive_penalty)), 1)

    is_non_github = platform != "github"
    fresh_activity = (pushed_days_ago <= 365 or has_release) if is_non_github else (pushed_days_ago <= 180)
    is_new = not archived and (created_days_ago <= 30 or (bool(repo.get("newly_discovered")) and fresh_activity))
    if not is_non_github:
        is_niche_gem = (
            not archived
            and stars < 60
            and (pushed_days_ago <= 365 or has_release)
            and (relevance_score >= 35 or is_seed or bool(norm_signals & {"joss", "org", "arxiv"}))
        )
    else:
        is_niche_gem = (
            not archived
            and stars < 60
            and downloads < 50_000
            and platform not in CITATION_PLATFORMS
            and (
                pushed_days_ago <= 540
                or has_release
                or is_seed
                or platform in ("zenodo", "dataverse", "cran", "stata", "registries", "lessons")
            )
            and (relevance_score >= 35 or is_seed)
        )

    is_peer = bool(norm_signals & {"joss", "openalex"}) or bool(repo.get("is_peer_reviewed"))

    flags = 0
    if archived:
        flags |= 1
    if is_new:
        flags |= 2
    if is_niche_gem:
        flags |= 4
    if is_peer:
        flags |= 8
    if is_awesome:
        flags |= 16
    if is_non_github:
        flags |= 32

    return quality, flags


def weekly_new_score(repo: dict[str, Any], now: datetime | None = None) -> float:
    """Recency-weighted ranking score for weekly new_repos.

    Prioritizes recently created and recently pushed repositories with strong
    quality scores over older high-star backfill entries.
    """
    created_raw = repo.get("created_date") or repo.get("created_at")
    created_days = days_since(str(created_raw) if created_raw else None, now)
    pushed_raw = repo.get("pushed_days")
    pushed_days = max(0, int(pushed_raw)) if pushed_raw is not None else 9999
    quality = float(repo.get("quality") or 0.0)

    creation_pts = 40.0 * math.exp(-created_days / 60.0) if created_days < 9999 else 0.0
    push_pts = 25.0 * math.exp(-pushed_days / 45.0) if pushed_days < 9999 else 0.0
    quality_pts = 0.5 * quality
    return round(creation_pts + push_pts + quality_pts, 4)


def weekly_new_sort_key(repo: dict[str, Any], now: datetime | None = None) -> tuple[float, int, float, str]:
    pushed_raw = repo.get("pushed_days")
    pushed_days = max(0, int(pushed_raw)) if pushed_raw is not None else 9999
    quality = float(repo.get("quality") or 0.0)
    return (-weekly_new_score(repo, now), pushed_days, -quality, str(repo.get("full_name") or "").lower())


def days_since(iso_ts: str | None, now: datetime | None = None) -> int:
    if not iso_ts:
        return 9999
    now = now or datetime.now(timezone.utc)
    try:
        raw = iso_ts.strip()
        if len(raw) == 10 and raw[4] == "-" and raw[7] == "-":
            dt = datetime.fromisoformat(raw).replace(tzinfo=timezone.utc)
        else:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
        return max(0, (now - dt).days)
    except Exception:
        return 9999


# Back-compat aliases for callers written against the biology port
score_biology_relevance = score_relevance
MEGA_NON_BIO_ORGS = MEGA_NON_DOMAIN_ORGS


# Calibrated after the first full crawl: broad topics that pulled in finance, VPN, security and app repos.
STRICT_DOMAIN_TOPICS -= {"geopolitics", "historical-data", "wayback-machine", "country-codes", "civic-tech", "fact-checking", "factchecking", "archival", "family-history", "digital-library"}
