import type { FacetMeta, FilterState, Lang, RepoRecord, SortKey } from '../types/catalog';
import type { LoadedCatalog, SearchCorpus } from './loadCatalog';
import { safeHttpUrl } from './safeUrl';
import { LICENSE_FILTER_ANY } from './metadataDisplay';

export interface SearchOperatorChip {
  id: string;
  label: string;
  token: (lang: Lang) => string;
}

export const SEARCH_OPERATOR_CHIPS: SearchOperatorChip[] = [
  { id: 'era-medieval', label: 'era:medieval', token: () => 'era:medieval' },
  { id: 'region-africa', label: 'region:africa', token: () => 'region:africa' },
  { id: 'lang-python', label: 'lang:python', token: () => 'lang:python' },
  { id: 'stars-range', label: 'stars:100..500', token: () => 'stars:100..500' },
  { id: 'stars-gt', label: 'stars:>500', token: () => 'stars:>500' },
  { id: 'license-mit', label: 'license:mit', token: () => 'license:mit' },
  { id: 'platform-gitlab', label: 'platform:gitlab', token: () => 'platform:gitlab' },
  { id: 'neg-lang-r', label: '-lang:r', token: () => '-lang:r' },
  { id: 'bilingual-election', label: '选举 / election', token: (lang) => (lang === 'zh' ? '选举' : 'election') },
];

const QUERY_TOKEN_RE = /(-?[a-zA-Z\u4e00-\u9fff]+:"[^"]*")|(-"[^"]+")|("[^"]+")|(\S+)/g;
const STRUCTURED_OP_KEYS = new Set([
  'lang',
  'language',
  'license',
  'lic',
  'platform',
  'plat',
  'domain',
  'dom',
  'era',
  'period',
  '时期',
  'region',
  'place',
  '地区',
  'stars',
  'star',
]);

function stripOuterQuotes(s: string): string {
  return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s;
}

export function tokenizeSearchQuery(rawQ: string): string[] {
  const trimmed = rawQ.trim();
  if (!trimmed) return [];
  const tokens: string[] = [];
  QUERY_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = QUERY_TOKEN_RE.exec(trimmed)) !== null) {
    const raw = (m[0] || '').trim();
    if (raw) tokens.push(raw);
  }
  return tokens;
}

export function isSearchTokenActive(query: string, token: string): boolean {
  const target = token.trim().toLowerCase();
  if (!target) return false;
  return tokenizeSearchQuery(query).some((tok) => tok.toLowerCase() === target);
}

export function toggleSearchToken(query: string, token: string): string {
  const cleanToken = token.trim();
  if (!cleanToken) return query;
  const target = cleanToken.toLowerCase();
  const tokens = tokenizeSearchQuery(query);
  const idx = tokens.findIndex((tok) => tok.toLowerCase() === target);
  if (idx >= 0) {
    tokens.splice(idx, 1);
    return tokens.join(' ');
  }
  return tokens.length > 0 ? `${tokens.join(' ')} ${cleanToken}` : cleanToken;
}

export function extractHighlightTerms(rawQ: string): string[] {
  const tokens = tokenizeSearchQuery(rawQ);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const rawTok of tokens) {
    const lower = rawTok.toLowerCase();
    if (lower === '-archived' || lower === 'is:unarchived') continue;
    const isNeg = lower.startsWith('-');
    const body = isNeg ? lower.slice(1) : lower;
    const colonIdx = body.indexOf(':');
    if (colonIdx > 0) {
      const op = body.slice(0, colonIdx);
      if (STRUCTURED_OP_KEYS.has(op) || op === 'is') continue;
    }
    if (isNeg) continue;
    const term = stripOuterQuotes(rawTok).trim();
    if (term.length < 2) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(term);
    if (out.length >= 8) break;
  }
  return out;
}

const SYSTEMS_LANGS = new Set(['rust', 'julia', 'c++', 'c', 'zig', 'fortran']);

