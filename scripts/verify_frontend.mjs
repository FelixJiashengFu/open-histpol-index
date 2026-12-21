import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const root = process.cwd();

async function importTsModule(relPath) {
  const absPath = path.join(root, relPath);
  try {
    return await import(pathToFileURL(absPath).href);
  } catch {
    // Fallback bundling relative TypeScript imports via esbuild
    const { build } = await import('esbuild');
    const res = await build({
      entryPoints: [absPath],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'neutral',
      mainFields: ['module', 'main'],
    });
    const code = res.outputFiles[0].text;
    const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
    return await import(dataUrl);
  }
}

const { hydrateCatalog } = await importTsModule('src/data/loadCatalog.ts');
const {
  DEFAULT_FILTERS,
  SEARCH_OPERATOR_CHIPS,
  extractHighlightTerms,
  filterAndSortRepos,
  isSearchTokenActive,
  parseSearchQuery,
  toggleSearchToken,
} = await importTsModule('src/data/searchEngine.ts');
const { getBilingualDescription } = await importTsModule('src/data/bilingualDesc.ts');
const { safeHttpUrl } = await importTsModule('src/data/safeUrl.ts');

const metaPath = path.join(root, 'public/data/meta.json');
const reposPath = path.join(root, 'public/data/repos.json');
const descZhPath = path.join(root, 'public/data/desc_zh.json');

if (!fs.existsSync(metaPath) || !fs.existsSync(reposPath) || !fs.existsSync(descZhPath)) {
  console.error('FAIL: public/data/meta.json, repos.json, or desc_zh.json is missing.');
  process.exit(1);
}

const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const raw = JSON.parse(fs.readFileSync(reposPath, 'utf8'));
const descZhMap = JSON.parse(fs.readFileSync(descZhPath, 'utf8'));

const failures = [];
const latencies = [];

function fail(msg) {
  failures.push(msg);
  console.error(`FAIL: ${msg}`);
}

// 0a. Backward-compatibility check: 18-column v1 row without meta.platforms
{
  const v1Meta = { ...meta };
  delete v1Meta.platforms;
  const v1Row = Array.isArray(raw.rows[0]) ? (raw.rows.find((row) => Number(row[18] || 0) === 0) || raw.rows[0]).slice(0, 18) : ['org/demo', 'desc', 10, 1, 0, 0, 5, '2025-01-01', 0, 0, 1, [], 1, [], '', '', 0, 50];
  const v1Cat = hydrateCatalog(v1Meta, { v: 1, fields: [], rows: [v1Row] });
  const r0 = v1Cat.repos[0];
  if (!r0 || r0.platformId !== 'github' || r0.isNonGithub !== false || !r0.url.startsWith('https://github.com/')) {
    fail('v1 18-column backward compatibility hydration failed');
  }
}

// 0b. Hydrate real v2 catalog with curated desc_zh.json
const tHydrate0 = performance.now();
const catalog = hydrateCatalog(meta, raw, descZhMap);
const hydrateMs = performance.now() - tHydrate0;

const populatedPlatforms = catalog.platforms.filter((p) => p.count > 0);
console.log(
  `Hydrated v${raw.v || 1} catalog: ${catalog.repos.length.toLocaleString()} entries (${populatedPlatforms.length}/${catalog.platforms.length} populated platforms, ${meta.domains.length} domains, ${catalog.subcategories.length} subcategories) in ${hydrateMs.toFixed(2)} ms`
);

function runQuery(label, patch) {
  const filters = { ...DEFAULT_FILTERS, ...patch };
  const t0 = performance.now();
  const hits = filterAndSortRepos(catalog, filters);
  const dt = performance.now() - t0;
  latencies.push({ label, dt, count: hits.length });
  console.log(`  [${label}] ${hits.length.toLocaleString()} hits in ${dt.toFixed(2)} ms`);
  if (dt >= 60) {
    fail(`Search latency >= 60ms for [${label}]: ${dt.toFixed(2)} ms`);
  }
  return { hits, dt };
}

