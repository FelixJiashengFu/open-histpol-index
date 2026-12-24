import { t } from '../i18n/translations';
import type { LoadedCatalog } from './loadCatalog';
import type { Lang, RepoRecord } from '../types/catalog';

export interface BilingualDesc {
  zh: string;
  en: string;
  hasCuratedZh: boolean;
  originalIsZh: boolean;
}

export interface DisplayDescriptionLine {
  text: string;
  tag: string | null;
  isSynthetic: boolean;
}

export interface DisplayDescription {
  primary: DisplayDescriptionLine | null;
  secondary: DisplayDescriptionLine | null;
}

const CJK_RE = /[\u4e00-\u9fff]/;

// History & political-science glossary, ordered roughly by specificity, for Chinese phrase enrichment
const DOMAIN_GLOSSARY: [RegExp, string][] = [
  [/\btei\b|\bscholarly edition|\bdigital edition|\bcritical edition|\bcollation/i, 'TEI 编码与数字学术编辑'],
  [/\bhandwrit|\bhtr\b|\bocr\b|\boptical character|\blayout analysis/i, '历史文献 OCR 与手写识别'],
  [/\bmanuscript|\bpalaeograph|\bpaleograph|\bepigraph|\binscription|\bpapyr/i, '写本、铭文与古文字研究'],
  [/\bstylometr|\bauthorship|\btext reuse|\bintertextual/i, '文体计量与文本复用检测'],
  [/\bnamed entit|\bner\b|\bentity linking|\bhistorical language|\blemmati/i, '历史语言处理与命名实体识别'],
  [/\biiif\b|\bimage viewer|\bdeep zoom|\bdigiti[sz]ation/i, 'IIIF 图像与数字化馆藏'],
  [/\barchiv|\brecords management|\bfinding aid|\bead\b|\bdigital preservation/i, '档案管理与数字保存'],
  [/\bweb archiv|\bwarc\b|\bwayback|\bcrawler/i, '网页存档与采集'],
  [/\bmuseum|\bcultural heritage|\bglam\b|\bcollection management|\blibrar/i, '文化遗产与馆藏平台'],
  [/\bnewspaper|\bperiodical/i, '历史报刊数字化'],
  [/\bhistorical map|\bgeoreferenc|\bgazetteer|\bplace ?name|\btoponym|\bhistorical gis|\bboundar/i, '历史地理、地名与边界'],
  [/\barchaeolog|\bradiocarbon|\bexcavation/i, '考古数据分析'],
  [/\btimeline|\bchronolog|\bcalendar/i, '时间线与历法换算'],
  [/\bcensus|\bdemograph|\bpopulation regist|\bmicrodata/i, '人口普查与历史人口'],
  [/\bgenealog|\bgedcom|\bfamily tree|\brecord linkage/i, '家谱与记录链接'],
  [/\beconomic history|\bcliometric|\bhistorical (prices|wages|gdp)/i, '经济史与计量史学'],
  [/\bprosopograph|\bbiographical|\bcorrespondence|\bletters\b/i, '人物传记与书信网络'],
  [/\blinked (open )?data|\bknowledge graph|\brdf\b|\bsparql|\bontolog|\bwikidata/i, '关联数据与知识图谱'],
  [/\bnetwork analysis|\bsocial network|\bgraph analysis/i, '网络分析'],
  [/\btext as data|\btext-as-data|\btopic model|\bsentiment|\bscaling text|\bwordfish|\bwordscores/i, '定量文本分析'],
  [/\bparliament|\bhansard|\blegislat|\bcongress|\bbill(s)?\b|\broll[- ]call|\bideal point/i, '议会、立法与表决数据'],
  [/\belection|\belectoral|\bballot|\bvoter|\bvoting|\bpolling|\bredistrict|\bgerrymander/i, '选举、投票与选区数据'],
  [/\bpart(y|ies)\b|\bmanifesto|\bcandidate/i, '政党与候选人'],
  [/\bcourt|\bjudicial|\bjudge|\bcase law|\blegal|\blaw\b|\bstatute/i, '法律文本与司法数据'],
  [/\bsurvey|\bpublic opinion|\bquestionnaire|\bconjoint|\bpoststratif|\bmrp\b/i, '调查与民意数据'],
  [/\bconflict|\bviolence|\bwar\b|\bprotest|\bevent data|\bterror/i, '冲突、抗议与事件数据'],
  [/\binternational relations|\bdiploma|\btreat(y|ies)|\balliance|\bforeign policy|\bsanction/i, '国际关系与外交'],
  [/\bdemocra|\bregime|\bautocra|\bgovernance|\bcorruption|\bconstitution|\binstitution/i, '民主、制度与治理'],
  [/\bpolicy|\bagenda|\bbudget|\bspending|\bprocurement|\bpublic finance/i, '公共政策与财政'],
  [/\bopen government|\bopen data|\bcivic|\bparticipat|\bpetition|\btransparen/i, '开放政府与公民参与'],
  [/\bcampaign finance|\blobbying|\bdonation|\bcontribution/i, '竞选资金与游说'],
  [/\bmisinformation|\bdisinformation|\bfact[- ]check|\bpropaganda|\bsocial media|\btwitter|\bnews/i, '政治传播与媒体分析'],
  [/\bcausal|\bdifference[- ]in[- ]differences|\bsynthetic control|\bregression discontinuity|\bmatching|\bpropensity/i, '因果推断方法'],
  [/\bagent[- ]based|\bsimulation|\bgame theory/i, '主体建模与仿真'],
  [/\breplicat|\breproducib/i, '复现与可重复研究'],
  [/\bannotat|\btranscription|\bcrowdsourc/i, '标注、转写与众包'],
  [/\bvisuali[sz]|\bdashboard|\bmap(s|ping)?\b|\bplot/i, '数据可视化'],
  [/\bdeep learning|\bneural network|\bmachine learning|\btransformer|\blanguage model|\bllm/i, '人文社科数据的机器学习'],
  [/\bawesome\b|\bcurated list|\bcollection of/i, '精选开源资源导航'],
  [/\bdataset|\bbenchmark|\bcorpus\b|\bcorpora|\bdatabase/i, '数据集与语料库'],
];