const SYNONYM_GROUPS: string[][] = [
  ['digital humanities', 'digital-humanities', '数字人文'],
  ['digital history', 'digital-history', '数字史学', '数字历史'],
  ['tei', 'tei xml', 'text encoding initiative', '文本编码'],
  ['scholarly edition', 'digital edition', '学术编辑', '数字版本', '数字校勘'],
  ['ocr', 'optical character recognition', '光学字符识别', '文字识别'],
  ['htr', 'handwritten text recognition', 'handwriting recognition', '手写识别', '手写体识别'],
  ['manuscript', 'manuscripts', 'codex', '写本', '手稿'],
  ['palaeography', 'paleography', '古文字学', '古文书学'],
  ['epigraphy', 'inscriptions', '铭文', '碑刻'],
  ['papyrology', 'papyri', '纸草'],
  ['stylometry', 'authorship attribution', '文体计量', '作者归属'],
  ['text reuse', 'intertextuality', '文本复用', '互文'],
  ['named entity recognition', '命名实体'],
  ['corpus', 'corpora', '语料库'],
  ['iiif', '国际图像互操作框架'],
  ['archives', 'archival', 'archive', '档案', '档案馆'],
  ['digital preservation', 'preservation', '数字保存', '长期保存'],
  ['web archiving', 'warc', '网页存档', '网络存档'],
  ['museum', 'cultural heritage', 'glam', '博物馆', '文化遗产'],
  ['newspapers', 'historical newspapers', '报纸', '历史报刊'],
  ['library', 'libraries', '图书馆'],
  ['historical maps', 'old maps', 'georeferencing', '历史地图', '古地图', '地理配准'],
  ['gazetteer', 'place names', 'toponyms', '地名', '地名辞典'],
  ['historical gis', 'hgis', '历史地理信息系统', '历史gis'],
  ['archaeology', 'archaeological', 'radiocarbon', '考古', '考古学', '碳十四'],
  ['timeline', 'chronology', '时间线', '年表', '编年'],
  ['calendar conversion', 'calendars', '历法', '历法转换'],
  ['census', 'population', '人口普查', '户口'],
  ['demography', 'demographic', '人口学', '历史人口'],
  ['genealogy', 'family history', 'gedcom', '家谱', '族谱', '谱牒'],
  ['economic history', 'cliometrics', '经济史', '计量史学'],
  ['prosopography', 'biographical database', '群体传记', '人物传记数据库'],
  ['correspondence', 'letters', '书信', '通信'],
  ['knowledge graph', 'linked data', 'linked open data', 'rdf', '知识图谱', '关联数据'],
  ['network analysis', 'social network', '网络分析', '社会网络'],
  ['text as data', 'text-as-data', 'quantitative text analysis', '文本即数据', '定量文本分析'],
  ['topic model', 'topic modeling', 'lda', '主题模型'],
  ['sentiment', 'sentiment analysis', '情感分析'],
  ['parliament', 'parliamentary', 'hansard', 'legislature', '议会', '国会', '立法机构'],
  ['speeches', 'debates', '演讲', '辩论'],
  ['election', 'elections', 'electoral', '选举'],
  ['voting', 'votes', 'ballot', '投票', '选票'],
  ['polling', 'polls', 'forecasting', '民调', '选举预测'],
  ['redistricting', 'gerrymandering', '选区划分', '杰利蝾螈', '不公正划分选区'],
  ['ranked choice voting', 'rcv', 'instant runoff', '排序复选制'],
  ['roll call', 'roll-call', 'ideal points', 'nominate', '唱名表决', '理想点'],
  ['political parties', 'manifesto', 'manifestos', '政党', '政纲', '党纲'],
  ['legislation', 'bills', 'legislative', '立法', '法案'],
  ['courts', 'judicial', 'supreme court', 'case law', '法院', '司法', '判例'],
  ['law', 'legal', '法律'],
  ['constitution', 'constitutions', '宪法'],
  ['public opinion', 'survey', 'surveys', '民意', '舆论', '问卷调查', '调查'],
  ['mrp', 'multilevel regression and poststratification', 'survey weighting', '多层回归与后分层', '调查加权'],
  ['conjoint', 'survey experiment', '联合分析', '调查实验'],
  ['ideology', 'scaling', 'polarization', '意识形态', '极化'],
  ['conflict', 'armed conflict', 'civil war', '冲突', '武装冲突', '战争', '内战'],
  ['conflict event', 'political violence', '冲突事件', '政治暴力'],
  ['protest', 'protests', 'social movements', '抗议', '社会运动'],
  ['event data', 'event coding', '事件数据', '事件编码'],
  ['international relations', 'diplomacy', 'foreign policy', '国际关系', '外交'],
  ['treaties', 'treaty', 'alliances', '条约', '同盟'],
  ['democracy', 'democratization', 'regime', '民主', '民主化', '政体'],
  ['governance', 'institutions', 'corruption', '治理', '制度', '腐败'],
  ['country codes', 'country panel', '国家代码', '国别面板'],
  ['public policy', 'policy agendas', '公共政策', '政策议程'],
  ['open government', 'open data', 'civic tech', '开放政府', '开放数据', '公民科技'],
  ['campaign finance', 'lobbying', 'money in politics', '竞选资金', '游说', '政治献金'],
  ['budget', 'public finance', 'government spending', '财政', '公共财政', '政府支出'],
  ['participatory', 'participation', 'deliberation', '公民参与', '参与式', '协商'],
  ['misinformation', 'disinformation', 'fake news', 'fact-checking', '虚假信息', '假新闻', '事实核查'],
  ['propaganda', 'political communication', 'media', '宣传', '政治传播', '媒体'],
  ['causal inference', 'difference-in-differences', 'synthetic control', 'regression discontinuity', '因果推断', '双重差分', '合成控制', '断点回归'],
  ['matching', 'propensity score', '匹配', '倾向得分'],
  ['agent-based model', 'abm', 'simulation', '主体建模', '多主体仿真', '仿真'],
  ['replication', 'reproducibility', '复现', '可重复性'],
  ['computational social science', '计算社会科学'],
  ['political science', 'politics', '政治学', '政治'],
  ['history', 'historical', '历史', '史学'],
  ['ancient', 'antiquity', 'classics', 'classical', '古代', '古典学'],
  ['medieval', 'middle ages', '中世纪'],
  ['latin', 'ancient greek', '拉丁语', '古希腊语'],
  ['classical chinese', 'literary chinese', '古汉语', '文言文'],
];

const SYNONYM_MAP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const existing = SYNONYM_MAP.get(term) || [];
    for (const peer of group) {
      if (peer !== term && !existing.includes(peer)) existing.push(peer);
    }
    SYNONYM_MAP.set(term, existing);
  }
}

export interface ParsedQuery {
  termGroups: string[][];
  negTerms: string[];
  opLang: string;
  negLangs: string[];
  opLicense: string;
  negLicenses: string[];
  opPlatform: string;
  negPlatforms: string[];
  opDomainBit: number;
  negDomainMask: number;
  opDomainImpossible: boolean;
  opEraBits: number;
  negEraBits: number;
  opRegionBits: number;
  negRegionBits: number;
  starsMin: number;
  starsMax: number;
  excludeArchivedOp: boolean;
}

