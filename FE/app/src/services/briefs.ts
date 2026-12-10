// Marketing briefs → bộ toolkit tự động (đề 04_San_xuat_Marketing).
// brief → versions (V1/V2 approved · V3 draft) → outputs (poster/fb/zalo/video).
// Chỉ version 'approved' được activate/generate; output 'draft' chờ lead/admin duyệt.
import { SUPABASE_URL, SUPABASE_KEY, supabase } from './supabase';

export type VersionStatus = 'draft' | 'approved' | 'superseded';
export type OutputKind = 'poster' | 'facebook' | 'zalo' | 'video' | 'ad_image' | 'post';
export type OutputStatus = 'draft' | 'approved' | 'rejected' | 'superseded';

export interface BriefFields {
  message: string; schedule: string; location: string; cta: string;
  headline?: string; notes?: string; hashtags?: string[];
  image_asset_ids?: string[]; logo_asset_id?: string;
  /** 'generic' → bộ Thiết kế tự do: poster AI + N ảnh quảng cáo + bài đăng chung (không gắn kênh). */
  design?: string; ad_image_count?: number;
  video?: boolean; video_seconds?: number;
}
export interface BriefVersion {
  id: string; brief_id: string; version: string; status: VersionStatus;
  fields: BriefFields; approved_by: string | null; approved_at: string | null; created_at: string;
}
export interface Brief {
  id: string; project_id: string; code: string; title: string;
  active_version_id: string | null; created_at: string;
  brief_versions?: Pick<BriefVersion, 'id' | 'version' | 'status' | 'approved_at'>[];
}
export interface Output {
  id: string; project_id: string; brief_id: string; version_id: string;
  kind: OutputKind; status: OutputStatus; title: string; content: string;
  payload: Record<string, unknown>; review_note: string;
  reviewed_by: string | null; reviewed_at: string | null; created_at: string;
  brief_versions?: { version: string; status?: VersionStatus; fields?: BriefFields };
}
export interface ActivateResult { activated?: string; generated?: string; version: string; outputs: Output[] }

async function call<T>(fn: string, path = '', opts: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!supabase) throw new Error('Chưa cấu hình Supabase');
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Chưa đăng nhập');
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}${path}`, {
    method: opts.method ?? 'GET',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `HTTP ${res.status}`);
  return json as T;
}
const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

export const briefApi = {
  list: (projectId?: string) => call<Brief[]>('org-briefs', qs({ project_id: projectId })),
  get: (id: string) => call<Omit<Brief, 'brief_versions'> & { brief_versions: BriefVersion[]; brief_outputs: Partial<Output>[] }>('org-briefs', `/${id}`),
  create: (b: { project_id: string; code: string; title: string }) => call<Brief>('org-briefs', '', { method: 'POST', body: b }),
  update: (id: string, b: Partial<{ code: string; title: string }>) => call<Brief>('org-briefs', `/${id}`, { method: 'PATCH', body: b }),
  remove: (id: string) => call<{ deleted: string }>('org-briefs', `/${id}`, { method: 'DELETE' }),

  addVersion: (briefId: string, b: { version: string; fields: BriefFields }) => call<BriefVersion>('org-briefs', `/${briefId}/versions`, { method: 'POST', body: b }),
  updateVersion: (id: string, b: Partial<{ version: string; fields: BriefFields; status: 'draft' | 'approved' }>) => call<BriefVersion>('org-briefs', `/versions/${id}`, { method: 'PATCH', body: b }),
  /** Chọn version đã duyệt làm bản đang dùng → thay bằng bộ nội dung mới. */
  activate: (versionId: string) => call<ActivateResult>('org-briefs', `/versions/${versionId}/activate`, { method: 'POST', body: {} }),
  /** Tái tạo toolkit cho version đang active (đã duyệt). */
  generate: (versionId: string) => call<ActivateResult>('org-briefs', `/versions/${versionId}/generate`, { method: 'POST', body: {} }),

  outputs: (p: { brief_id?: string; project_id?: string; version_id?: string; status?: OutputStatus; kind?: OutputKind } = {}) => call<Output[]>('org-outputs', qs(p)),
  output: (id: string) => call<Output>('org-outputs', `/${id}`),
  /** URL tải file (poster .svg / nội dung .txt) — cần fetch kèm Authorization. */
  outputFileUrl: (id: string) => `${SUPABASE_URL}/functions/v1/org-outputs/${id}/file`,
  review: (id: string, b: { status: 'approved' | 'rejected'; review_note?: string }) => call<Output>('org-outputs', `/${id}`, { method: 'PATCH', body: b }),
  removeOutput: (id: string) => call<{ deleted: string }>('org-outputs', `/${id}`, { method: 'DELETE' }),
};

export const VERSION_STATUS_LABEL: Record<VersionStatus, string> = { draft: 'Nháp', approved: 'Đã duyệt', superseded: 'Bản cũ' };
export const OUTPUT_STATUS_LABEL: Record<OutputStatus, string> = { draft: 'Chờ kiểm tra', approved: 'Đã duyệt', rejected: 'Bị loại', superseded: 'Bản cũ' };
export const OUTPUT_KIND_LABEL: Record<OutputKind, string> = { poster: 'Poster 1080×1350', facebook: 'Bài Facebook', zalo: 'Nội dung Zalo', video: 'Video dọc 1080×1920', ad_image: 'Ảnh quảng cáo', post: 'Bài đăng' };
