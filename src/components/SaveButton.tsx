import { Bookmark } from 'lucide-react';
import { t } from '../i18n/translations';
import type { Lang } from '../types/catalog';

interface SaveButtonProps {
  saved: boolean;
  name: string;
  lang: Lang;
  onToggle: () => void;
  /** Show the word next to the icon (detail drawer). */
  labelled?: boolean;
}

export function SaveButton({ saved, name, lang, onToggle, labelled = false }: SaveButtonProps) {
  const label = saved ? t(lang, 'unsaveEntry') : t(lang, 'saveEntry');
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={labelled ? undefined : `${label}: ${name}`}
      title={label}
      onClick={onToggle}
      className={
        labelled
          ? 'press inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-semibold border cursor-pointer hover:bg-[var(--accent-primary-soft)]'
          : 'press inline-flex min-h-6 min-w-6 items-center justify-center p-1 rounded cursor-pointer shrink-0 hover:opacity-75'
      }
      style={{
        color: saved ? 'var(--accent-amber)' : labelled ? 'var(--text-primary)' : 'var(--text-muted)',
        borderColor: labelled ? 'var(--border-control)' : undefined,
        backgroundColor: labelled ? 'var(--bg-surface)' : undefined,
      }}
    >
      <Bookmark className="w-3.5 h-3.5" fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
      {labelled && (
        <>
          <span>{saved ? t(lang, 'savedEntry') : t(lang, 'saveEntry')}</span>
          <span className="sr-only">: {name}</span>
        </>
      )}
    </button>
  );
}
