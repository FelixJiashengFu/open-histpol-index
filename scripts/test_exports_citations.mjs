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
const { buildExportRow, exportReposAsCsv, exportReposAsJson } = await importTsModule('src/data/searchEngine.ts');
const { buildEntryCitations, extractDoi } = await importTsModule('src/data/citations.ts');

const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/data/meta.json'), 'utf8'));
const raw = JSON.parse(fs.readFileSync(path.join(root, 'public/data/repos.json'), 'utf8'));

function parseCsvLine(line) {
  const cells = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      i++;
      let cell = '';
      while (i < line.length) {
        if (line[i] === '"' && line[i + 1] === '"') {
          cell += '"';
          i += 2;
        } else if (line[i] === '"') {
          i++;
          break;
        } else {
          cell += line[i++];
        }
      }
      cells.push(cell);
      if (line[i] === ',') i++;
    } else {
      const next = line.indexOf(',', i);
      if (next === -1) {
        cells.push(line.slice(i));
        break;
      }
      cells.push(line.slice(i, next));
      i = next + 1;
    }
  }
  if (line.endsWith(',')) cells.push('');
  return cells;
}

const sampleCatalog = hydrateCatalog(
  meta,
  {
    v: 2,
    fields: raw.fields,
    rows: [
      [
        'org/normal-repo',
        '=SUM(1,2) Historical election dataset',
        42,
        5,
        0,
        1,
        15,
        '2022-03-14',
        0,
        0,
        0b11,
        [0, 1],
        1,
        ['elections', 'history'],
        'https://example.org',
        'v1.2.0',
        3,
        85,
        0,
        'https://github.com/org/normal-repo',
        'pip install normal-repo',
        0b1,
        0b1,
      ],
      [
        'dataverse:ParlGov Release',
        'Parliament and elections data',
        12,
        0,
        0,
        1,
        9999,
        '',
        32,
        1,
        0b10,
        [2],
        1,
        ['parliaments', 'parties'],
        '',
        '',
        0,
        70,
        meta.platforms.findIndex((p) => p.id === 'dataverse'),
        'https://doi.org/10.7910/DVN/CZFMNF',
        '',
        0,
        0,
      ],
    ],
  },
  {}
);

test('buildExportRow sanitizes pushedDays >= 9999 and includes shared catalog fields', () => {
  const [normal, sentinel] = sampleCatalog.repos;
  const normalRow = buildExportRow(sampleCatalog, normal);
  assert.equal(normalRow.pushed_days_ago, 15);
  assert.equal(normalRow.created_date, '2022-03-14');
  assert.equal(normalRow.primary_domain, sampleCatalog.domainIdByIdx[0]);
  assert.deepEqual(normalRow.domains, [sampleCatalog.domainIdByIdx[0], sampleCatalog.domainIdByIdx[1]]);
  assert.deepEqual(normalRow.subfields, [sampleCatalog.subcategories[0].id, sampleCatalog.subcategories[1].id]);
  assert.deepEqual(normalRow.topics, ['elections', 'history']);

  const sentinelRow = buildExportRow(sampleCatalog, sentinel);
  assert.equal(sentinelRow.pushed_days_ago, null);
  assert.equal(sentinelRow.created_date, '');
  assert.equal(sentinelRow.primary_domain, sampleCatalog.domainIdByIdx[1]);
  assert.deepEqual(sentinelRow.domains, [sampleCatalog.domainIdByIdx[1]]);
  assert.deepEqual(sentinelRow.subfields, [sampleCatalog.subcategories[2].id]);
  assert.deepEqual(sentinelRow.topics, ['parliaments', 'parties']);
});

