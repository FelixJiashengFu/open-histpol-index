import { useMemo } from 'react';
import type { LoadedCatalog } from '../data/loadCatalog';
import { t } from '../i18n/translations';
import type { Lang } from '../types/catalog';

interface EraRegionMatrixProps {
  catalog: LoadedCatalog;
  lang: Lang;
  onSelect: (era: string, region: string) => void;
}

/** How many entries name both a period and a place. Each cell opens those entries in the catalog. */
export function EraRegionMatrix({ catalog, lang, onSelect }: EraRegionMatrixProps) {
  const { eras, regions, repos } = catalog;
  const { cells, max, bothCount } = useMemo(() => {
    const grid = eras.map(() => regions.map(() => 0));
    let both = 0;
    for (const r of repos) {
      if (!r.eraMask || !r.regionMask) continue;
      both++;
      for (let e = 0; e < eras.length; e++) {
        if (!((r.eraMask >> e) & 1)) continue;
        for (let g = 0; g < regions.length; g++) if ((r.regionMask >> g) & 1) grid[e][g]++;
      }
    }
    return { cells: grid, max: Math.max(1, ...grid.flat()), bothCount: both };
  }, [eras, regions, repos]);

  if (eras.length === 0 || regions.length === 0) return null;
  const name = (f: { name_zh: string; name_en: string }) => (lang === 'zh' ? f.name_zh : f.name_en);

  return (
    <section
      className="rounded-3xl border p-5 sm:p-6 space-y-4 min-w-0 atlas-panel"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <div>
        <h2 className="text-sm font-semibold">{t(lang, 'matrixTitle')}</h2>
        <p className="text-[12px] mt-1 leading-relaxed max-w-3xl" style={{ color: 'var(--text-muted)' }}>
          {t(lang, 'matrixNote', {
            count: bothCount,
            pct: ((bothCount / Math.max(1, repos.length)) * 100).toFixed(1),
          })}
        </p>
      </div>
      <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label={t(lang, 'matrixTitle')}>
        <table className="border-separate border-spacing-y-1 border-spacing-x-0 table-fixed text-[11px] w-full min-w-[980px]">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 w-32 sm:w-44 pr-2 pb-1 text-left align-bottom border-r"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
              >
                <span className="sr-only">{t(lang, 'eraFacet')}</span>
              </th>
              {regions.map((g) => (
                <th key={g.id} scope="col" className="align-bottom font-medium px-0.5 pb-1 leading-tight">
                  <button
                    type="button"
                    onClick={() => onSelect('', g.id)}
                    aria-label={t(lang, 'matrixFilterRegion', { region: name(g) })}
                    className="press w-full rounded-md px-0.5 py-1 text-center font-medium leading-tight cursor-pointer hover:underline underline-offset-2"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {name(g)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {eras.map((era, e) => (
              <tr key={era.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 text-left font-medium pr-2 py-0.5 border-r align-middle"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(era.id, '')}
                    aria-label={t(lang, 'matrixFilterEra', { era: name(era) })}
                    className="press block w-full rounded-md py-0.5 text-left cursor-pointer group"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span className="block font-medium leading-tight group-hover:underline underline-offset-2">
                      {name(era)}
                    </span>
                    <span className="block font-normal text-[10px] leading-tight mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'zh' ? era.span_zh : era.span_en}
                    </span>
                  </button>
                </th>
                {regions.map((g, gi) => {
                  const n = cells[e][gi];
                  // Counts span three orders of magnitude, so the shade follows their logarithm. It stops at
                  // 55% teal, where the normal text colour still has 4.5:1 contrast in both themes.
                  const shade = n === 0 ? 0 : 0.06 + 0.49 * (Math.log(n + 1) / Math.log(max + 1));
                  return (
                    <td key={g.id} className="px-0.5 py-0">
                      {n === 0 ? (
                        <span
                          className="flex h-9 items-center justify-center rounded-lg font-mono-num"
                          style={{ backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-muted)' }}
                        >
                          0
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelect(era.id, g.id)}
                          aria-label={t(lang, 'matrixFilterCell', {
                            era: name(era),
                            region: name(g),
                            count: n,
                          })}
                          className="press flex h-9 w-full items-center justify-center rounded-lg font-mono-num cursor-pointer"
                          style={{
                            backgroundColor: `color-mix(in srgb, var(--accent-teal) ${Math.round(shade * 100)}%, var(--bg-surface-alt))`,
                            color: 'var(--text-primary)',
                          }}
                        >
                          {n.toLocaleString()}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