const NON_LATIN1_RE = /[^\u0000-\u00ff]/;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Marks rows whose corpus slice contains any of `variants`, using one alternation pass. */
function markCorpusHits(corpus: SearchCorpus, variants: string[], hit: Uint8Array) {
  if (variants.length === 0 || corpus.text.length === 0) return;
  const { text, starts } = corpus;
  const last = starts.length - 2;
  // Position of the next match at or after `from`, or -1. One term needs no regex; several share one,
  // and test() instead of exec() saves a match array per hit (a match never crosses a row).
  const only = variants.length === 1 ? variants[0] : '';
  const re = only ? null : new RegExp(variants.map(escapeRegExp).join('|'), 'g');
  const next = (from: number): number => {
    if (re === null) return text.indexOf(only, from);
    re.lastIndex = from;
    return re.test(text) ? re.lastIndex - 1 : -1;
  };
  let prevRow = 0;
  let pos = next(0);
  while (pos !== -1) {
    // Advance monotonically from prevRow, then jump to the next row.
    let lo = prevRow;
    if (pos >= starts[lo + 1]) {
      let hi = last;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (starts[mid] <= pos) lo = mid;
        else hi = mid - 1;
      }
    }
    hit[lo] = 1;
    prevRow = lo + 1;
    pos = next(starts[prevRow]);
  }
}

// Recent text-match results per catalog, so refining a query does not rescan the corpus.
const textHitCache = new WeakMap<LoadedCatalog, Map<string, Uint8Array>>();
const TEXT_HIT_CACHE_MAX = 48;

function textHitsFor(catalog: LoadedCatalog, variants: string[]): Uint8Array {
  let cache = textHitCache.get(catalog);
  if (!cache) {
    cache = new Map();
    textHitCache.set(catalog, cache);
  }
  const key = variants.length > 1 ? [...variants].sort().join('\u0000') : variants[0] ?? '';
  const cached = cache.get(key);
  if (cached) return cached;
  const hit = new Uint8Array(catalog.repos.length);
  // Latin-1 variants scan the one-byte corpus; every variant also scans the (short) CJK corpus,
  // which holds mixed-script fields such as Chinese descriptions with English names.
  markCorpusHits(catalog.searchCorpus.latin, variants.filter((v) => !NON_LATIN1_RE.test(v)), hit);
  markCorpusHits(catalog.searchCorpus.wide, variants, hit);
  if (cache.size >= TEXT_HIT_CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, hit);
  return hit;
}

// A variant that contains another variant of the same group can never match on its own
// ("elections" always contains "election"), so drop it to save a full haystack scan per row.
// The typed term stays first because relevance boosting reads termGroups[g][0].
function pruneVariants(variants: string[]): string[] {
  const uniq = Array.from(new Set(variants));
  const kept = uniq.filter((v, i) => !uniq.some((o, j) => j !== i && o.length < v.length && v.includes(o)));
  const head = uniq[0];
  return kept.includes(head) ? [head, ...kept.filter((v) => v !== head)] : [head, ...kept];
}

function normalizeLangAlias(val: string): string {
  return val === 'cpp' ? 'c++' : val === 'js' ? 'javascript' : val === 'ts' ? 'typescript' : val;
}

function resolveDomainIdx(val: string, catalog: LoadedCatalog): number | undefined {
  let domIdx = catalog.domainIdxById[val];
  if (domIdx === undefined) {
    const found = catalog.meta.domains.find(
      (d) => d.id.includes(val) || d.name_en.toLowerCase().includes(val) || d.name_zh.toLowerCase().includes(val),
    );
    if (found) domIdx = catalog.domainIdxById[found.id];
  }
  return domIdx;
}

/** Bits of every period or region whose id or name contains the typed value ("era:medieval", "region:日本"). */
export function facetBits(facets: FacetMeta[], value: string): number {
  const exact = facets.findIndex((f) => f.id === value);
  if (exact >= 0) return 1 << exact;
  let bits = 0;
  facets.forEach((f, i) => {
    if (f.id.includes(value) || f.name_en.toLowerCase().includes(value) || f.name_zh.includes(value)) bits |= 1 << i;
  });
  return bits;
}