// 1. Catalog & v2 hydration integrity
if (catalog.repos.length === 0) {
  fail('Catalog has 0 repositories');
}
if (!Array.isArray(meta.platforms) || meta.platforms.length < 10) {
  fail(`Expected >= 10 platforms in meta.platforms, found ${meta.platforms?.length ?? 0}`);
}
if (populatedPlatforms.length < 10) {
  fail(`Expected >= 10 populated platforms, found ${populatedPlatforms.length}`);
}
const missingMeta = catalog.repos.filter((r) => !r.searchMetaLower || r.searchMetaLower.trim().length === 0).length;
if (missingMeta > 0) {
  fail(`${missingMeta} entries are missing pre-lowercased searchMetaLower`);
}
const missingUrl = catalog.repos.filter((r) => !r.url || !r.url.startsWith('http')).length;
if (missingUrl > 0) {
  fail(`${missingUrl} entries are missing valid http(s) url after hydration`);
}

// 2. Exact-name flagship lookups across domains
for (const [q, slug] of [
  ['quanteda', 'quanteda/quanteda'],
  ['kraken', 'mittagessen/kraken'],
  ['mirador', 'projectmirador/mirador'],
  ['gerrychain', 'mggg/gerrychain'],
  ['gramps', 'gramps-project/gramps'],
]) {
  const { hits } = runQuery(`q="${q}"`, { q });
  if (!hits.slice(0, 10).some((r) => r.fullNameLower === slug)) {
    fail(`Searching "${q}" did not return ${slug} in the top 10`);
  }
}

// 3. Multi-term query must return a flagship
const { hits: ttdHits } = runQuery('q="text analysis r"', { q: 'text analysis r' });
if (!ttdHits.some((r) => r.fullNameLower === 'quanteda/quanteda' || r.fullNameLower === 'quanteda/quanteda.textmodels')) {
  fail('Searching "text analysis r" did not return quanteda');
}

// 4. Bilingual Chinese search "手写识别" must return HTR flagships
const { hits: htrZhHits } = runQuery('q="手写识别"', { q: '手写识别' });
if (htrZhHits.length === 0 || !htrZhHits.some((r) => r.fullNameLower === 'mittagessen/kraken')) {
  fail('Searching "手写识别" did not include kraken');
}

// 5. Additional bilingual & abbreviation queries
for (const term of ['选举', '议会', '档案', '地名辞典', '冲突事件']) {
  const { hits } = runQuery(`q="${term}"`, { q: term });
  if (hits.length === 0) {
    fail(`Bilingual/domain search "${term}" returned 0 repos`);
  }
}

// 6. Multi-platform benchmarks: GitLab, CRAN, Stata, Dataverse, Zenodo, Hugging Face, lessons, academic sites
const nonGhChecks = [
  ['platform:gitlab', (r) => r.platformId === 'gitlab'],
  ['platform:cran', (r) => r.platformId === 'cran'],
  ['platform:stata', (r) => r.platformId === 'stata'],
  ['platform:dataverse', (r) => r.platformId === 'dataverse'],
  ['platform:lessons', (r) => r.platformId === 'lessons'],
  ['zenodo', (r) => r.platformId === 'zenodo'],
  ['huggingface', (r) => r.platformId === 'huggingface'],
  ['v-dem', (r) => r.platformId === 'academic-web'],
];
for (const [q, pred] of nonGhChecks) {
  const { hits } = runQuery(`q="${q}"`, { q });
  if (!hits.some(pred)) {
    fail(`Searching "${q}" did not return the expected non-GitHub entry`);
  }
}

// 7. Quick Presets: Niche Gems & Beyond GitHub
const { hits: nicheHits } = runQuery('preset="niche"', { preset: 'niche' });
if (nicheHits.length === 0 || nicheHits.some((r) => r.stars >= 60 || r.isArchived)) {
  fail('Niche Gems preset returned no entries or leaked >=60★ / archived entries');
}

const { hits: beyondHits } = runQuery('preset="beyond-github"', { preset: 'beyond-github' });
if (beyondHits.length === 0) {
  fail('Beyond GitHub preset returned 0 entries');
}
const nonGhPlatformsInHits = new Set(beyondHits.map((r) => r.platformId));
if (beyondHits.some((r) => !r.isNonGithub || r.platformId === 'github')) {
  fail('Beyond GitHub preset leaked GitHub entries');
}
if (nonGhPlatformsInHits.size < 8) {
  fail(`Expected >= 8 non-GitHub platforms in beyond-github preset, got ${nonGhPlatformsInHits.size}`);
}
console.log(`  [beyond-github platforms] ${nonGhPlatformsInHits.size} non-GitHub platforms active`);

