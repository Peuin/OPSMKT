// Đồng bộ danh sách dự án từ Supabase vào store cục bộ.
// Supabase là nguồn chính cho "có những dự án nào" (picker trên thanh trên cùng);
// mỗi dự án DB có một bản ghi cục bộ cùng id để các module cũ (nội dung, lịch, SEO…) vẫn chạy.
// Dự án chỉ có ở máy (ví dụ dữ liệu mẫu) không bị xoá, chỉ bị ẩn khỏi picker.
import { getDB, mutate } from './store';
import { blankProject } from '../features/projects/NewProjectModal';
import { projectApi, type DbProject } from '../services/projects';
import { hasSupabase } from '../services/supabase';

const DEFAULT_SIGNALS = { listenFor: '', exclude: '', sources: ['Reddit', 'Hacker News', 'Stack Overflow'], otherCommunities: '', minScore: 40, onlyQuestions: true, paused: false, autoCapture: false };

export function applyDbProjects(list: DbProject[]) {
  mutate((d) => {
    const ws = d.workspaces[0]?.id ?? '';
    for (const p of list) {
      const local = d.projects.find((x) => x.id === p.id);
      if (local) local.name = p.name;
      else d.projects.push({ ...blankProject(ws, p.name, p.url ?? ''), id: p.id, createdAt: p.created_at });
      if (!d.signalSettings[p.id]) d.signalSettings[p.id] = { ...DEFAULT_SIGNALS };
    }
    d.dbProjectIds = list.map((p) => p.id);
    if (!d.dbProjectIds.includes(d.activeProjectId)) d.activeProjectId = d.dbProjectIds[0] ?? d.activeProjectId;
  });
}

let inflight: Promise<void> | null = null;
/** Tải lại danh sách dự án từ Supabase. Lỗi (mất mạng, chưa đăng nhập) giữ nguyên danh sách cũ. */
export function syncDbProjects(): Promise<void> {
  if (!hasSupabase) return Promise.resolve();
  inflight ??= projectApi.list().then(applyDbProjects).catch(() => undefined).finally(() => { inflight = null; });
  return inflight;
}

/** Đặt dự án đang chọn (chỉ khi dự án có trong danh sách hiện tại). */
export function selectProject(id: string) {
  const ids = getDB().dbProjectIds;
  if (!ids || ids.includes(id)) mutate((d) => { d.activeProjectId = id; });
}
