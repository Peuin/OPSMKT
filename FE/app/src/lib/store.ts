import { useSyncExternalStore } from 'react';
import type { DB, Project, Piece, Alert } from './types';
import { buildSeed } from './seed';

const KEY = 'opsmkt.db.v1';
let state: DB = load();
const listeners = new Set<() => void>();
let saveTimer: number | undefined;

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch { /* bỏ qua */ }
  return buildSeed();
}

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
export const now = () => new Date().toISOString();

export function getDB() { return state; }
export function mutate(fn: (d: DB) => DB | void) {
  const draft = structuredClone(state);
  const res = fn(draft);
  state = res ?? draft;
  listeners.forEach((l) => l());
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota */ }
  }, 150);
}
export function resetDB() { state = buildSeed(); localStorage.removeItem(KEY); listeners.forEach((l) => l()); }
export function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function useDB<T>(sel: (d: DB) => T): T {
  // Snapshot là cả DB (tham chiếu ổn định) → selector được tính trong render, tránh vòng lặp snapshot mới.
  const db = useSyncExternalStore(subscribe, getDB);
  return sel(db);
}
export const useWholeDB = () => useDB((d) => d);

/** Dự án khả dụng: các dự án Supabase (khi đã đồng bộ), nếu chưa thì mọi dự án cục bộ. */
export const visibleProjects = (d: DB) => (d.dbProjectIds ? d.dbProjectIds.map((id) => d.projects.find((p) => p.id === id)).filter((p): p is Project => !!p) : d.projects);
export function useProject(): Project {
  return useDB((d) => { const vis = visibleProjects(d); return vis.find((p) => p.id === d.activeProjectId) ?? vis[0]; });
}
export const pieceText = (p: Piece) => p.versions[p.current]?.text ?? '';
export const pieceTitle = (p: Piece) => pieceText(p).split('\n').find((l) => l.trim())?.replace(/^#+\s*/, '').slice(0, 80) ?? '(trống)';

export function pushAlert(a: Omit<Alert, 'id' | 'at' | 'read'>) {
  mutate((d) => {
    const dup = d.alerts.find((x) => x.title === a.title && !x.read);
    if (dup) { dup.at = now(); return; }
    d.alerts.unshift({ ...a, id: uid('al'), at: now(), read: false });
  });
}
export function log(area: string, msg: string, level: 'info' | 'error' = 'info') {
  mutate((d) => { d.logs.unshift({ id: uid('lg'), at: now(), area, level, msg }); d.logs = d.logs.slice(0, 500); });
}

export const isPro = () => state.settings.license.plan === 'pro';
export const FREE_LIMITS = { workspaces: 1, projects: 2 };