// 8. Platform facet filter
const { hits: platGitlabHits } = runQuery('platform="gitlab"', { platform: 'gitlab' });
if (platGitlabHits.length === 0 || platGitlabHits.some((r) => r.platformId !== 'gitlab')) {
  fail('Platform filter "gitlab" failed');
}

// 9. All 14 domains must have matches
if (meta.domains.length !== 14) {
  fail(`Expected 14 domains in meta.json, found ${meta.domains.length}`);
}
let minDomainHits = Infinity;
let minDomainId = '';
for (const dom of meta.domains) {
  const t0 = performance.now();
  const hits = filterAndSortRepos(catalog, { ...DEFAULT_FILTERS, domain: dom.id });
  const dt = performance.now() - t0;
  latencies.push({ label: `domain=${dom.id}`, dt, count: hits.length });
  if (hits.length === 0) {
    fail(`Domain "${dom.id}" (${dom.name_en}) has 0 active matches`);
  }
  if (dt >= 60) {
    fail(`Domain filter latency >= 60ms for ${dom.id}: ${dt.toFixed(2)} ms`);
  }
  if (hits.length < minDomainHits) {
    minDomainHits = hits.length;
    minDomainId = dom.id;
  }
}
console.log(
  `  [all 14 domains] populated (smallest active domain: ${minDomainId} = ${minDomainHits.toLocaleString()} entries)`
);

const maxLatency = Math.max(...latencies.map((l) => l.dt));
const avgLatency = latencies.reduce((acc, l) => acc + l.dt, 0) / latencies.length;

console.log(
  `Latency summary across ${latencies.length} real queries: avg=${avgLatency.toFixed(2)} ms, max=${maxLatency.toFixed(2)} ms (limit < 60ms)`
);

// 7. Bilingual description engine check (curated + synthesized long-tail)
for (const slug of ['quanteda/quanteda', 'mittagessen/kraken', 'academic:v-dem varieties of democracy', 'academic:correlates of war']) {
  const rec = catalog.repos.find((r) => r.fullNameLower === slug);
  if (!rec) {
    fail(`Missing bilingual check repo: ${slug}`);
  } else {
    const bi = getBilingualDescription(rec, catalog, catalog.descZhMap);
    if (!/[\u4e00-\u9fff]/.test(bi.zh) || !bi.en) {
      fail(`Bilingual description invalid for ${slug}: zh=${bi.zh}`);
    }
  }
}
const uncurated = catalog.repos.find((r) => !descZhMap[r.fullNameLower] && r.desc.length > 10);
if (!uncurated) {
  fail('Could not find uncurated long-tail repo for bilingual synthesis test');
} else {
  const biLong = getBilingualDescription(uncurated, catalog, catalog.descZhMap);
  if (!/[\u4e00-\u9fff]/.test(biLong.zh)) {
    fail(`Synthesized Chinese description failed for ${uncurated.fullName}`);
  }
  console.log(`  [bilingual sample] ${uncurated.fullName} -> ${biLong.zh}`);
}

// 10. Structured search operators & bilingual synonym expansion
const { hits: opLangStarsHits } = runQuery('q="lang:python stars:>500"', { q: 'lang:python stars:>500' });
if (
  opLangStarsHits.length === 0 ||
  opLangStarsHits.some((r) => r.langLower !== 'python' || r.stars <= 500)
) {
  fail('Operator query lang:python stars:>500 returned invalid records');
}

const { hits: opLicHits } = runQuery('q="license:mit"', { q: 'license:mit' });
if (opLicHits.length === 0 || opLicHits.some((r) => !r.licenseLower.includes('mit'))) {
  fail('Operator query license:mit returned invalid records');
}

const { hits: opNegHits } = runQuery('q="election -awesome -archived"', {
  q: 'election -awesome -archived',
  hideArchived: false,
});
if (opNegHits.length === 0 || opNegHits.some((r) => r.isArchived || r.fullNameLower.includes('awesome'))) {
  fail('Negation operator -awesome -archived leaked excluded entries');
}

const { hits: opPlatHits } = runQuery('q="platform:cran election"', { q: 'platform:cran election' });
if (!opPlatHits.some((r) => r.platformId === 'cran')) {
  fail('Operator query platform:cran election missed CRAN entries');
}

