// Checks the MCP server, the command line tool and the files that build_site_extras.mjs wrote into dist/.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (...args) => execFileSync('node', [path.join(root, 'mcp/cli.mjs'), ...args, '--json'], { encoding: 'utf8', maxBuffer: 1 << 26 });
const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/data/meta.json'), 'utf8'));

// --- CLI
const medieval = JSON.parse(run('search', 'manuscript', '--period', 'medieval', '--limit', '5'));
assert.ok(medieval.total > 5 && medieval.results.every((e) => e.periods.includes('medieval')), 'period filter');
assert.equal(JSON.parse(run('show', 'https://github.com/mittagessen/kraken')).name, 'mittagessen/kraken');
const without = JSON.parse(run('search', 'election -poll', '--limit', '50')).results;
assert.ok(without.length && without.every((e) => !`${e.name} ${e.description}`.toLowerCase().includes('poll')), 'negation');
const bad = spawnSync('node', [path.join(root, 'mcp/cli.mjs'), 'search', 'x', '--region', 'atlantis'], { encoding: 'utf8' });
assert.equal(bad.status, 1);
assert.match(bad.stderr, /sinophone/, 'an unknown id lists the valid ones');

// --- MCP: one session, answers matched by id
const requests = [
  { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
  { method: 'notifications/initialized' },
  { id: 2, method: 'tools/list' },
  { id: 3, method: 'tools/call', params: { name: 'search_atlas', arguments: { query: '选举', region: 'sinophone', limit: 3 } } },
  { id: 4, method: 'tools/call', params: { name: 'get_entry', arguments: { name: 'nobody/nothing-here' } } },
  { id: 5, method: 'tools/call', params: { name: 'research_guide', arguments: { id: 'old-maps', lang: 'zh' } } },
  { id: 6, method: 'no/such/method' },
  { id: 7, method: 'tools/call', params: { name: 'whats_new', arguments: { limit: 3 } } },
];
const session = spawnSync('node', [path.join(root, 'mcp/server.mjs')], {
  input: requests.map((r) => JSON.stringify({ jsonrpc: '2.0', ...r })).join('\n') + '\n',
  encoding: 'utf8',
  maxBuffer: 1 << 26,
});
const answers = new Map(session.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m]));
assert.equal(answers.size, 7, 'one answer per request, none for the notification');
assert.equal(answers.get(1).result.serverInfo.name, 'open-histpol-index');
assert.equal(answers.get(2).result.tools.length, 5);
const whatsNewTool = answers.get(2).result.tools.find((t) => t.name === 'whats_new');
assert.match(whatsNewTool.description, /Newly indexed active/i, 'whats_new description reflects active additions');
const found = JSON.parse(answers.get(3).result.content[0].text);
assert.ok(found.total > 0 && found.results.every((e) => e.regions.includes('sinophone')));
assert.equal(answers.get(4).result.isError, true);
assert.ok(JSON.parse(answers.get(5).result.content[0].text).steps.every((s) => s.items.every((i) => i.url)), 'guide items resolve');
assert.equal(answers.get(6).error.code, -32601);
const wn = JSON.parse(answers.get(7).result.content[0].text);
assert.ok(wn.new_entries.length > 0, 'whats_new returns new_entries');
assert.ok(
  wn.new_entries.every((e) => 'created_date' in e && 'pushed_days' in e),
  'whats_new items expose created_date and pushed_days',
);

// --- Files in dist/
const dist = (rel) => fs.readFileSync(path.join(root, 'dist', rel), 'utf8');
const index = JSON.parse(dist('api/v1/index.json'));
assert.equal(index.total, meta.total_repos);
for (const [kind, list] of [['domains', meta.domains], ['periods', meta.eras], ['regions', meta.regions]]) {
  assert.equal(index[kind].length, list.length);
  for (const x of list) {
    const file = JSON.parse(dist(`api/v1/${kind}/${x.id}.json`));
    assert.equal(file.total, x.count, `${kind}/${x.id}: count differs from meta.json`);
    assert.equal(file.returned, file.entries.length);
  }
}
for (const f of ['feed.xml', 'feed.zh.xml', 'sitemap.xml']) {
  const doc = dist(f);
  assert.ok(doc.startsWith('<?xml'), f);
  assert.doesNotMatch(doc, /&(?!amp;|lt;|gt;|quot;|#39;)/, `${f}: unescaped ampersand`);
  const ids = [...doc.matchAll(/<id>([^<]+)<\/id>/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${f}: duplicate ids`);
}
assert.match(dist('feed.xml'), /<title>Newly indexed:/, 'feed.xml uses Newly indexed prefix');
assert.match(dist('feed.zh.xml'), /<title>新收录活跃:/, 'feed.zh.xml uses 新收录活跃 prefix');
assert.match(dist('llms.txt'), /^# OpenHistPolIndex/);
console.log('PASS: MCP server, command line tool, JSON API, feeds and llms.txt');
