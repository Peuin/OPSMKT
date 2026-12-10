import { useState } from 'react';
import type { CompetitorReport } from '../../services/serp';

export type SerpResearch = { keyword: string; market: string; report: CompetitorReport };
type HistoryEntry<T> = T & { id: string; savedAt: string };

export function useResearchHistory<T>(scope: string, type: 'serp' | 'brief') {
  const key = `opsmkt.research.${scope}.${type}.v1`;
  function read(): HistoryEntry<T>[] {
    try {
      const items = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  }
  const [entries, setEntries] = useState(read);

  function save(value: T, id: string = crypto.randomUUID()) {
    const entry = { ...value, id, savedAt: new Date().toISOString() };
    const next = [entry, ...read().filter((item) => item.id !== id)];
    localStorage.setItem(key, JSON.stringify(next));
    setEntries(next);
    return id;
  }

  return { entries, save };
}