function detectToolKindZh(text: string, isAwesome: boolean): string {
  if (isAwesome) return '精选开源资源导航清单';
  if (/\b(dataset|benchmark|corpus)\b/i.test(text)) return '开源数据集与评测基准';
  if (/\b(model|weights|checkpoint|pretrained|llm|transformer)\b/i.test(text)) return '预训练模型与 AI 推理工具';
  if (/\b(desktop|gui|app|workbench|interface|studio|editor|viewer)\b/i.test(text)) return '交互式桌面/网页应用工具';
  if (/\b(web|browser|react|vue|canvas|webgl|space)\b/i.test(text)) return '网页交互工具与在线应用';
  if (/\b(parser|converter|reader|writer|format|extractor|import|export)\b/i.test(text)) return '数据格式解析与转换工具';
  if (/\b(workflow|pipeline|automation|scraper|scrapers|crawler)\b/i.test(text)) return '数据采集与分析流程';
  if (/\b(plugin|extension|add-on|addon|node)\b/i.test(text)) return '扩展插件与生态组件';
  if (/\b(simulator|simulation|solver|engine)\b/i.test(text)) return '数值计算与仿真引擎';
  return '开源软件与工具库';
}

function getPlatformContextZh(repo: RepoRecord): string {
  switch (repo.platformId) {
    case 'gitlab':
      return '托管于 GitLab 的';
    case 'cran':
      return 'R 语言 (CRAN/R-universe) 生态的';
    case 'packages':
      return 'PyPI/npm 等软件包生态的';
    case 'stata':
      return 'Stata (SSC) 生态的';
    case 'registries':
      return 'SSH Open Marketplace / RSD 科研目录收录的';
    case 'dataverse':
      return 'Dataverse 数据仓库发布的';
    case 'zenodo':
      return '归档于 Zenodo (带 DOI) 的';
    case 'huggingface':
      return '发布在 Hugging Face 的';
    case 'journals':
      return '人文社科数据期刊发表的';
    case 'lessons':
      return 'Programming Historian 同行评审教程：';
    case 'sourceforge':
      return 'SourceForge 经典开源';
    case 'academic-web':
      return '研究机构官方发布的';
    default:
      return repo.language && repo.language !== 'Other' ? `基于 ${repo.language} 的` : '';
  }
}

const cacheByCatalog = new WeakMap<LoadedCatalog, Map<number, BilingualDesc>>();