export function parseSearchQuery(rawQ: string, catalog: LoadedCatalog): ParsedQuery {
  const parsed: ParsedQuery = {
    termGroups: [],
    negTerms: [],
    opLang: '',
    negLangs: [],
    opLicense: '',
    negLicenses: [],
    opPlatform: '',
    negPlatforms: [],
    opDomainBit: 0,
    negDomainMask: 0,
    opDomainImpossible: false,
    opEraBits: 0,
    negEraBits: 0,
    opRegionBits: 0,
    negRegionBits: 0,
    starsMin: -1,
    starsMax: Infinity,
    excludeArchivedOp: false,
  };
  const trimmed = rawQ.trim();
  if (!trimmed) return parsed;

  // A whole query that is a known phrase ("ideal point", "historical network analysis") is searched as one
  // term with its synonyms, not as separate words
  const wholeQuery = trimmed.toLowerCase().replace(/\s+/g, ' ');
  if (wholeQuery.includes(' ')) {
    const syns = SYNONYM_MAP.get(wholeQuery);
    if (syns) {
      parsed.termGroups.push(pruneVariants([wholeQuery, ...syns]));
      return parsed;
    }
  }

  const tokens = tokenizeSearchQuery(trimmed);
  if (tokens.length === 0) return parsed;

  for (const rawTok of tokens) {
    const tok = rawTok.toLowerCase();
    if (tok === '-archived' || tok === 'is:unarchived') {
      parsed.excludeArchivedOp = true;
      continue;
    }

    const isNeg = tok.startsWith('-') && tok.length > 1;
    const body = isNeg ? tok.slice(1) : tok;
    const colonIdx = body.indexOf(':');
    if (colonIdx > 0) {
      const op = body.slice(0, colonIdx);
      const rawVal = body.slice(colonIdx + 1);
      const val = stripOuterQuotes(rawVal).trim();
      if (STRUCTURED_OP_KEYS.has(op)) {
        if (!val) continue;
        if (op === 'lang' || op === 'language') {
          const norm = normalizeLangAlias(val);
          if (isNeg) parsed.negLangs.push(norm);
          else parsed.opLang = norm;
          continue;
        }
        if (op === 'license' || op === 'lic') {
          if (isNeg) parsed.negLicenses.push(val);
          else parsed.opLicense = val;
          continue;
        }
        if (op === 'platform' || op === 'plat') {
          if (isNeg) parsed.negPlatforms.push(val);
          else parsed.opPlatform = val;
          continue;
        }
        if (op === 'domain' || op === 'dom') {
          const domIdx = resolveDomainIdx(val, catalog);
          if (isNeg) {
            if (domIdx !== undefined) parsed.negDomainMask |= 1 << domIdx;
          } else if (domIdx !== undefined) {
            parsed.opDomainBit = 1 << domIdx;
          } else {
            parsed.opDomainImpossible = true;
          }
          continue;
        }
        if (op === 'era' || op === 'period' || op === '时期') {
          const bits = facetBits(catalog.eras, val);
          if (isNeg) {
            if (bits) parsed.negEraBits |= bits;
          } else if (bits) {
            parsed.opEraBits |= bits;
          } else {
            parsed.opDomainImpossible = true;
          }
          continue;
        }
        if (op === 'region' || op === 'place' || op === '地区') {
          const bits = facetBits(catalog.regions, val);
          if (isNeg) {
            if (bits) parsed.negRegionBits |= bits;
          } else if (bits) {
            parsed.opRegionBits |= bits;
          } else {
            parsed.opDomainImpossible = true;
          }
          continue;
        }
        if (!isNeg && (op === 'stars' || op === 'star')) {
          const rangeMatch = /^(\d+|\*)?\.\.(\d+|\*)?$/.exec(val);
          if (rangeMatch && ((rangeMatch[1] && rangeMatch[1] !== '*') || (rangeMatch[2] && rangeMatch[2] !== '*'))) {
            if (rangeMatch[1] && rangeMatch[1] !== '*') {
              parsed.starsMin = Math.max(parsed.starsMin, Number(rangeMatch[1]));
            }
            if (rangeMatch[2] && rangeMatch[2] !== '*') {
              parsed.starsMax = Math.min(parsed.starsMax, Number(rangeMatch[2]));
            }
            continue;
          }
          const sm = /^(>=|<=|>|<)?(\d+)$/.exec(val);
          if (sm) {
            const cmp = sm[1] || '>=';
            const n = Number(sm[2]);
            if (cmp === '>') parsed.starsMin = Math.max(parsed.starsMin, n + 1);
            else if (cmp === '>=') parsed.starsMin = Math.max(parsed.starsMin, n);
            else if (cmp === '<') parsed.starsMax = Math.min(parsed.starsMax, n - 1);
            else if (cmp === '<=') parsed.starsMax = Math.min(parsed.starsMax, n);
            continue;
          }
        }
      }
    }

    if (isNeg) {
      const negVal = stripOuterQuotes(body).trim();
      if (negVal) parsed.negTerms.push(negVal);
      continue;
    }

    const posVal = stripOuterQuotes(tok).trim();
    if (!posVal) continue;
    const syns = SYNONYM_MAP.get(posVal);
    parsed.termGroups.push(syns ? pruneVariants([posVal, ...syns]) : [posVal]);
  }

  return parsed;
}

export const DEFAULT_FILTERS: FilterState = {
  q: '',
  domain: '',
  sub: '',
  era: '',
  region: '',
  platform: '',
  preset: 'all',
  lang: '',
  stars: 'all',
  freshness: 'all',
  hideArchived: true,
  source: '',
  license: '',
  sort: 'quality',
  viewMode: 'list',
  page: 1,
  pageSize: 30,
};

const SORT_CACHE_THRESHOLD = 1024;
type CachedSortKey = Exclude<SortKey, 'quality'>;
const sortOrderCache = new WeakMap<LoadedCatalog, Partial<Record<CachedSortKey, Int32Array>>>();
let sortMaskScratch = new Uint8Array(0);
function getSortMaskBuffer(len: number): Uint8Array {
  if (sortMaskScratch.length < len) sortMaskScratch = new Uint8Array(len);
  return sortMaskScratch;
}

function compareRecords(a: RepoRecord, b: RepoRecord, sort: CachedSortKey): number {
  if (sort === 'stars') {
    // Stars and citations are different units: rank repository stars/likes first, papers by citations after.
    const sa = a.metric === 'citations' ? -1 : a.stars;
    const sb = b.metric === 'citations' ? -1 : b.stars;
    return sb - sa || b.quality - a.quality;
  }
  if (sort === 'citations') {
    const ca = a.metric === 'citations' ? a.stars : -1;
    const cb = b.metric === 'citations' ? b.stars : -1;
    return cb - ca || b.quality - a.quality;
  }
  if (sort === 'pushed') {
    return a.pushedDays - b.pushedDays || b.stars - a.stars;
  }
  if (sort === 'rising') {
    return b.starsDelta - a.starsDelta || a.pushedDays - b.pushedDays || b.stars - a.stars;
  }
  if (sort === 'created') {
    return b.createdDateNum - a.createdDateNum || b.stars - a.stars;
  }
  if (sort === 'name') {
    // Plain code-unit order: localeCompare costs ~100+ ms on large catalogs
    return a.fullNameLower < b.fullNameLower ? -1 : a.fullNameLower > b.fullNameLower ? 1 : 0;
  }
  return 0;
}

function getSortedOrder(catalog: LoadedCatalog, sort: CachedSortKey): Int32Array {
  let byMode = sortOrderCache.get(catalog);
  const cached = byMode?.[sort];
  if (cached) return cached;
  const list = catalog.repos;
  const order = new Int32Array(list.length);
  for (let i = 0; i < list.length; i++) order[i] = i;
  order.sort((a, b) => compareRecords(list[a], list[b], sort) || a - b);
  if (!byMode) {
    byMode = {};
    sortOrderCache.set(catalog, byMode);
  }
  byMode[sort] = order;
  return order;
}