for (const zhQ of ['选举', '议会', '文本即数据', '历史地图']) {
  const { hits: synHits } = runQuery(`zh-synonym="${zhQ}"`, { q: zhQ });
  if (synHits.length === 0) {
    fail(`Bilingual synonym query "${zhQ}" returned 0 hits`);
  }
}

// 10b. Negated operators, star ranges, quoted values, Chinese exclusions, operator chips & highlights
{
  const { hits: negLangHits } = runQuery('q="election -lang:python"', { q: 'election -lang:python' });
  if (negLangHits.length === 0 || negLangHits.some((r) => r.langLower === 'python')) {
    fail('Negated operator -lang:python returned empty or leaked Python entries');
  }

  const { hits: negLangRHits } = runQuery('q="election -lang:r"', { q: 'election -lang:r' });
  if (negLangRHits.length === 0 || negLangRHits.some((r) => r.langLower === 'r')) {
    fail('Negated operator -lang:r returned empty or leaked R entries');
  }

  const { hits: negPlatHits } = runQuery('q="election -platform:github"', { q: 'election -platform:github' });
  if (negPlatHits.length === 0 || negPlatHits.some((r) => r.platformId === 'github')) {
    fail('Negated operator -platform:github returned empty or leaked GitHub entries');
  }

  const { hits: negLicHits } = runQuery('q="election -license:mit"', { q: 'election -license:mit' });
  if (negLicHits.length === 0 || negLicHits.some((r) => r.licenseLower.includes('mit'))) {
    fail('Negated operator -license:mit returned empty or leaked MIT entries');
  }

  const firstDom = meta.domains[0];
  const { hits: negDomHits } = runQuery(`q="-domain:${firstDom.id}"`, { q: `-domain:${firstDom.id}` });
  const firstDomBit = 1 << catalog.domainIdxById[firstDom.id];
  if (negDomHits.length === 0 || negDomHits.some((r) => (r.searchDomMask & firstDomBit) !== 0)) {
    fail(`Negated operator -domain:${firstDom.id} leaked excluded domain entries`);
  }

  const { hits: starRangeHits } = runQuery('q="stars:100..500"', { q: 'stars:100..500' });
  if (
    starRangeHits.length === 0 ||
    starRangeHits.some((r) => r.metric === 'citations' || r.stars < 100 || r.stars > 500)
  ) {
    fail('Star range operator stars:100..500 returned invalid records');
  }

  const { hits: starOpenMinHits } = runQuery('q="lang:python stars:200.."', { q: 'lang:python stars:200..' });
  if (starOpenMinHits.length === 0 || starOpenMinHits.some((r) => r.metric === 'citations' || r.stars < 200)) {
    fail('Open-ended star range stars:200.. returned invalid records');
  }

  const { hits: starOpenMaxHits } = runQuery('q="lang:python stars:..50"', { q: 'lang:python stars:..50' });
  if (starOpenMaxHits.length === 0 || starOpenMaxHits.some((r) => r.metric === 'citations' || r.stars > 50)) {
    fail('Open-ended star range stars:..50 returned invalid records');
  }

  // Quoted operator values
  const pqQuoted = parseSearchQuery('lang:"Jupyter Notebook" domain:"' + firstDom.name_en + '" -license:"Apache-2.0"', catalog);
  if (
    pqQuoted.opLang !== 'jupyter notebook' ||
    pqQuoted.opDomainBit !== firstDomBit ||
    !pqQuoted.negLicenses.includes('apache-2.0')
  ) {
    fail(`Quoted operator parsing failed: ${JSON.stringify(pqQuoted)}`);
  }

  const { hits: quotedLangHits } = runQuery('q=\'lang:"jupyter notebook"\'', { q: 'lang:"jupyter notebook"' });
  if (quotedLangHits.length === 0 || quotedLangHits.some((r) => !r.langLower.includes('jupyter notebook'))) {
    fail('Quoted operator query lang:"jupyter notebook" returned invalid records');
  }

  // Chinese exclusion matching curated Chinese descriptions and structured facets
  const kraken = catalog.repos.find((r) => r.fullNameLower === 'mittagessen/kraken');
  const krakenZh = kraken ? descZhMap[kraken.fullNameLower] || '' : '';
  const zhTokenMatch = krakenZh.match(/[\u4e00-\u9fff]{2,3}/);
  if (!kraken || !zhTokenMatch) {
    fail('Could not locate curated Chinese description token for exclusion check');
  } else {
    const zhExcl = zhTokenMatch[0];
    const { hits: zhExclHits } = runQuery(`q="kraken -${zhExcl}"`, { q: `kraken -${zhExcl}` });
    if (zhExclHits.some((r) => r.fullNameLower === 'mittagessen/kraken')) {
      fail(`Chinese description exclusion -${zhExcl} failed to exclude mittagessen/kraken`);
    }
  }

  const facetZhExcl = firstDom.name_zh.slice(0, 2);
  const { hits: facetExclHits } = runQuery(`q="-${facetZhExcl}"`, { q: `-${facetZhExcl}` });
  if (facetExclHits.some((r) => (r.searchDomMask & firstDomBit) !== 0)) {
    fail(`Chinese facet exclusion -${facetZhExcl} leaked records from domain ${firstDom.name_zh}`);
  }

  // Operator chips & toggleSearchToken
  if (SEARCH_OPERATOR_CHIPS.some((c) => c.label.includes('-archived'))) {
    fail('SEARCH_OPERATOR_CHIPS should not include redundant -archived chip');
  }
  const bilingualChip = SEARCH_OPERATOR_CHIPS.find((c) => c.label.includes('选举'));
  if (!bilingualChip || bilingualChip.token('zh') !== '选举' || bilingualChip.token('en') !== 'election') {
    fail('Bilingual election chip does not resolve to 选举 (zh) / election (en)');
  }
  const appended = toggleSearchToken('选举', 'lang:python');
  const toggledOff = toggleSearchToken(appended, 'lang:python');
  if (appended !== '选举 lang:python' || toggledOff !== '选举' || !isSearchTokenActive(appended, 'lang:python')) {
    fail(`toggleSearchToken failed: appended="${appended}", toggledOff="${toggledOff}"`);
  }

  // Positive-only highlight extraction
  const hl1 = extractHighlightTerms('选举 lang:python stars:100..500 -lang:r -awesome -"machine learning" "digital history"');
  if (
    hl1.length !== 2 ||
    hl1[0] !== '选举' ||
    hl1[1] !== 'digital history' ||
    hl1.some((t) => t.includes(':') || t.startsWith('-'))
  ) {
    fail(`extractHighlightTerms returned unexpected terms: ${JSON.stringify(hl1)}`);
  }
  const hl2 = extractHighlightTerms('lang:python -term platform:gitlab');
  if (hl2.length !== 0) {
    fail(`extractHighlightTerms should return empty for operator/negation-only query, got ${JSON.stringify(hl2)}`);
  }
}

