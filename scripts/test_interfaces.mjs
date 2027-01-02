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

// Multi-platform min_stars filtering (citations for journals, likes for huggingface)
const journalHits = JSON.parse(run('search', '--platform', 'journals', '--min-stars', '10', '--limit', '10'));
assert.ok(journalHits.total > 0 && journalHits.results.length > 0, 'min-stars matches journals by citations');
assert.ok(journalHits.results.every((e) => e.platform === 'journals' && (e.citations ?? 0) >= 10), 'journal results have citations >= 10');
const hfHits = JSON.parse(run('search', '--platform', 'huggingface', '--min-stars', '10', '--limit', '10'));
assert.ok(hfHits.total > 0 && hfHits.results.length > 0, 'min-stars matches huggingface by likes');
assert.ok(hfHits.results.every((e) => e.platform === 'huggingface' && (e.likes ?? 0) >= 10), 'huggingface results have likes >= 10');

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
  { id: 8, method: 'tools/call', params: { name: 'search_atlas', arguments: { platform: 'journals', min_stars: 10, limit: 5 } } },
  { id: 9, method: 'tools/call', params: { name: 'search_atlas', arguments: { platform: 'huggingface', min_stars: 10, limit: 5 } } },
];
const session = spawnSync('node', [path.join(root, 'mcp/server.mjs')], {
  input: requests.map((r) => JSON.stringify({ jsonrpc: '2.0', ...r })).join('\n') + '\n',
  encoding: 'utf8',
  maxBuffer: 1 << 26,
});
const answers = new Map(session.stdout.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m]));
assert.equal(answers.size, 9, 'one answer per request, none for the notification');
assert.equal(answers.get(1).result.serverInfo.name, 'open-histpol-index');
assert.equal(answers.get(2).result.tools.length, 5);
const whatsNewTool = answers.get(2).result.tools.find((t) => t.name === 'whats_new');
assert.match(whatsNewTool.description, /Newly indexed active/i, 'whats_new description reflects active additions');
const searchTool = answers.get(2).result.tools.find((t) => t.name === 'search_atlas');
assert.match(searchTool.inputSchema.properties.min_stars.description, /stars.*likes.*citations/i);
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
const mcpJournals = JSON.parse(answers.get(8).result.content[0].text);
assert.ok(mcpJournals.total > 0 && mcpJournals.results.every((e) => (e.citations ?? 0) >= 10), 'MCP search_atlas min_stars matches journals');
const mcpHf = JSON.parse(answers.get(9).result.content[0].text);
assert.ok(mcpHf.total > 0 && mcpHf.results.every((e) => (e.likes ?? 0) >= 10), 'MCP search_atlas min_stars matches huggingface');

// --- Files in dist/
const dist = (rel) => fs.readFileSync(path.join(root, 'dist', rel), 'utf8');
const index = JSON.parse(dist('api/v1/index.json'));
assert.equal(index.total, meta.total_repos);
assert.equal(index.per_page, 2000);
assert.equal(typeof index.truncated?.domains, 'number');
for (const [kind, list] of [['domains', meta.domains], ['periods', meta.eras], ['regions', meta.regions]]) {
  assert.equal(index[kind].length, list.length);
  for (const x of list) {
    const first = JSON.parse(dist(`api/v1/${kind}/${x.id}.json`));
    assert.equal(first.total, x.count, `${kind}/${x.id}: count differs from meta.json`);
    assert.equal(first.returned, first.entries.length);
    assert.equal(first.page, 1);
    assert.equal(first.per_page, 2000);
    const expectedPages = Math.max(1, Math.ceil(x.count / 2000));
    assert.equal(first.total_pages, expectedPages);
    assert.equal(first.truncated, expectedPages > 1);
    assert.equal(first.pages.length, expectedPages);

    const idxEntry = index[kind].find((item) => item.id === x.id);
    assert.equal(idxEntry.pages, expectedPages);
    assert.equal(idxEntry.truncated, expectedPages > 1);

    let sumEntries = 0;
    let cur = first;
    for (let p = 1; p <= expectedPages; p++) {
      assert.equal(cur.page, p, `${kind}/${x.id} page ${p}`);
      assert.equal(cur.returned, cur.entries.length);
      sumEntries += cur.entries.length;
      if (p < expectedPages) {
        assert.ok(cur.next_page && cur.next_page.endsWith(`${kind}/${x.id}.page-${p + 1}.json`), `${kind}/${x.id} next_page for page ${p}`);
        cur = JSON.parse(dist(`api/v1/${kind}/${x.id}.page-${p + 1}.json`));
      } else {
        assert.equal(cur.next_page, null, `${kind}/${x.id} final page next_page must be null`);
      }
    }
    assert.equal(sumEntries, x.count, `${kind}/${x.id}: paginated entries sum (${sumEntries}) != total (${x.count})`);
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
const llmsTxt = dist('llms.txt');
assert.match(llmsTxt, /^# OpenHistPolIndex/);
assert.match(llmsTxt, /pages, 2,000\/page/);
console.log('PASS: MCP server, command line tool, JSON API, feeds and llms.txt');
