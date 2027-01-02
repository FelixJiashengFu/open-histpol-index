import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpBundle = path.join(root, 'node_modules', '.verify-filtered-repos-memo-bundle.mjs');

const reactHarnessSource = `
let hookStates = [];
let hookCursor = 0;

export function __resetHookHarness() {
  hookStates = [];
  hookCursor = 0;
}

export function __renderHook(fn) {
  hookCursor = 0;
  return fn();
}

function depsEqual(prev, next) {
  if (!prev || !next || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    if (!Object.is(prev[i], next[i])) return false;
  }
  return true;
}

export function useMemo(factory, deps) {
  const idx = hookCursor++;
  const prev = hookStates[idx];
  if (prev && depsEqual(prev.deps, deps)) {
    return prev.value;
  }
  const value = factory();
  hookStates[idx] = { deps: deps ? deps.slice() : undefined, value };
  return value;
}

export function useDeferredValue(value) {
  return value;
}

export function useCallback(fn, deps) {
  return useMemo(() => fn, deps);
}

export function useEffect() {}
export function useRef(initialValue) { return { current: initialValue }; }
export function useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}]; }
export function createContext(defaultValue) { return { Provider: () => null, _currentValue: defaultValue }; }
export function useContext(ctx) { return ctx?._currentValue; }
export function memo(component) { return component; }
export function forwardRef(render) { return render; }
export class Component {}
export const Fragment = Symbol('Fragment');
export const Suspense = Symbol('Suspense');
export default {
  useMemo,
  useDeferredValue,
  useCallback,
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
  memo,
  forwardRef,
  Component,
  Fragment,
  Suspense,
};
`;

const searchEngineSpySource = `
import * as realEngine from './src/data/searchEngine.ts';
export * from './src/data/searchEngine.ts';

export const __filterSpy = {
  calls: 0,
  totalMs: 0,
  lastFilters: null,
  reset() {
    this.calls = 0;
    this.totalMs = 0;
    this.lastFilters = null;
  },
};

export function filterAndSortRepos(catalog, filters) {
  __filterSpy.calls += 1;
  __filterSpy.lastFilters = filters;
  const t0 = performance.now();
  const res = realEngine.filterAndSortRepos(catalog, filters);
  __filterSpy.totalMs += performance.now() - t0;
  return res;
}
`;

const entrySource = `
export { useFilteredRepos } from './src/App.tsx';
export { hydrateCatalog } from './src/data/loadCatalog.ts';
export { DEFAULT_FILTERS } from './src/hooks/useUrlFilters.ts';
export { __resetHookHarness, __renderHook } from 'react';
export { __filterSpy, filterAndSortRepos as realFilterAndSortRepos } from './src/data/searchEngine.ts';
`;

