// Shared catalog access for the OpenHistPolIndex MCP server and CLI. No dependencies, Node 18+.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://felixjiashengfu.github.io/open-histpol-index/';
const REPO_DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data');
const CACHE = path.join(os.homedir(), '.cache', 'open-histpol-index');
const MAX_AGE_MS = 24 * 3600 * 1000;
const FILES = ['meta.json', 'repos.json', 'desc_zh.json', 'guides.json', 'weekly_changelog.json'];

/** Where the data comes from: OHP_DATA_DIR, this repository's checkout, or the website (cached for a day). */
async function readFile(name) {
  const local = [process.env.OHP_DATA_DIR, REPO_DATA].filter(Boolean).map((d) => path.join(d, name)).find((p) => fs.existsSync(p));
  if (local) return fs.readFileSync(local, 'utf8');
  const cached = path.join(CACHE, name);
  const fresh = fs.existsSync(cached) && Date.now() - fs.statSync(cached).mtimeMs < MAX_AGE_MS;
  if (fresh) return fs.readFileSync(cached, 'utf8');
  try {
    const res = await fetch(new URL(`data/${name}`, SITE));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(cached, text);
    return text;
  } catch (err) {
    if (fs.existsSync(cached)) return fs.readFileSync(cached, 'utf8'); // offline: yesterday's copy beats nothing
    throw new Error(`Could not load ${name} from ${SITE}: ${err.message}`);
  }
}

let loading = null;

/** Load the catalog once per process. */
export function loadAtlas() {
  loading ??= (async () => {
    const [meta, raw, zh, guides, weekly] = (await Promise.all(FILES.map(readFile))).map((t) => JSON.parse(t));
    const col = Object.fromEntries(raw.fields.map((f, i) => [f, i]));
    const topicsVocab = Array.isArray(raw.topicsVocab) ? raw.topicsVocab : null;
    const decodeTopics = (rawTopics) => {
      if (!Array.isArray(rawTopics) || rawTopics.length === 0) return [];
      if (!topicsVocab) return rawTopics.filter((t) => typeof t === 'string');
      const out = [];
      for (const entry of rawTopics) {
        if (typeof entry === 'number') {
          if (Number.isInteger(entry) && entry >= 0 && entry < topicsVocab.length && typeof topicsVocab[entry] === 'string') {
            out.push(topicsVocab[entry]);
          }
        } else if (typeof entry === 'string') {
          out.push(entry);
        }
      }
      return out;
    };
    const subs = meta.domains.flatMap((d) => d.subcategories.map((s) => ({ ...s, domain: d.id })));
    const pick = (list, mask) => list.filter((_, i) => (mask >> i) & 1).map((x) => x.id);
    const entries = raw.rows.map((r) => {
      const name = r[col.fullName];
      const platform = meta.platforms[r[col.platformIdx]].id;
      const curated = zh[name.toLowerCase()] ?? '';
      const e = {
        name,
        platform,
        url: r[col.url] || `https://github.com/${name}`,
        description: r[col.desc],
        description_zh: curated,
        [platform === 'journals' ? 'citations' : platform === 'huggingface' ? 'likes' : 'stars']: r[col.stars],
        language: meta.languages[r[col.langIdx]]?.name ?? '',
        license: r[col.licIdx] ? meta.licenses[r[col.licIdx]].name : '',
        domains: pick(meta.domains, r[col.domMask]),
        subfields: r[col.subIdxs].map((i) => subs[i]?.id).filter(Boolean),
        periods: pick(meta.eras ?? [], r[col.eraMask] ?? 0),
        regions: pick(meta.regions ?? [], r[col.regionMask] ?? 0),
        topics: decodeTopics(r[col.topics]),
        homepage: r[col.homepage],
        install: r[col.installCmd],
        created: r[col.createdDate],
        days_since_update: r[col.pushedDays] >= 9999 ? null : r[col.pushedDays],
        archived: (r[col.flags] & 1) !== 0,
        peer_reviewed: (r[col.flags] & 8) !== 0,
        quality: r[col.quality],
      };
      // Subfield names in both languages make "选举" find entries that only say "election results"
      const labels = r[col.subIdxs].map((i) => (subs[i] ? `${subs[i].name_en} ${subs[i].name_zh}` : '')).join(' ');
      Object.defineProperty(e, 'text', { value: `${name} ${e.description} ${e.topics.join(' ')} ${curated} ${labels}`.toLowerCase() });
      return e;
    });
    return { meta, subs, entries, guides: guides.guides, weekly, byName: new Map(entries.map((e) => [e.name.toLowerCase(), e])) };
  })();
  return loading;
}

const metric = (e) => e.stars ?? e.likes ?? e.citations ?? 0;

/** Resolve "medieval", "Medieval" or "中世纪" to the id used in the catalog; throws with the valid ids. */
function facetId(list, value, what) {
  if (!value) return '';
  const v = String(value).toLowerCase();
  const hit = list.find((x) => x.id === v) ?? list.find((x) => x.id.includes(v) || x.name_en.toLowerCase().includes(v) || x.name_zh.includes(v));
  if (!hit) throw new Error(`Unknown ${what} "${value}". Use one of: ${list.map((x) => x.id).join(', ')}`);
  return hit.id;
}

