import { useCallback, useEffect, useState } from 'react';

const KEY = 'ohp_saved';

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The visitor's saved entries (lower-case full names), kept in this browser only. */
export function useSaved() {
  const [names, setNames] = useState<string[]>(read);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(names));
    } catch {
      // private mode or full storage: the list then lasts for this visit
    }
  }, [names]);

  useEffect(() => {
    // Keep two open tabs in step
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setNames(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggle = useCallback((nameLower: string) => {
    setNames((prev) => (prev.includes(nameLower) ? prev.filter((n) => n !== nameLower) : [...prev, nameLower]));
  }, []);

  const clearAll = useCallback(() => {
    setNames([]);
  }, []);

  return { names, toggle, clearAll };
}
