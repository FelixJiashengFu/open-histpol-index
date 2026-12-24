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
  const { cells, max, eitherCount } = useMemo(() => {
    const grid = eras.map(() => regions.map(() => 0));
    let either = 0;
    for (const r of repos) {
      if (r.eraMask || r.regionMask) either++;
      if (!r.eraMask || !r.regionMask) continue;
      for (let e = 0; e < eras.length; e++) {
        if (!((r.eraMask >> e) & 1)) continue;
        for (let g = 0; g < regions.length; g++) if ((r.regionMask >> g) & 1) grid[e][g]++;
      }
    }
    return { cells: grid, max: Math.max(1, ...grid.flat()), eitherCount: either };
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
            count: eitherCount,
            pct: ((eitherCount / Math.max(1, repos.length)) * 100).toFixed(0),
          })}
        </p>
      </div>
      <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label={t(lang, 'matrixTitle')}>
        <table className="border-separate border-spacing-1 table-fixed text-[11px] w-full min-w-[980px]">
          <thead>
            <tr>
              <td className="w-44" />
              {regions.map((g) => (
                <th key={g.id} scope="col" className="align-bottom font-medium px-0.5 pb-1 leading-tight" style={{ color: 'var(--text-secondary)' }}>
                  {name(g)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {eras.map((era, e) => (
              <tr key={era.id}>
                <th scope="row" className="text-left font-medium pr-2 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                  {name(era)}
                  <span className="block font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'zh' ? era.span_zh : era.span_en}
                  </span>
                </th>
                {regions.map((g, gi) => {
                  const n = cells[e][gi];
                  // Counts span three orders of magnitude, so the shade follows their logarithm. It stops at
                  // 55% teal, where the normal text colour still has 4.5:1 contrast in both themes.
                  const shade = n === 0 ? 0 : 0.06 + 0.49 * (Math.log(n + 1) / Math.log(max + 1));
                  return (
                    <td key={g.id} className="p-0">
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
                          aria-label={`${name(era)} × ${name(g)}: ${n.toLocaleString()}`}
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