function sortWithCachedOrder(catalog: LoadedCatalog, out: RepoRecord[], sort: CachedSortKey): RepoRecord[] {
  const list = catalog.repos;
  const order = getSortedOrder(catalog, sort);
  if (out.length === list.length) {
    for (let i = 0; i < order.length; i++) out[i] = list[order[i]];
    return out;
  }
  const mask = getSortMaskBuffer(list.length);
  mask.fill(0, 0, list.length);
  for (let i = 0; i < out.length; i++) mask[out[i].id] = 1;
  for (let i = 0, k = 0; i < order.length; i++) {
    const id = order[i];
    if (mask[id]) out[k++] = list[id];
  }
  return out;
}

export function filterAndSortRepos(catalog: LoadedCatalog, filters: FilterState): RepoRecord[] {
  const pq = parseSearchQuery(filters.q, catalog);
  if (pq.opDomainImpossible) return [];

  const domIdx = filters.domain ? catalog.domainIdxById[filters.domain] : undefined;
  const domBit = domIdx !== undefined ? 1 << domIdx : 0;

  const subIdx = filters.sub ? catalog.subIdxById[filters.sub] : undefined;

  const eraIdx = filters.era ? catalog.eras.findIndex((e) => e.id === filters.era) : -1;
  const regionIdx = filters.region ? catalog.regions.findIndex((g) => g.id === filters.region) : -1;
  const eraBit = eraIdx >= 0 ? 1 << eraIdx : 0;
  const regionBit = regionIdx >= 0 ? 1 << regionIdx : 0;

  let platIdx: number | undefined;
  if (filters.platform) {
    platIdx = catalog.platformIdxById[filters.platform];
    if (platIdx === undefined) return [];
  }

  let opPlatIdx: number | undefined;
  if (pq.opPlatform) {
    opPlatIdx = catalog.platformIdxById[pq.opPlatform];
    if (opPlatIdx === undefined) {
      const matchedPlat = catalog.platforms.find(
        (p) =>
          p.id.includes(pq.opPlatform) ||
          p.name_en.toLowerCase().includes(pq.opPlatform) ||
          p.name_zh.toLowerCase().includes(pq.opPlatform),
      );
      if (matchedPlat) opPlatIdx = catalog.platformIdxById[matchedPlat.id];
      else return [];
    }
  }

  let negPlatIdxs: Set<number> | null = null;
  if (pq.negPlatforms.length > 0) {
    negPlatIdxs = new Set<number>();
    for (const np of pq.negPlatforms) {
      const exactIdx = catalog.platformIdxById[np];
      if (exactIdx !== undefined) {
        negPlatIdxs.add(exactIdx);
      } else {
        for (const p of catalog.platforms) {
          if (p.id.includes(np) || p.name_en.toLowerCase().includes(np) || p.name_zh.toLowerCase().includes(np)) {
            const idx = catalog.platformIdxById[p.id];
            if (idx !== undefined) negPlatIdxs.add(idx);
          }
        }
      }
    }
  }

  const srcIdx = filters.source ? catalog.sourceIdxById[filters.source] : undefined;
  const srcBit = srcIdx !== undefined ? 1 << srcIdx : 0;

  const langFilter = filters.lang ? filters.lang.toLowerCase() : '';
  const licFilter = filters.license ? filters.license.toLowerCase() : '';
  const licFilterAny = licFilter === LICENSE_FILTER_ANY;
  const licFilterUnspecified = licFilter === 'unspecified';
  const opLicUnspecified = pq.opLicense === 'unspecified';

  const out: RepoRecord[] = [];
  const list = catalog.repos;
  const termGroupCount = pq.termGroups.length;
  const negCount = pq.negTerms.length;
  const hasStarOp = pq.starsMin >= 0 || pq.starsMax < Infinity;
  const facets = catalog.searchFacets;
  const anyVariantIn = (label: string, variants: string[]) => {
    if (!label) return false;
    for (let v = 0; v < variants.length; v++) if (label.includes(variants[v])) return true;
    return false;
  };
  // Each group is matched against the shared labels once, so rows only need bitmask tests for them.
  const buildMatchGroup = (variants: string[], checkLicense = false) => {
    let domBits = 0;
    facets.domains.forEach((label, i) => {
      if (anyVariantIn(label, variants)) domBits |= 1 << i;
    });
    let srcBitsHit = 0;
    facets.sources.forEach((label, i) => {
      if (anyVariantIn(label, variants)) srcBitsHit |= 1 << i;
    });
    const subHit = facets.subs.map((label) => anyVariantIn(label, variants));
    const platHit = facets.platforms.map((label) => anyVariantIn(label, variants));
    const langHit = new Map<string, boolean>();
    const licHit = checkLicense ? new Map<string, boolean>() : null;
    const latin = variants.filter((v) => !NON_LATIN1_RE.test(v));
    return {
      variants,
      latin,
      cursors: latin.map(() => ({ from: 0, at: -1 })),
      // A one- or two-letter Latin variant ("r", "ai") matches nearly every row.
      tiny: variants.some((v) => v.length <= 2 && !NON_LATIN1_RE.test(v)),
      domBits,
      srcBits: srcBitsHit,
      subHit,
      anySub: subHit.some(Boolean),
      platHit,
      langHit,
      licHit,
    };
  };
  const matchGroups = pq.termGroups.map((variants) => buildMatchGroup(variants, false));

  type MatchGroup = (typeof matchGroups)[number];
  const labelMatch = (r: RepoRecord, grp: MatchGroup): boolean => {
    if ((r.searchDomMask & grp.domBits) !== 0 || (r.srcMask & grp.srcBits) !== 0 || grp.platHit[r.platformIdx]) {
      return true;
    }
    if (grp.anySub) {
      for (let k = 0; k < r.subIdxs.length; k++) if (grp.subHit[r.subIdxs[k]]) return true;
    }
    if (r.langLower) {
      let lh = grp.langHit.get(r.langLower);
      if (lh === undefined) {
        lh = anyVariantIn(r.langLower, grp.variants);
        grp.langHit.set(r.langLower, lh);
      }
      if (lh) return true;
    }
    if (grp.licHit && r.licenseLower) {
      let lih = grp.licHit.get(r.licenseLower);
      if (lih === undefined) {
        lih = anyVariantIn(r.licenseLower, grp.variants);
        grp.licHit.set(r.licenseLower, lih);
      }
      if (lih) return true;
    }
    return false;
  };
  const corpus = catalog.searchCorpus;
  const rowTextMatch = (id: number, grp: MatchGroup): boolean => {
    if (grp.latin.length > 0) {
      const ls = corpus.latin.starts;
      const from = ls[id];
      const end = ls[id + 1] - 1;
      if (grp.tiny) {
        // Rows are visited in ascending order, so a remembered position is searched for only once
        for (let v = 0; v < grp.latin.length; v++) {
          const c = grp.cursors[v];
          if (from < c.from || c.at < from) {
            const at = corpus.latin.text.indexOf(grp.latin[v], from);
            c.at = at === -1 ? Infinity : at;
          }
          c.from = from;
          if (c.at < end) return true;
        }
      } else {
        const latinRow = corpus.latin.text.slice(from, end);
        for (let v = 0; v < grp.latin.length; v++) if (latinRow.includes(grp.latin[v])) return true;
      }
    }
    const ws = corpus.wide.starts;
    if (ws[id + 1] - 1 > ws[id]) {
      const wideRow = corpus.wide.text.slice(ws[id], ws[id + 1] - 1);
      for (let v = 0; v < grp.variants.length; v++) if (wideRow.includes(grp.variants[v])) return true;
    }
    return false;
  };

  // Rows matching every term group. Groups without tiny terms go first because they narrow the
  // candidates most; once few candidates remain, they are checked one by one instead of
  // scanning the whole corpus again (a one-letter term like "r" would match nearly every row).
  let termCand: number[] | null = null;
  let candCount = list.length;
  if (termGroupCount > 0) {
    const n = list.length;
    let cand: number[] | null = null;
    const order = matchGroups.filter((g) => !g.tiny).concat(matchGroups.filter((g) => g.tiny));
    for (const grp of order) {
      const next: number[] = [];
      // Very short terms match almost every row, so a corpus pass would visit every row anyway.
      if (!grp.tiny && (cand === null || cand.length > n / 8)) {
        const hit = textHitsFor(catalog, grp.variants);
        if (cand === null) {
          for (let i = 0; i < n; i++) if (hit[i] === 1 || labelMatch(list[i], grp)) next.push(i);
        } else {
          for (let k = 0; k < cand.length; k++) {
            const i = cand[k];
            if (hit[i] === 1 || labelMatch(list[i], grp)) next.push(i);
          }
        }
      } else {
        const total = cand === null ? n : cand.length;
        for (let k = 0; k < total; k++) {
          const i = cand === null ? k : cand[k];
          if (labelMatch(list[i], grp) || rowTextMatch(i, grp)) next.push(i);
        }
      }
      cand = next;
      if (cand.length === 0) return [];
    }
    termCand = cand;
    candCount = cand ? cand.length : 0;
  }

  // Precompute exclusion matchers once per query using the indexed corpus when many candidates remain.
  const negGroups =
    negCount > 0
      ? pq.negTerms.map((neg) => {
          const grp = buildMatchGroup([neg], true);
          const textHit = !grp.tiny && candCount > list.length / 8 ? textHitsFor(catalog, grp.variants) : null;
          return { grp, textHit };
        })
      : null;

  const loopLen = termCand !== null ? termCand.length : list.length;
  for (let idx = 0; idx < loopLen; idx++) {
    const r = list[termCand !== null ? termCand[idx] : idx];

    if ((filters.hideArchived || pq.excludeArchivedOp) && r.isArchived) continue;
    if (domBit && (r.domMask & domBit) === 0) continue;
    if (pq.opDomainBit && (r.domMask & pq.opDomainBit) === 0) continue;
    if (pq.negDomainMask && (r.searchDomMask & pq.negDomainMask) !== 0) continue;
    if (subIdx !== undefined && !r.subIdxs.includes(subIdx)) continue;
    if (eraBit && (r.eraMask & eraBit) === 0) continue;
    if (regionBit && (r.regionMask & regionBit) === 0) continue;
    if (pq.opEraBits && (r.eraMask & pq.opEraBits) === 0) continue;
    if (pq.negEraBits && (r.eraMask & pq.negEraBits) !== 0) continue;
    if (pq.opRegionBits && (r.regionMask & pq.opRegionBits) === 0) continue;
    if (pq.negRegionBits && (r.regionMask & pq.negRegionBits) !== 0) continue;
    if (platIdx !== undefined && r.platformIdx !== platIdx) continue;
    if (opPlatIdx !== undefined && r.platformIdx !== opPlatIdx) continue;
    if (negPlatIdxs !== null && negPlatIdxs.has(r.platformIdx)) continue;
    if (srcBit && (r.srcMask & srcBit) === 0) continue;
    if (langFilter && r.langLower !== langFilter) continue;
    if (pq.opLang && (pq.opLang.length < 3 ? r.langLower !== pq.opLang : !r.langLower.includes(pq.opLang))) continue;
    if (pq.negLangs.length > 0) {
      let hitNegLang = false;
      for (let nl = 0; nl < pq.negLangs.length; nl++) {
        const excluded = pq.negLangs[nl];
        if (excluded.length < 3 ? r.langLower === excluded : r.langLower.includes(excluded)) {
          hitNegLang = true;
          break;
        }
      }
      if (hitNegLang) continue;
    }
    if (licFilter) {
      if (licFilterAny) {
        if (!r.licenseLower || r.licenseLower === 'unspecified') continue;
      } else if (licFilterUnspecified) {
        if (r.licenseLower && r.licenseLower !== 'unspecified') continue;
      } else if (r.licenseLower !== licFilter) {
        continue;
      }
    }
    if (pq.opLicense) {
      if (opLicUnspecified) {
        if (r.licenseLower && r.licenseLower !== 'unspecified') continue;
      } else if (r.licenseLower !== pq.opLicense && !r.licenseLower.includes(pq.opLicense)) {
        continue;
      }
    }
    if (pq.negLicenses.length > 0) {
      let hitNegLic = false;
      for (let nl = 0; nl < pq.negLicenses.length; nl++) {
        const excluded = pq.negLicenses[nl];
        if (excluded === 'unspecified') {
          if (!r.licenseLower || r.licenseLower === 'unspecified') {
            hitNegLic = true;
            break;
          }
        } else if (r.licenseLower && (r.licenseLower === excluded || r.licenseLower.includes(excluded))) {
          hitNegLic = true;
          break;
        }
      }
      if (hitNegLic) continue;
    }
    // `stars` holds citations for papers: star filters only apply to repository stars / likes.
    const sv = r.metric === 'citations' ? -1 : r.stars;
    if (hasStarOp && (sv < 0 || sv < pq.starsMin || sv > pq.starsMax)) continue;

    // Quick preset
    switch (filters.preset) {
      case 'beyond-github':
        if (!r.isNonGithub) continue;
        break;
      case 'niche':
        if (!r.isNicheGem) continue;
        break;
      case 'new':
        if (!r.isNew) continue;
        break;
      case 'active90':
        if (r.pushedDays > 90 || r.isArchived) continue;
        break;
      case 'joss':
        if (!r.isJoss) continue;
        break;
      case 'systems':
        if (!SYSTEMS_LANGS.has(r.langLower)) continue;
        break;
      case 'awesome':
        if (!r.isAwesome) continue;
        break;
    }

    // Star buckets
    switch (filters.stars) {
      case '500+':
        if (sv < 500) continue;
        break;
      case '100-499':
        if (sv < 100 || sv > 499) continue;
        break;
      case '20-99':
        if (sv < 20 || sv > 99) continue;
        break;
      case '1-19':
        if (sv < 1 || sv > 19) continue;
        break;
    }

    // Freshness
    if (filters.freshness === '30d' && r.pushedDays > 30) continue;
    if (filters.freshness === '180d' && r.pushedDays > 180) continue;
    if (filters.freshness === '365d' && r.pushedDays > 365) continue;


    // Exclusions run after the positive match, so they only touch rows that are still candidates.
    if (negGroups !== null) {
      let hitNeg = false;
      for (let n = 0; n < negGroups.length; n++) {
        const ng = negGroups[n];
        if (
          (ng.textHit !== null ? ng.textHit[r.id] === 1 : rowTextMatch(r.id, ng.grp)) ||
          labelMatch(r, ng.grp)
        ) {
          hitNeg = true;
          break;
        }
      }
      if (hitNeg) continue;
    }

    out.push(r);
  }

  // Sort
  if (filters.sort === 'quality') {
    if (termGroupCount === 0) {
      // Already pre-sorted by quality desc
      return out;
    }
    // Precompute relevance boost once per match (O(M)) for instant sorting on 20k+ catalogs
    const primaryTerms = pq.termGroups.map((g) => g[0]);
    const qJoined = primaryTerms.join(' ');
    const slashQ = `/${qJoined}`;
    const boost = new Uint8Array(list.length);
    for (let i = 0; i < out.length; i++) {
      const r = out[i];
      let b = 0;
      if (r.fullNameLower === qJoined || r.fullNameLower.endsWith(slashQ)) {
        b += 60;
      } else if (r.fullNameLower.includes(qJoined)) {
        b += 40;
      }
      let nameHits = 0;
      let directAll = true;
      for (let t = 0; t < termGroupCount; t++) {
        const primary = pq.termGroups[t][0];
        if (r.fullNameLower.includes(primary)) {
          nameHits++;
        } else if (!r.descLower.includes(primary) && !r.topicsLower.includes(primary) && !r.langLower.includes(primary)) {
          directAll = false;
        }
      }
      b += nameHits > 3 ? 30 : nameHits * 10;
      if (directAll) b += 15;
      if (r.id >= 0 && r.id < boost.length) {
        boost[r.id] = b;
      }
    }
    out.sort((a, b) => {
      const diff = boost[b.id] - boost[a.id];
      if (diff !== 0) return diff;
      return b.quality - a.quality || b.stars - a.stars;
    });
  } else {
    const sort = filters.sort;
    if (out.length > SORT_CACHE_THRESHOLD) {
      return sortWithCachedOrder(catalog, out, sort);
    }
    out.sort((a, b) => compareRecords(a, b, sort));
  }

  return out;
}

