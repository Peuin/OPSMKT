// View mode — chuyển đổi góc phải: Quản trị (đầy đủ) vs Môi giới (view công việc).
// Lưu localStorage; mọi component dùng chung 1 state qua external store.
import { useSyncExternalStore } from 'react';

export type ViewMode = 'admin' | 'broker';

const LS = 'opsmkt.view';
let mode: ViewMode = (localStorage.getItem(LS) as ViewMode) === 'broker' ? 'broker' : 'admin';
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useViewMode(): [ViewMode, (m: ViewMode) => void] {
  const v = useSyncExternalStore(subscribe, () => mode);
  return [v, (m) => { mode = m; localStorage.setItem(LS, m); listeners.forEach((l) => l()); }];
}