// 11. safeHttpUrl hardening edge cases
const safeOk = safeHttpUrl('https://cran.r-project.org/web/packages/') === 'https://cran.r-project.org/web/packages/';
const safeLocal = safeHttpUrl('http://localhost:3000/app') === 'http://localhost:3000/app';
const safeBadJs = safeHttpUrl('javascript:alert(1)') === '';
const safeBadProtoRel = safeHttpUrl('//evil.example.com') === '';
const safeBadAuth = safeHttpUrl('https://user:pass@example.com') === '';
const safeBadNoDot = safeHttpUrl('https://invalidhost/path') === '';
const safeBadSpace = safeHttpUrl('http://bad url.com') === '';
const safeBadTag = safeHttpUrl('<script>alert(1)</script>') === '';
const safeSiciDoi = safeHttpUrl('https://doi.org/10.1002/(sici)1096-987x(199803)19:4<377::aid-jcc1>3.0.co;2-p').startsWith('https://doi.org/10.1002/');
if (!safeOk || !safeLocal || !safeBadJs || !safeBadProtoRel || !safeBadAuth || !safeBadNoDot || !safeBadSpace || !safeBadTag || !safeSiciDoi) {
  fail('safeHttpUrl security/sanitization edge check failed');
}

if (failures.length > 0) {
  console.error(`\nFAILED: ${failures.length} frontend v2 verification check(s) failed.`);
  process.exit(1);
}

console.log(
  'PASS: multi-platform hydration, flagship lookups, GitLab, CRAN, Stata, Dataverse, Programming Historian, Zenodo, Hugging Face, academic sites, Beyond GitHub, bilingual search, 14 domains, and latency (<60ms) verified.'
);
