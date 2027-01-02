#!/usr/bin/env node
// Command line access to the atlas. No dependencies, Node 18+.
import { parseArgs } from 'node:util';
import { getEntry, guide, overview, search, whatsNew } from './atlas.mjs';

const HELP = `ohp: search OpenHistPolIndex from the terminal

  ohp search <words>   [--domain ID] [--subfield ID] [--period ID] [--region ID] [--platform ID]
                       [--language R] [--min-stars N (stars, likes, or citations)]
                       [--sort relevance|stars|updated] [--limit N]
  ohp show <name>      one entry, e.g. ohp show mittagessen/kraken
  ohp ids              every domain, subfield, period, region and platform id
  ohp guide [id]       research guides   [--lang zh]
  ohp new              what the last weekly sync added

Add --json for machine-readable output.`;

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ...Object.fromEntries(['domain', 'subfield', 'period', 'region', 'platform', 'language', 'min-stars', 'sort', 'limit', 'lang'].map((k) => [k, { type: 'string' }])),
    json: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});
const [cmd, ...rest] = positionals;
const print = (data, text) => console.log(v.json ? JSON.stringify(data, null, 2) : text(data));
const line = (e) => {
  const n = e.stars ?? e.likes ?? e.citations ?? 0;
  const mark = e.citations !== undefined ? 'citations' : e.likes !== undefined ? 'likes' : 'stars';
  const desc = (v.lang === 'zh' && e.description_zh) || e.description;
  return `${e.name}${n ? `  (${n.toLocaleString('en-US')} ${mark})` : ''}\n  ${desc}\n  ${e.url}`;
};

try {
  if (!cmd || v.help) console.log(HELP);
  else if (cmd === 'search') {
    const res = await search({ query: rest.join(' '), domain: v.domain, subfield: v.subfield, period: v.period, region: v.region, platform: v.platform, language: v.language, min_stars: Number(v['min-stars'] ?? 0), sort: v.sort, limit: Number(v.limit ?? 10) });
    print(res, (r) => `${r.total.toLocaleString('en-US')} matches\n\n${r.results.map(line).join('\n\n')}`);
  } else if (cmd === 'show') print(await getEntry(rest.join(' ')), (e) => JSON.stringify(e, null, 2));
  else if (cmd === 'ids') {
    print(await overview(), (o) =>
      [
        ...o.domains.flatMap((d) => [`${d.id}  ${d.name}`, ...d.subfields.map((s) => `  ${s.id}  ${s.name} (${s.count})`)]),
        `\nperiods: ${o.periods.map((x) => x.id).join(', ')}`,
        `regions: ${o.regions.map((x) => x.id).join(', ')}`,
        `platforms: ${o.platforms.map((x) => x.id).join(', ')}`,
      ].join('\n'),
    );
  } else if (cmd === 'guide') {
    print(await guide(rest[0], v.lang), (g) =>
      Array.isArray(g)
        ? g.map((x) => `${x.id}\n  ${x.title}`).join('\n')
        : `${g.title}\n${g.summary}\n${g.steps.map((s, i) => `\n${i + 1}. ${s.title}\n   ${s.note}\n${s.items.map((it) => `   - ${it.name}  ${it.url}`).join('\n')}`).join('\n')}`,
    );
  } else if (cmd === 'new') print(await whatsNew(Number(v.limit ?? 10)), (w) => `Synced ${w.synced}\n\n${w.new_entries.map((e) => `${e.name}\n  ${e.description}`).join('\n')}`);
  else throw new Error(`Unknown command "${cmd}"\n\n${HELP}`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