// Build posting lists lazily. Most users never open the related-repos drawer, and a
// preview catalog must not contribute candidates to the full catalog.
interface RelatedIndex {
  domains: number[][];
  subs: number[][];
}
const relatedIndexes = new WeakMap<LoadedCatalog, RelatedIndex>();

function getRelatedIndex(catalog: LoadedCatalog): RelatedIndex {
  const cached = relatedIndexes.get(catalog);
  if (cached) return cached;
  const domains: number[][] = [];
  const subs: number[][] = [];
  for (let idx = 0; idx < catalog.repos.length; idx++) {
    const r = catalog.repos[idx];
    (domains[r.primaryDomIdx] ??= []).push(idx);
    for (const sub of r.subIdxs) {
      (subs[sub] ??= []).push(idx);
    }
  }
  const index = { domains, subs };
  relatedIndexes.set(catalog, index);
  return index;
}

export function findSimilarRepos(catalog: LoadedCatalog, target: RepoRecord, limit = 6): RepoRecord[] {
  if (!Number.isFinite(limit) || limit < 1) return [];
  limit = Math.floor(limit);

  const repos = catalog.repos;
  const { domains, subs } = getRelatedIndex(catalog);
  const overlap = new Uint8Array(repos.length);
  const subCandidates: number[] = [];

  for (const sub of new Set(target.subIdxs)) {
    const bucket = subs[sub];
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const idx = bucket[i];
      if (overlap[idx]++ === 0) subCandidates.push(idx);
    }
  }

  const top: { repo: RepoRecord; sim: number; idx: number }[] = [];
  const insertTop = (repo: RepoRecord, sim: number, idx: number) => {
    if (top.length === limit) {
      const tail = top[limit - 1];
      if (sim < tail.sim || (sim === tail.sim && idx >= tail.idx)) return;
    }
    let at = top.length;
    while (at > 0 && (sim > top[at - 1].sim || (sim === top[at - 1].sim && idx < top[at - 1].idx))) {
      at--;
    }
    if (at >= limit) return;
    top.splice(at, 0, { repo, sim, idx });
    if (top.length > limit) top.pop();
  };

  for (let i = 0; i < subCandidates.length; i++) {
    const idx = subCandidates[i];
    const r = repos[idx];
    if (r.id === target.id) continue;
    let baseSim = (r.primaryDomIdx === target.primaryDomIdx ? 3 : 0) + overlap[idx] * 4;
    if (target.eraMask & r.eraMask) baseSim += 2;
    if (target.regionMask & r.regionMask) baseSim += 2;
    if (top.length === limit && baseSim * 10 + 10 < top[limit - 1].sim) continue;
    const score = baseSim * 10 + Math.min(10, Math.log10(r.stars + 1) * 2);
    insertTop(r, score, idx);
  }

  // Maximum possible domain-only score is (3 + eraBonus + regionBonus) * 10 + 10 (40, 60, or 80).
  const maxDomainScore = (3 + (target.eraMask ? 2 : 0) + (target.regionMask ? 2 : 0)) * 10 + 10;
  if (top.length < limit || top[limit - 1].sim <= maxDomainScore) {
    const domBucket = domains[target.primaryDomIdx];
    if (domBucket) {
      for (let i = 0; i < domBucket.length; i++) {
        const idx = domBucket[i];
        if (overlap[idx] !== 0) continue;
        const r = repos[idx];
        if (r.id === target.id) continue;
        let baseSim = 3;
        if (target.eraMask & r.eraMask) baseSim += 2;
        if (target.regionMask & r.regionMask) baseSim += 2;
        if (top.length === limit && baseSim * 10 + 10 < top[limit - 1].sim) continue;
        const score = baseSim * 10 + Math.min(10, Math.log10(r.stars + 1) * 2);
        insertTop(r, score, idx);
      }
    }
  }

  return top.map((x) => x.repo);
}