/**
 * Search the atlas. Every word of `query` must occur in the name, description, topics, subfield names or Chinese summary;
 * a leading minus excludes a word, and "double quotes" keep a phrase together.
 */
export async function search({ query = '', domain, subfield, period, region, platform, language, min_stars = 0, include_archived = false, sort = 'relevance', limit = 10 } = {}) {
  const a = await loadAtlas();
  const f = {
    domain: facetId(a.meta.domains, domain, 'domain'),
    subfield: facetId(a.subs, subfield, 'subfield'),
    period: facetId(a.meta.eras ?? [], period, 'period'),
    region: facetId(a.meta.regions ?? [], region, 'region'),
    platform: facetId(a.meta.platforms, platform, 'platform'),
  };
  const words = [...String(query).toLowerCase().matchAll(/(-?)(?:"([^"]+)"|(\S+))/g)].map((m) => ({ not: m[1] === '-', w: m[2] ?? m[3] }));
  const must = words.filter((x) => !x.not).map((x) => x.w);
  const never = words.filter((x) => x.not).map((x) => x.w);
  const lang = language ? String(language).toLowerCase() : '';
  const hits = [];
  for (const e of a.entries) {
    if (e.archived && !include_archived) continue;
    if (f.domain && !e.domains.includes(f.domain)) continue;
    if (f.subfield && !e.subfields.includes(f.subfield)) continue;
    if (f.period && !e.periods.includes(f.period)) continue;
    if (f.region && !e.regions.includes(f.region)) continue;
    if (f.platform && e.platform !== f.platform) continue;
    if (lang && e.language.toLowerCase() !== lang) continue;
    if (min_stars && (e.stars ?? 0) < min_stars) continue;
    if (!must.every((w) => e.text.includes(w)) || never.some((w) => e.text.includes(w))) continue;
    const n = e.name.toLowerCase();
    hits.push({ e, score: e.quality + must.reduce((s, w) => s + (n.includes(w) ? 25 : 0), 0) });
  }
  const order = {
    relevance: (x, y) => y.score - x.score,
    stars: (x, y) => metric(y.e) - metric(x.e),
    updated: (x, y) => (x.e.days_since_update ?? 1e6) - (y.e.days_since_update ?? 1e6),
  }[sort];
  if (!order) throw new Error('Unknown sort. Use relevance, stars or updated');
  hits.sort(order);
  return { total: hits.length, results: hits.slice(0, Math.min(Math.max(1, Number(limit) || 10), 50)).map((h) => h.e) };
}

export async function getEntry(name) {
  const a = await loadAtlas();
  const key = String(name ?? '').trim().toLowerCase().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
  const hit = a.byName.get(key);
  if (hit) return hit;
  const near = a.entries.filter((e) => e.name.toLowerCase().includes(key)).slice(0, 5).map((e) => e.name);
  throw new Error(`"${name}" is not in the atlas.${near.length ? ` Close names: ${near.join(', ')}` : ''}`);
}

export async function overview() {
  const { meta } = await loadAtlas();
  const slim = (x) => ({ id: x.id, name: x.name_en, name_zh: x.name_zh, count: x.count });
  return {
    site: SITE,
    synced: meta.generated_at,
    total: meta.total_repos,
    domains: meta.domains.map((d) => ({ ...slim(d), subfields: d.subcategories.map(slim) })),
    periods: (meta.eras ?? []).map((e) => ({ ...slim(e), span: e.span_en })),
    regions: (meta.regions ?? []).map(slim),
    platforms: meta.platforms.filter((p) => p.count > 0).map(slim),
  };
}

export async function guide(id, lang = 'en') {
  const a = await loadAtlas();
  const k = lang === 'zh' ? 'zh' : 'en';
  if (!id) return a.guides.map((g) => ({ id: g.id, title: g[`title_${k}`], summary: g[`summary_${k}`] }));
  const g = a.guides.find((x) => x.id === id);
  if (!g) throw new Error(`Unknown guide "${id}". Use one of: ${a.guides.map((x) => x.id).join(', ')}`);
  return {
    id: g.id,
    title: g[`title_${k}`],
    summary: g[`summary_${k}`],
    steps: g.steps.map((s) => ({
      title: s[`title_${k}`],
      note: s[`note_${k}`],
      items: s.items.map((n) => {
        const e = a.byName.get(n.toLowerCase());
        return { name: n, url: e?.url ?? '', description: (k === 'zh' && e?.description_zh) || e?.description || '' };
      }),
    })),
  };
}

export async function whatsNew(limit = 10) {
  const { weekly } = await loadAtlas();
  const slim = (x) => ({
    name: x.full_name,
    url: x.url,
    description: x.desc,
    stars: x.stars,
    gained: x.stars_delta,
    created_date: x.created_date ?? '',
    pushed_days: typeof x.pushed_days === 'number' ? x.pushed_days : null,
  });
  return {
    synced: weekly.generated_at,
    new_entries: weekly.new_repos.slice(0, limit).map(slim),
    rising: weekly.rising_repos.filter((x) => x.stars_delta > 0).slice(0, limit).map(slim),
  };
}