export async function verifyFilteredReposMemo(existingCatalog = null) {
  const realSearchEnginePath = path.join(root, 'src/data/searchEngine.ts');

  await build({
    stdin: {
      contents: entrySource,
      resolveDir: root,
      loader: 'tsx',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    define: {
      __APP_VERSION__: '"test"',
    },
    alias: { '@': path.join(root, 'src') },
    plugins: [
      {
        name: 'react-hook-harness',
        setup(buildApi) {
          buildApi.onResolve({ filter: /^react$/ }, (args) => {
            if (
              !args.importer ||
              args.importer === '<stdin>' ||
              args.importer.endsWith(`${path.sep}src${path.sep}App.tsx`) ||
              args.importer.endsWith('/src/App.tsx')
            ) {
              return {
                path: 'react-hook-harness',
                namespace: 'harness',
              };
            }
            return null;
          });
          buildApi.onLoad({ filter: /.*/, namespace: 'harness' }, () => ({
            contents: reactHarnessSource,
            loader: 'js',
          }));
        },
      },
      {
        name: 'search-engine-spy',
        setup(buildApi) {
          buildApi.onResolve({ filter: /searchEngine(\.ts)?$/ }, (args) => {
            if (args.namespace === 'spy') {
              return { path: realSearchEnginePath };
            }
            return { path: 'search-engine-spy', namespace: 'spy' };
          });
          buildApi.onLoad({ filter: /.*/, namespace: 'spy' }, () => ({
            contents: searchEngineSpySource,
            resolveDir: root,
            loader: 'js',
          }));
        },
      },
    ],
    outfile: tmpBundle,
  });

  try {
    const mod = await import(`${pathToFileURL(tmpBundle).href}?t=${Date.now()}`);
    const {
      useFilteredRepos,
      hydrateCatalog,
      DEFAULT_FILTERS,
      __resetHookHarness,
      __renderHook,
      __filterSpy,
    } = mod;

    let catalog = existingCatalog;
    if (!catalog) {
      const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/data/meta.json'), 'utf8'));
      const raw = JSON.parse(fs.readFileSync(path.join(root, 'public/data/repos.json'), 'utf8'));
      const descZh = JSON.parse(fs.readFileSync(path.join(root, 'public/data/desc_zh.json'), 'utf8'));
      catalog = hydrateCatalog(meta, raw, descZh);
    }

    __resetHookHarness();
    __filterSpy.reset();

    let filters = { ...DEFAULT_FILTERS };
    let savedNames = new Set();
    let waitingForFullCatalog = false;

    const render = () =>
      __renderHook(() => useFilteredRepos(catalog, filters, savedNames, waitingForFullCatalog));

    // 1. Initial render runs filterAndSortRepos once.
    const initial = render();
    assert.equal(__filterSpy.calls, 1, 'initial render must invoke filterAndSortRepos once');
    assert.ok(initial.filteredRepos.length > 0, 'initial filteredRepos must be non-empty');
    const initialListRef = initial.filteredRepos;

    // 2. Unrelated UI controls (page, pageSize, viewMode, savedNames when preset !== 'saved')
    //    must NOT invoke filterAndSortRepos and must preserve filteredRepos array reference.
    __filterSpy.reset();
    const unrelatedUpdates = [
      ['page=2', () => { filters = { ...filters, page: 2 }; }],
      ['page=5', () => { filters = { ...filters, page: 5 }; }],
      ['pageSize=60', () => { filters = { ...filters, pageSize: 60 }; }],
      ['pageSize=100', () => { filters = { ...filters, pageSize: 100 }; }],
      ['viewMode=list', () => { filters = { ...filters, viewMode: 'list' }; }],
      ['viewMode=grid', () => { filters = { ...filters, viewMode: 'grid' }; }],
      ['savedNames add (preset=all)', () => { savedNames = new Set([initialListRef[0].fullNameLower]); }],
      ['savedNames toggle (preset=all)', () => { savedNames = new Set([initialListRef[0].fullNameLower, initialListRef[1].fullNameLower]); }],
    ];

    for (const [label, applyUpdate] of unrelatedUpdates) {
      applyUpdate();
      const t0 = performance.now();
      const next = render();
      const dt = performance.now() - t0;
      assert.equal(__filterSpy.calls, 0, `${label} must not invoke filterAndSortRepos`);
      assert.equal(__filterSpy.totalMs, 0, `${label} must spend 0 ms in filterAndSortRepos`);
      assert.equal(next.filteredRepos, initialListRef, `${label} must keep filteredRepos reference stable`);
      assert.ok(dt < 5, `${label} memoized render took unexpectedly long: ${dt.toFixed(2)} ms`);
    }

    // 3. Switching to preset='saved' invokes filterAndSortRepos once and filters by savedNames.
    const savedRepoA = initialListRef[0];
    const savedRepoB = initialListRef[1];
    const savedRepoC = initialListRef[2];
    savedNames = new Set([savedRepoA.fullNameLower, savedRepoB.fullNameLower]);
    filters = { ...DEFAULT_FILTERS, preset: 'saved' };
    __filterSpy.reset();
    const savedInitial = render();
    assert.equal(__filterSpy.calls, 1, 'switching preset to saved should invoke filterAndSortRepos once');
    assert.deepEqual(
      savedInitial.filteredRepos.map((r) => r.fullNameLower),
      [savedRepoA.fullNameLower, savedRepoB.fullNameLower],
      'saved preset must return saved repos in sorted order',
    );

    // 4. Toggling bookmarks while preset === 'saved' updates filteredRepos WITHOUT re-running filterAndSortRepos.
    __filterSpy.reset();
    savedNames = new Set([savedRepoA.fullNameLower, savedRepoB.fullNameLower, savedRepoC.fullNameLower]);
    const savedAfterAdd = render();
    assert.equal(__filterSpy.calls, 0, 'adding a bookmark under preset=saved must not re-run filterAndSortRepos');
    assert.deepEqual(
      savedAfterAdd.filteredRepos.map((r) => r.fullNameLower),
      [savedRepoA.fullNameLower, savedRepoB.fullNameLower, savedRepoC.fullNameLower],
      'adding a bookmark under preset=saved must include the new repo',
    );

    savedNames = new Set([savedRepoB.fullNameLower]);
    const savedAfterRemove = render();
    assert.equal(__filterSpy.calls, 0, 'removing a bookmark under preset=saved must not re-run filterAndSortRepos');
    assert.deepEqual(
      savedAfterRemove.filteredRepos.map((r) => r.fullNameLower),
      [savedRepoB.fullNameLower],
      'removing a bookmark under preset=saved must remove unbookmarked repos',
    );

    // 5. Partial-shard hydration guard: waitingForFullCatalog=true returns [] without calling filterAndSortRepos.
    filters = { ...DEFAULT_FILTERS };
    savedNames = new Set();
    render();
    __filterSpy.reset();
    waitingForFullCatalog = true;
    const whileWaiting = render();
    assert.equal(__filterSpy.calls, 0, 'waitingForFullCatalog=true must not invoke filterAndSortRepos');
    assert.equal(whileWaiting.filteredRepos.length, 0, 'waitingForFullCatalog=true must return []');

    waitingForFullCatalog = false;
    const afterReady = render();
    assert.equal(__filterSpy.calls, 1, 'waitingForFullCatalog=false must resume filterAndSortRepos');
    assert.equal(afterReady.filteredRepos.length, initialListRef.length);

    // 6. Every one of the 14 search/sort fields must trigger filterAndSortRepos when changed.
    const firstDomain = catalog.meta.domains[0]?.id || '';
    const firstSub = catalog.subcategories[0]?.id || '';
    const firstEra = catalog.eras[0]?.id || '';
    const firstRegion = catalog.regions[0]?.id || '';
    const firstPlatform = catalog.platforms[0]?.id || '';
    const firstSource = catalog.meta.sources?.[0]?.id || 'github';

    const searchFieldPatches = [
      { q: 'election' },
      { domain: firstDomain },
      { sub: firstSub },
      { era: firstEra },
      { region: firstRegion },
      { platform: firstPlatform },
      { preset: 'niche' },
      { lang: 'Python' },
      { stars: '100+' },
      { freshness: '365d' },
      { hideArchived: false },
      { source: firstSource },
      { license: 'MIT' },
      { sort: 'stars' },
    ];

    for (const patch of searchFieldPatches) {
      filters = { ...DEFAULT_FILTERS };
      render();
      __filterSpy.reset();
      filters = { ...DEFAULT_FILTERS, ...patch };
      const res = render();
      const key = Object.keys(patch)[0];
      assert.equal(__filterSpy.calls, 1, `changing search/sort field "${key}" must invoke filterAndSortRepos once`);
      assert.ok(Array.isArray(res.filteredRepos), `changing "${key}" must return an array`);
    }

    console.log(
      '  [filteredRepos-memo] 0 filterAndSortRepos calls on page/pageSize/viewMode/savedNames updates; saved preset updates without re-filtering; all 14 search/sort fields trigger updates',
    );
  } finally {
    fs.rmSync(tmpBundle, { force: true });
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await verifyFilteredReposMemo();
  console.log('PASS: filteredRepos memo dependencies verified.');
}