function facetIds(facets: FacetMeta[], mask: number): string[] {
  return facets.filter((_, i) => (mask >> i) & 1).map((f) => f.id);
}

export interface ExportRepoRow {
  full_name: string;
  platform: string;
  url: string;
  stars: number;
  metric: RepoRecord['metric'];
  forks: number;
  language: string;
  license: string;
  primary_domain: string;
  domains: string[];
  subfields: string[];
  release_tag: string;
  install_cmd: string;
  created_date: string;
  pushed_days_ago: number | null;
  periods: string[];
  regions: string[];
  topics: string[];
  description: string;
}

export function buildExportRow(catalog: LoadedCatalog, r: RepoRecord): ExportRepoRow {
  const domains = catalog.domainIdByIdx.filter((_, i) => (r.domMask >> i) & 1);
  const subfields = r.subIdxs
    .map((i) => catalog.subcategories[i]?.id)
    .filter((id): id is string => Boolean(id));
  return {
    full_name: r.fullName,
    platform: r.platformId,
    url: safeHttpUrl(r.url),
    stars: r.stars,
    metric: r.metric,
    forks: r.forks,
    language: r.language,
    license: r.license,
    primary_domain: catalog.domainIdByIdx[r.primaryDomIdx] || '',
    domains,
    subfields,
    release_tag: r.releaseTag,
    install_cmd: r.installCmd,
    created_date: r.createdDate,
    pushed_days_ago: r.pushedDays >= 9999 ? null : r.pushedDays,
    periods: facetIds(catalog.eras, r.eraMask),
    regions: facetIds(catalog.regions, r.regionMask),
    topics: r.topics,
    description: r.desc,
  };
}