test('exportReposAsCsv and exportReposAsJson share schema, sanitize 9999, and preserve BOM/formula escaping', () => {
  const jsonText = exportReposAsJson(sampleCatalog, sampleCatalog.repos);
  const jsonRows = JSON.parse(jsonText);
  assert.equal(jsonRows.length, 2);
  assert.equal(jsonRows[0].pushed_days_ago, 15);
  assert.equal(jsonRows[1].pushed_days_ago, null);
  for (const field of ['primary_domain', 'domains', 'subfields', 'topics', 'created_date', 'pushed_days_ago']) {
    assert.ok(field in jsonRows[0], `JSON missing ${field}`);
  }

  const csvText = exportReposAsCsv(sampleCatalog, sampleCatalog.repos);
  assert.ok(csvText.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
  const lines = csvText.slice(1).split('\r\n');
  assert.equal(lines.length, 3);
  const headers = lines[0].split(',');
  for (const field of ['primary_domain', 'domains', 'subfields', 'topics', 'created_date', 'pushed_days_ago']) {
    assert.ok(headers.includes(field), `CSV missing header ${field}`);
  }
  assert.deepEqual(headers, Object.keys(jsonRows[0]), 'CSV headers must align with JSON keys');

  const row0 = parseCsvLine(lines[1]);
  const row1 = parseCsvLine(lines[2]);
  const pushedIdx = headers.indexOf('pushed_days_ago');
  const descIdx = headers.indexOf('description');
  const createdIdx = headers.indexOf('created_date');
  const topicsIdx = headers.indexOf('topics');

  assert.equal(row0[pushedIdx], '15');
  assert.equal(row1[pushedIdx], '', 'CSV must emit empty string for pushedDays >= 9999');
  assert.equal(row0[createdIdx], '2022-03-14');
  assert.equal(row0[topicsIdx], 'elections; history');
  assert.ok(row0[descIdx].startsWith("'=SUM(1,2)"), 'CSV must keep spreadsheet formula escaping');
});

test('extractDoi matches doi.org and Zenodo record/records URLs', () => {
  assert.equal(extractDoi('https://doi.org/10.7910/DVN/CZFMNF'), '10.7910/DVN/CZFMNF');
  assert.equal(extractDoi('https://zenodo.org/records/187558'), '10.5281/zenodo.187558');
  assert.equal(extractDoi('https://zenodo.org/record/15980/'), '10.5281/zenodo.15980');
  assert.equal(extractDoi('https://www.zenodo.org/records/46633?token=abc'), '10.5281/zenodo.46633');
  assert.equal(extractDoi('https://example.org/records/12345'), null);
});

test('buildEntryCitations handles non-GitHub forge owners, platformNameEn fallback, and pushedDays year fallback', () => {
  const base = sampleCatalog.repos[1];
  const fixedNow = Date.UTC(2026, 6, 1); // 2026-07-01

  // Non-GitHub entry without forge URL -> falls back to platformNameEn; pushedDays=9999 -> omit BibTeX year, APA n.d.
  const dvCite = buildEntryCitations(
    { ...base, platformNameEn: 'Dataverse', createdDate: '', pushedDays: 9999 },
    fixedNow
  );
  assert.ok(dvCite.bibtex.includes('author = {Dataverse}'), `Expected platform fallback author: ${dvCite.bibtex}`);
  assert.ok(!dvCite.bibtex.includes('year = {'), `Expected year omitted when pushedDays>=9999: ${dvCite.bibtex}`);
  assert.ok(dvCite.apa.includes('Dataverse. (n.d.).'), `Expected APA (n.d.): ${dvCite.apa}`);

  // Non-GitHub entry without createdDate but with pushedDays < 9999 -> derives fallback year
  const pushedCite = buildEntryCitations(
    { ...base, platformNameEn: 'Zenodo', url: 'https://zenodo.org/records/187558', createdDate: '', pushedDays: 400 },
    fixedNow
  );
  assert.equal(pushedCite.doi, '10.5281/zenodo.187558');
  assert.ok(pushedCite.bibtex.includes('doi = {10.5281/zenodo.187558}'));
  assert.ok(pushedCite.bibtex.includes('year = {2025}'), `Expected derived fallback year 2025: ${pushedCite.bibtex}`);
  assert.ok(pushedCite.apa.includes('Zenodo. (2025).'), `Expected APA year 2025: ${pushedCite.apa}`);

  // Non-GitHub forge URL -> extracts owner segment from URL
  const codebergCite = buildEntryCitations(
    {
      ...base,
      fullName: 'sshoc:hist-archive-tool',
      fullNameLower: 'sshoc:hist-archive-tool',
      platformId: 'registries',
      platformNameEn: 'SSH Open Marketplace',
      url: 'https://codeberg.org/archival-lab/hist-archive-tool',
      createdDate: '2024-02-01',
      pushedDays: 10,
    },
    fixedNow
  );
  assert.ok(codebergCite.bibtex.includes('author = {archival-lab}'), `Expected forge owner author: ${codebergCite.bibtex}`);
  assert.ok(codebergCite.bibtex.includes('year = {2024}'));

  // Self-hosted GitLab with host prefix in fullName -> clean owner without host prefix
  const humaNumCite = buildEntryCitations(
    {
      ...base,
      fullName: 'gitlab.huma-num.fr:biblissima/mirador-biblissima',
      fullNameLower: 'gitlab.huma-num.fr:biblissima/mirador-biblissima',
      platformId: 'gitlab',
      platformNameEn: 'GitLab',
      url: 'https://gitlab.huma-num.fr/biblissima/mirador-biblissima',
      createdDate: '2023-05-01',
      pushedDays: 20,
    },
    fixedNow
  );
  assert.ok(humaNumCite.bibtex.includes('author = {biblissima}'), `Expected clean GitLab owner: ${humaNumCite.bibtex}`);
});
