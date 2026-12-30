// Runs after `vite build`: writes the static JSON API, the Atom feeds, llms.txt and the sitemap into dist/.
// Everything is derived from public/data, so nothing here is committed and nothing can drift.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAtlas, SITE } from '../mcp/atlas.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(dist)) throw new Error('dist/ is missing: run `vite build` first');

const write = (rel, content) => {
  const file = path.join(dist, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
};
const xml = (s) =>
  String(s ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const { meta, subs, entries, guides, weekly } = await loadAtlas();
const api = 'api/v1';
const slim = (x) => ({ id: x.id, name_en: x.name_en, name_zh: x.name_zh, count: x.count });

// --- JSON API: one file per domain, period and region, best entries first -------------------------------
const PER_FILE = 2000;
const collection = (kind, list, has) =>
  list.map((x) => {
    const all = entries.filter((e) => has(e, x.id));
    const rel = `${api}/${kind}/${x.id}.json`;
    write(rel, { ...slim(x), total: all.length, returned: Math.min(all.length, PER_FILE), synced: meta.generated_at, entries: all.slice(0, PER_FILE) });
    return { ...slim(x), count: all.length, url: SITE + rel };
  });
const domains = collection('domains', meta.domains, (e, id) => e.domains.includes(id));
const periods = collection('periods', meta.eras ?? [], (e, id) => e.periods.includes(id));
const regions = collection('regions', meta.regions ?? [], (e, id) => e.regions.includes(id));
write(`${api}/guides.json`, { guides });
write(`${api}/index.json`, {
  name: 'OpenHistPolIndex',
  synced: meta.generated_at,
  total: meta.total_repos,
  license: 'MIT (catalog); every entry keeps the license of its own project',
  full_catalog: `${SITE}data/repos.json`,
  guides: `${SITE}${api}/guides.json`,
  feeds: { en: `${SITE}feed.xml`, zh: `${SITE}feed.zh.xml` },
  domains,
  subfields: subs.map((s) => ({ ...slim(s), domain: s.domain })),
  periods,
  regions,
});

// --- Atom feeds of the weekly digest -------------------------------------------------------------------
const zhOf = new Map(entries.map((e) => [e.name, e.description_zh]));
for (const lang of ['en', 'zh']) {
  const zh = lang === 'zh';
  const self = SITE + (zh ? 'feed.zh.xml' : 'feed.xml');
  const items = [
    ...weekly.new_repos.slice(0, 40).map((r) => ({ r, kind: zh ? '新收录活跃' : 'Newly indexed' })),
    ...weekly.rising_repos.filter((r) => r.stars_delta > 0).slice(0, 20).map((r) => ({ r, kind: zh ? `本周 +${r.stars_delta}★` : `+${r.stars_delta}★ this week` })),
  ];
  const seen = new Set();
  const body = items
    .filter(({ r }) => !seen.has(r.full_name) && seen.add(r.full_name))
    .map(({ r, kind }) => {
      const link = `${SITE}?repo=${encodeURIComponent(r.full_name)}`;
      const recencyParts = [];
      if (r.created_date) recencyParts.push(zh ? `创建于 ${r.created_date}` : `Created ${r.created_date}`);
      if (typeof r.pushed_days === 'number' && r.pushed_days < 9000) {
        recencyParts.push(
          zh
            ? (r.pushed_days === 0 ? '今日更新' : `${r.pushed_days} 天前更新`)
            : (r.pushed_days === 0 ? 'Updated today' : `Updated ${r.pushed_days}d ago`),
        );
      }
      const descText = (zh && zhOf.get(r.full_name)) || r.desc || '';
      const summaryText = recencyParts.length ? `${descText}${descText ? ' — ' : ''}${recencyParts.join(' · ')}` : descText;
      return `  <entry>
    <id>${xml(link)}#${weekly.generated_at.slice(0, 10)}</id>
    <title>${xml(`${kind}: ${r.full_name}`)}</title>
    <link href="${xml(link)}"/>
    <updated>${weekly.generated_at}</updated>
    <summary>${xml(summaryText)}</summary>
  </entry>`;
    })
    .join('\n');
  write(
    zh ? 'feed.zh.xml' : 'feed.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${zh ? 'zh-CN' : 'en'}">
  <id>${self}</id>
  <title>${zh ? 'OpenHistPolIndex 每周更新' : 'OpenHistPolIndex weekly digest'}</title>
  <link rel="self" href="${self}"/>
  <link href="${SITE}?tab=weekly"/>
  <updated>${weekly.generated_at}</updated>
  <author><name>OpenHistPolIndex</name></author>
${body}
</feed>
`,
  );
}

// --- llms.txt and sitemap ------------------------------------------------------------------------------
write(
  'llms.txt',
  `# OpenHistPolIndex

> A bilingual (English and Chinese) atlas of ${meta.total_repos.toLocaleString('en-US')} open tools, code repositories and public datasets for history and political science. Synced every Monday; last sync ${meta.generated_at.slice(0, 10)}.

Entry descriptions are written by the projects themselves. The atlas takes no political position.

## Data

- [API index](${SITE}${api}/index.json): domains, subfields, periods and regions with counts and links
- [Research guides](${SITE}${api}/guides.json): ${guides.length} step-by-step guides that name tools and datasets
- [Full catalog](${SITE}data/repos.json): columnar JSON, about ${Math.round(fs.statSync(path.join(root, 'public/data/repos.json')).size / 1048576)} MB
- [Atom feed](${SITE}feed.xml): newly indexed active and rising entries of the last sync

## Domains

${domains.map((d) => `- [${d.name_en}](${d.url}): ${d.count.toLocaleString('en-US')} entries`).join('\n')}

## Periods

${periods.map((d) => `- [${d.name_en}](${d.url}): ${d.count.toLocaleString('en-US')} entries`).join('\n')}

## Regions

${regions.map((d) => `- [${d.name_en}](${d.url}): ${d.count.toLocaleString('en-US')} entries`).join('\n')}

## Links into the site

- One entry: ${SITE}?repo=mittagessen%2Fkraken
- A filtered list: ${SITE}?domain=elections-voting&region=latin-america
- A guide: ${SITE}?tab=guides&guide=text-as-data
`,
);
const pages = ['', '?tab=guides', ...guides.map((g) => `?tab=guides&guide=${g.id}`), '?tab=weekly', '?tab=insights', ...domains.map((d) => `?domain=${d.id}`)];
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${xml(SITE + p)}</loc><lastmod>${meta.generated_at.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`,
);
const kb = (rel) => Math.round(fs.statSync(path.join(dist, rel)).size / 1024);
console.log(`Site extras: ${domains.length} domain, ${periods.length} period and ${regions.length} region files, 2 feeds, llms.txt (index ${kb(`${api}/index.json`)} KB, largest domain ${Math.max(...domains.map((d) => kb(`${api}/domains/${d.id}.json`)))} KB)`);