export function exportReposAsJson(catalog: LoadedCatalog, repos: RepoRecord[]): string {
  const payload = repos.map((r) => buildExportRow(catalog, r));
  return JSON.stringify(payload, null, 2);
}

/**
 * CSV for spreadsheets. Descriptions and names are crawled third-party text, so a cell that starts
 * with = + - @ (or a tab/CR) is prefixed with ' to stop Excel/Sheets from running it as a formula.
 * A UTF-8 BOM makes Excel read Chinese and other non-ASCII text correctly.
 */
export function exportReposAsCsv(catalog: LoadedCatalog, repos: RepoRecord[]): string {
  const esc = (raw: string) => {
    const v = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${v.replace(/"/g, '""')}"`;
  };
  const lines = [
    'full_name,platform,url,stars,metric,forks,language,license,primary_domain,domains,subfields,release_tag,install_cmd,created_date,pushed_days_ago,periods,regions,topics,description',
  ];
  for (const r of repos) {
    const row = buildExportRow(catalog, r);
    lines.push(
      [
        esc(row.full_name),
        esc(row.platform),
        esc(row.url),
        row.stars,
        esc(row.metric),
        row.forks,
        esc(row.language),
        esc(row.license),
        esc(row.primary_domain),
        esc(row.domains.join('; ')),
        esc(row.subfields.join('; ')),
        esc(row.release_tag),
        esc(row.install_cmd),
        esc(row.created_date),
        row.pushed_days_ago === null ? '' : row.pushed_days_ago,
        esc(row.periods.join('; ')),
        esc(row.regions.join('; ')),
        esc(row.topics.join('; ')),
        esc(row.description),
      ].join(',')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}
