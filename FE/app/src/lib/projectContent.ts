// Chiến dịch + bài đăng của một dự án (Supabase), dùng chung cho trang Dự án và Thư viện nội dung.
// Một bộ nhớ đệm duy nhất: trang nào thêm/sửa/xoá thì gọi refreshProjectContent, mọi trang đang mở cập nhật theo.
import { useEffect, useSyncExternalStore } from 'react';
import { projectApi, type DbCampaign, type DbPost } from '../services/projects';
import { hasSupabase } from '../services/supabase';

export interface ProjectContent { campaigns: DbCampaign[]; posts: DbPost[]; loaded: boolean; loading: boolean; error: string }
const EMPTY: ProjectContent = { campaigns: [], posts: [], loaded: false, loading: false, error: '' };
const cache = new Map<string, ProjectContent>();
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (id: string, patch: Partial<ProjectContent>) => { cache.set(id, { ...(cache.get(id) ?? EMPTY), ...patch }); emit(); };

/** Tải lại chiến dịch + bài đăng của dự án; các lệnh gọi trùng nhau dùng chung một request. */
export function refreshProjectContent(projectId: string): Promise<void> {
  if (!hasSupabase || !projectId) return Promise.resolve();
  const running = inflight.get(projectId);
  if (running) return running;
  set(projectId, { loading: true, error: '' });
  const p = Promise.all([projectApi.campaigns(projectId), projectApi.posts({ project_id: projectId })])
    .then(([campaigns, posts]) => set(projectId, { campaigns, posts, loaded: true, loading: false }))
    .catch((e: Error) => set(projectId, { loading: false, error: e.message }))
    .finally(() => inflight.delete(projectId));
  inflight.set(projectId, p);
  return p;
}

/** Đọc dữ liệu dự án; tự tải lại mỗi khi trang được mở để luôn khớp với trang kia. */
export function useProjectContent(projectId: string | undefined): ProjectContent & { reload: () => Promise<void> } {
  const snap = useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => (projectId ? cache.get(projectId) ?? EMPTY : EMPTY),
  );
  useEffect(() => { if (projectId) void refreshProjectContent(projectId); }, [projectId]);
  return { ...snap, reload: () => (projectId ? refreshProjectContent(projectId) : Promise.resolve()) };
}

/** Chạy một thao tác ghi rồi làm mới dữ liệu dự án. */
export async function mutateProject<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
  const r = await fn();
  await refreshProjectContent(projectId);
  return r;
}