export function getBilingualDescription(
  repo: RepoRecord,
  catalog: LoadedCatalog,
  curatedZh?: Record<string, string>
): BilingualDesc {
  let map = cacheByCatalog.get(catalog);
  if (!map) {
    map = new Map<number, BilingualDesc>();
    cacheByCatalog.set(catalog, map);
  }
  const hit = map.get(repo.id);
  if (hit) return hit;

  const curated = curatedZh?.[repo.fullNameLower];
  const rawDesc = repo.desc.trim();

  if (curated) {
    const res: BilingualDesc = {
      zh: curated,
      en: rawDesc,
      hasCuratedZh: true,
      originalIsZh: false,
    };
    map.set(repo.id, res);
    return res;
  }

  if (rawDesc && CJK_RE.test(rawDesc)) {
    const res: BilingualDesc = {
      zh: rawDesc,
      en: '',
      hasCuratedZh: false,
      originalIsZh: true,
    };
    map.set(repo.id, res);
    return res;
  }

  // Synthesize crisp scholarly Chinese summary from domain, subcategory, platform & glossary hits
  const combined = `${repo.fullName} ${rawDesc} ${repo.topicsLower}`;
  const dom = catalog.meta.domains[repo.primaryDomIdx];
  const domZh = dom ? dom.name_zh : '历史与政治学';
  const sub = repo.subIdxs.length > 0 ? catalog.subcategories[repo.subIdxs[0]] : undefined;
  const subZh = sub ? sub.name_zh : '';

  const matchedTerms: string[] = [];
  for (let i = 0; i < DOMAIN_GLOSSARY.length; i++) {
    const [re, label] = DOMAIN_GLOSSARY[i];
    if (re.test(combined) && !matchedTerms.includes(label)) {
      matchedTerms.push(label);
      if (matchedTerms.length >= 3) break;
    }
  }

  const ctxZh = getPlatformContextZh(repo);
  const kindZh = detectToolKindZh(combined, repo.isAwesome);
  const scopeZh = subZh ? `${domZh}（${subZh}）` : domZh;
  const focusZh =
    matchedTerms.length > 0
      ? `，涵盖${matchedTerms.join('、')}`
      : rawDesc
      ? ''
      : '，用于历史学与政治学研究';

  const zh = `${ctxZh}${scopeZh}领域${kindZh}${focusZh}。`;
  const en = rawDesc || `${dom?.name_en || 'History & political science'}${sub ? ` · ${sub.name_en}` : ''} open-source tool.`;

  const res: BilingualDesc = {
    zh,
    en,
    hasCuratedZh: false,
    originalIsZh: false,
  };
  map.set(repo.id, res);
  return res;
}

export function resolveDisplayDescription(
  repo: RepoRecord,
  catalog: LoadedCatalog,
  lang: Lang,
  bilingualDesc: boolean,
  curatedZh: Record<string, string> | undefined = catalog.descZhMap
): DisplayDescription {
  const biDesc = getBilingualDescription(repo, catalog, curatedZh);
  const rawDesc = repo.desc.trim();
  const autoBadge = t(lang, 'autoSummaryBadge');

  if (lang === 'zh') {
    if (biDesc.hasCuratedZh || biDesc.originalIsZh) {
      const primary: DisplayDescriptionLine | null = biDesc.zh
        ? { text: biDesc.zh, tag: null, isSynthetic: false }
        : null;
      const secondary: DisplayDescriptionLine | null =
        bilingualDesc && rawDesc && rawDesc !== biDesc.zh
          ? { text: rawDesc, tag: 'EN', isSynthetic: false }
          : null;
      return { primary, secondary };
    }

    if (rawDesc) {
      const primary: DisplayDescriptionLine = {
        text: rawDesc,
        tag: 'EN',
        isSynthetic: false,
      };
      const secondary: DisplayDescriptionLine | null =
        bilingualDesc && biDesc.zh && biDesc.zh !== rawDesc
          ? { text: biDesc.zh, tag: autoBadge, isSynthetic: true }
          : null;
      return { primary, secondary };
    }

    const primary: DisplayDescriptionLine | null = biDesc.zh
      ? { text: biDesc.zh, tag: autoBadge, isSynthetic: true }
      : null;
    return { primary, secondary: null };
  }

  // English mode
  if (biDesc.hasCuratedZh) {
    if (rawDesc) {
      const primary: DisplayDescriptionLine = {
        text: rawDesc,
        tag: null,
        isSynthetic: false,
      };
      const secondary: DisplayDescriptionLine | null =
        bilingualDesc && biDesc.zh && biDesc.zh !== rawDesc
          ? { text: biDesc.zh, tag: '中', isSynthetic: false }
          : null;
      return { primary, secondary };
    }
    const primary: DisplayDescriptionLine | null = biDesc.zh
      ? { text: biDesc.zh, tag: '中', isSynthetic: false }
      : null;
    return { primary, secondary: null };
  }

  if (biDesc.originalIsZh) {
    const primary: DisplayDescriptionLine | null = biDesc.zh
      ? { text: biDesc.zh, tag: '中', isSynthetic: false }
      : null;
    return { primary, secondary: null };
  }

  if (rawDesc) {
    return {
      primary: { text: rawDesc, tag: null, isSynthetic: false },
      secondary: null,
    };
  }

  const primary: DisplayDescriptionLine | null = biDesc.en
    ? { text: biDesc.en, tag: autoBadge, isSynthetic: true }
    : null;
  return { primary, secondary: null };
}

export function resolveFallbackDescription(rawDesc: string | undefined, lang: Lang): DisplayDescription {
  const trimmed = (rawDesc || '').trim();
  if (!trimmed) {
    return { primary: null, secondary: null };
  }
  const isZh = CJK_RE.test(trimmed);
  const tag = lang === 'zh' ? (isZh ? null : 'EN') : isZh ? '中' : null;
  return {
    primary: { text: trimmed, tag, isSynthetic: false },
    secondary: null,
  };
}
