import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const root = process.cwd();

async function importTsModule(relPath) {
  const absPath = path.join(root, relPath);
  try {
    return await import(pathToFileURL(absPath).href);
  } catch {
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
  getBilingualDescription,
  resolveDisplayDescription,
  resolveFallbackDescription,
} = await importTsModule('src/data/bilingualDesc.ts');

function makeMockCatalog(curatedZh = {}) {
  return {
    meta: {
      domains: [
        {
          id: 'political-text',
          name_zh: '政治文本与话语分析',
          name_en: 'Political Text & Discourse Analysis',
          count: 1,
          subcategories: [
            {
              id: 'text-as-data',
              name_zh: '定量文本分析',
              name_en: 'Text as Data',
              count: 1,
            },
          ],
        },
      ],
      platforms: [],
      sources: [],
      languages: [],
      licenses: [],
      total_repos: 1,
      generated_at: '2026-01-01T00:00:00Z',
    },
    subcategories: [
      {
        id: 'text-as-data',
        name_zh: '定量文本分析',
        name_en: 'Text as Data',
        count: 1,
      },
    ],
    platforms: [],
    domainIdxById: { 'political-text': 0 },
    subIdxById: { 'text-as-data': 0 },
    sourceIdxById: {},
    platformIdxById: {},
    repos: [],
    repoByNameLower: new Map(),
    descZhMap: curatedZh,
  };
}

function makeMockRepo(overrides = {}) {
  const fullName = overrides.fullName || 'org/sample-tool';
  return {
    id: overrides.id ?? 1,
    fullName,
    fullNameLower: fullName.toLowerCase(),
    desc: overrides.desc ?? 'Quantitative analysis of parliamentary speeches.',
    stars: 42,
    forks: 5,
    starsDelta: 0,
    language: 'Python',
    langLower: 'python',
    license: 'MIT',
    licenseLower: 'mit',
    pushedDays: 10,
    createdDate: '2025-01-01',
    domMask: 1,
    primaryDomIdx: 0,
    subIdxs: [0],
    srcMask: 1,
    topics: ['parliament', 'nlp'],
    topicsLower: 'parliament nlp',
    homepage: '',
    releaseTag: '',
    quality: 75,
    isArchived: false,
    isNew: false,
    isNicheGem: true,
    isJoss: false,
    isAwesome: false,
    platformId: 'github',
    platformNameZh: 'GitHub',
    platformNameEn: 'GitHub',
    isNonGithub: false,
    url: `https://github.com/${fullName}`,
    installCmd: '',
    metric: 'stars',
    searchMetaLower: `${fullName.toLowerCase()}`,
    ...overrides,
  };
}

test('Combo 1: curated Chinese + non-empty English description', () => {
  const curated = { 'org/curated': '用于议会文本定量分析的开源工具包。' };
  const catalog = makeMockCatalog(curated);
  const repo = makeMockRepo({
    id: 101,
    fullName: 'org/curated',
    desc: 'Quantitative analysis of parliamentary speeches.',
  });

  const bi = getBilingualDescription(repo, catalog, curated);
  assert.equal(bi.hasCuratedZh, true);
  assert.equal(bi.originalIsZh, false);

  // zh + bilingual on
  const zhBi = resolveDisplayDescription(repo, catalog, 'zh', true);
  assert.deepEqual(zhBi.primary, {
    text: '用于议会文本定量分析的开源工具包。',
    tag: null,
    isSynthetic: false,
  });
  assert.deepEqual(zhBi.secondary, {
    text: 'Quantitative analysis of parliamentary speeches.',
    tag: 'EN',
    isSynthetic: false,
  });

  // zh + bilingual off
  const zhMono = resolveDisplayDescription(repo, catalog, 'zh', false);
  assert.deepEqual(zhMono.primary, {
    text: '用于议会文本定量分析的开源工具包。',
    tag: null,
    isSynthetic: false,
  });
  assert.equal(zhMono.secondary, null);

  // en + bilingual on
  const enBi = resolveDisplayDescription(repo, catalog, 'en', true);
  assert.deepEqual(enBi.primary, {
    text: 'Quantitative analysis of parliamentary speeches.',
    tag: null,
    isSynthetic: false,
  });
  assert.deepEqual(enBi.secondary, {
    text: '用于议会文本定量分析的开源工具包。',
    tag: '中',
    isSynthetic: false,
  });

  // en + bilingual off
  const enMono = resolveDisplayDescription(repo, catalog, 'en', false);
  assert.deepEqual(enMono.primary, {
    text: 'Quantitative analysis of parliamentary speeches.',
    tag: null,
    isSynthetic: false,
  });
  assert.equal(enMono.secondary, null);
});

test('Combo 1b: curated Chinese + empty upstream description', () => {
  const curated = { 'org/curated-empty': '历史档案数字化整理工具。' };
  const catalog = makeMockCatalog(curated);
  const repo = makeMockRepo({
    id: 102,
    fullName: 'org/curated-empty',
    desc: '   ',
  });

  for (const bilingualDesc of [true, false]) {
    const zh = resolveDisplayDescription(repo, catalog, 'zh', bilingualDesc);
    assert.deepEqual(zh.primary, {
      text: '历史档案数字化整理工具。',
      tag: null,
      isSynthetic: false,
    });
    assert.equal(zh.secondary, null);

    const en = resolveDisplayDescription(repo, catalog, 'en', bilingualDesc);
    assert.deepEqual(en.primary, {
      text: '历史档案数字化整理工具。',
      tag: '中',
      isSynthetic: false,
    });
    assert.equal(en.secondary, null);
  }
});

test('Combo 2: original CJK upstream description (not curated)', () => {
  const catalog = makeMockCatalog({});
  const repo = makeMockRepo({
    id: 201,
    fullName: 'org/original-zh',
    desc: '基于深度学习的中国历史文献手写识别工具。',
  });

  const bi = getBilingualDescription(repo, catalog, {});
  assert.equal(bi.hasCuratedZh, false);
  assert.equal(bi.originalIsZh, true);

  for (const bilingualDesc of [true, false]) {
    const zh = resolveDisplayDescription(repo, catalog, 'zh', bilingualDesc);
    assert.deepEqual(zh.primary, {
      text: '基于深度学习的中国历史文献手写识别工具。',
      tag: null,
      isSynthetic: false,
    });
    assert.equal(zh.secondary, null);

    const en = resolveDisplayDescription(repo, catalog, 'en', bilingualDesc);
    assert.deepEqual(en.primary, {
      text: '基于深度学习的中国历史文献手写识别工具。',
      tag: '中',
      isSynthetic: false,
    });
    assert.equal(en.secondary, null);
  }
});

test('Combo 3: non-curated, non-CJK, non-empty upstream description', () => {
  const catalog = makeMockCatalog({});
  const repo = makeMockRepo({
    id: 301,
    fullName: 'org/uncurated-en',
    desc: 'Create new IIIF Manifests and edit existing manifests.',
  });

  const bi = getBilingualDescription(repo, catalog, {});
  assert.equal(bi.hasCuratedZh, false);
  assert.equal(bi.originalIsZh, false);

  // zh + bilingual on: authentic EN promoted with EN tag; synthetic ZH demoted with 自动摘要
  const zhBi = resolveDisplayDescription(repo, catalog, 'zh', true);
  assert.deepEqual(zhBi.primary, {
    text: 'Create new IIIF Manifests and edit existing manifests.',
    tag: 'EN',
    isSynthetic: false,
  });
  assert.equal(zhBi.secondary?.tag, '自动摘要');
  assert.equal(zhBi.secondary?.isSynthetic, true);
  assert.equal(zhBi.secondary?.text, bi.zh);

  // zh + bilingual off: authentic EN stays in primary; synthetic ZH hidden
  const zhMono = resolveDisplayDescription(repo, catalog, 'zh', false);
  assert.deepEqual(zhMono.primary, {
    text: 'Create new IIIF Manifests and edit existing manifests.',
    tag: 'EN',
    isSynthetic: false,
  });
  assert.equal(zhMono.secondary, null);

  // en + bilingual on/off: authentic EN in primary, ZERO synthetic Chinese secondary
  for (const bilingualDesc of [true, false]) {
    const en = resolveDisplayDescription(repo, catalog, 'en', bilingualDesc);
    assert.deepEqual(en.primary, {
      text: 'Create new IIIF Manifests and edit existing manifests.',
      tag: null,
      isSynthetic: false,
    });
    assert.equal(en.secondary, null);
  }
});

test('Combo 4: non-curated, empty upstream description falls back to badged synthetic summary', () => {
  const catalog = makeMockCatalog({});
  const repo = makeMockRepo({
    id: 401,
    fullName: 'org/empty-desc',
    desc: '   ',
  });

  const bi = getBilingualDescription(repo, catalog, {});
  assert.equal(bi.hasCuratedZh, false);
  assert.equal(bi.originalIsZh, false);

  for (const bilingualDesc of [true, false]) {
    const zh = resolveDisplayDescription(repo, catalog, 'zh', bilingualDesc);
    assert.deepEqual(zh.primary, {
      text: bi.zh,
      tag: '自动摘要',
      isSynthetic: true,
    });
    assert.equal(zh.secondary, null);

    const en = resolveDisplayDescription(repo, catalog, 'en', bilingualDesc);
    assert.deepEqual(en.primary, {
      text: bi.en,
      tag: 'Auto summary',
      isSynthetic: true,
    });
    assert.equal(en.secondary, null);
  }
});

test('resolveFallbackDescription handles unmatched Weekly Digest items', () => {
  assert.deepEqual(resolveFallbackDescription('Open source GIS tool', 'zh'), {
    primary: { text: 'Open source GIS tool', tag: 'EN', isSynthetic: false },
    secondary: null,
  });
  assert.deepEqual(resolveFallbackDescription('Open source GIS tool', 'en'), {
    primary: { text: 'Open source GIS tool', tag: null, isSynthetic: false },
    secondary: null,
  });
  assert.deepEqual(resolveFallbackDescription('历史地理工具', 'zh'), {
    primary: { text: '历史地理工具', tag: null, isSynthetic: false },
    secondary: null,
  });
  assert.deepEqual(resolveFallbackDescription('历史地理工具', 'en'), {
    primary: { text: '历史地理工具', tag: '中', isSynthetic: false },
    secondary: null,
  });
  assert.deepEqual(resolveFallbackDescription('   ', 'zh'), {
    primary: null,
    secondary: null,
  });
});

test('Live catalog invariants across all indexed repositories', () => {
  const metaPath = path.join(root, 'public/data/meta.json');
  const reposPath = path.join(root, 'public/data/repos.json');
  const descZhPath = path.join(root, 'public/data/desc_zh.json');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const raw = JSON.parse(fs.readFileSync(reposPath, 'utf8'));
  const descZhMap = JSON.parse(fs.readFileSync(descZhPath, 'utf8'));
  const catalog = hydrateCatalog(meta, raw, descZhMap);

  let nonEmptyCount = 0;
  let emptyCount = 0;
  let curatedCount = 0;
  let originalZhCount = 0;

  for (const repo of catalog.repos) {
    const rawDesc = repo.desc.trim();
    const bi = getBilingualDescription(repo, catalog, catalog.descZhMap);
    if (bi.hasCuratedZh) curatedCount++;
    if (bi.originalIsZh) originalZhCount++;

    const zhBi = resolveDisplayDescription(repo, catalog, 'zh', true);
    const zhMono = resolveDisplayDescription(repo, catalog, 'zh', false);
    const enBi = resolveDisplayDescription(repo, catalog, 'en', true);
    const enMono = resolveDisplayDescription(repo, catalog, 'en', false);

    // Secondary must ALWAYS be hidden when bilingualDesc is false
    assert.equal(zhMono.secondary, null, `zhMono.secondary not null for ${repo.fullName}`);
    assert.equal(enMono.secondary, null, `enMono.secondary not null for ${repo.fullName}`);

    // English mode must NEVER render synthetic Chinese boilerplate
    assert.equal(
      enBi.secondary?.isSynthetic ?? false,
      false,
      `enBi rendered synthetic secondary for ${repo.fullName}`
    );
    if (!bi.hasCuratedZh && !bi.originalIsZh) {
      assert.equal(enBi.secondary, null, `enBi leaked Chinese secondary on non-curated ${repo.fullName}`);
    }

    if (rawDesc) {
      nonEmptyCount++;
      assert.equal(zhBi.primary?.isSynthetic, false, `zhBi primary was synthetic for ${repo.fullName}`);
      assert.equal(zhMono.primary?.isSynthetic, false, `zhMono primary was synthetic for ${repo.fullName}`);
      assert.equal(enBi.primary?.isSynthetic, false, `enBi primary was synthetic for ${repo.fullName}`);
      assert.equal(enMono.primary?.isSynthetic, false, `enMono primary was synthetic for ${repo.fullName}`);
      if (!bi.hasCuratedZh && !bi.originalIsZh) {
        assert.equal(zhBi.primary?.text, rawDesc);
        assert.equal(zhBi.primary?.tag, 'EN');
        assert.equal(zhMono.primary?.text, rawDesc);
        assert.equal(zhBi.secondary?.tag, '自动摘要');
        assert.equal(zhBi.secondary?.isSynthetic, true);
      }
    } else {
      emptyCount++;
      if (!bi.hasCuratedZh) {
        assert.equal(zhBi.primary?.tag, '自动摘要');
        assert.equal(zhBi.primary?.isSynthetic, true);
        assert.equal(enBi.primary?.tag, 'Auto summary');
        assert.equal(enBi.primary?.isSynthetic, true);
      }
    }
  }

  assert.ok(nonEmptyCount > 40000, `Expected >40k non-empty repos, got ${nonEmptyCount}`);
  assert.ok(emptyCount > 0, `Expected some empty-desc repos, got ${emptyCount}`);
  assert.ok(curatedCount > 300, `Expected >300 curated repos, got ${curatedCount}`);
  assert.ok(originalZhCount > 900, `Expected >900 original CJK repos, got ${originalZhCount}`);
});
