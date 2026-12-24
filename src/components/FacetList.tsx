import type { FacetMeta, Lang } from '../types/catalog';

interface FacetListProps {
  title: string;
  allLabel: string;
  facets: FacetMeta[];
  selected: string;
  lang: Lang;
  onSelect: (id: string) => void;
}

/** Sidebar list for historical periods and world regions. */
export function FacetList({ title, allLabel, facets, selected, lang, onSelect }: FacetListProps) {
  const row = (active: boolean) => ({
    backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
    fontWeight: active ? 600 : 400,
  });
  return (
    <div>
      <h3 className="mb-1.5 px-2.5 text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
        {title}
      </h3>
      <div className="space-y-1 max-h-72 overflow-y-auto scroll-py-3 pr-1">
        <button
          type="button"
          aria-pressed={!selected}
          onClick={() => onSelect('')}
          className="w-full text-left px-2.5 py-1 rounded-lg cursor-pointer press"
          style={row(!selected)}
        >
          {allLabel}
        </button>
        {facets.map((f) => {
          const active = selected === f.id;
          const span = lang === 'zh' ? f.span_zh : f.span_en;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              title={span}
              onClick={() => onSelect(active ? '' : f.id)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg cursor-pointer press"
              style={row(active)}
            >
              <span className="truncate">{lang === 'zh' ? f.name_zh : f.name_en}</span>
              <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                {f.count.toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
