// Projects trên Supabase: projects → project_members → campaigns → posts.
// Đọc/ghi qua edge function org-projects / org-members / org-campaigns / org-posts;
// RLS quyết định ai thấy gì (admin: tất cả; thành viên: project của mình).
import { SUPABASE_URL, SUPABASE_KEY, supabase } from './supabase';

export type ProjectStatus = 'active' | 'paused' | 'archived';
export type MemberRole = 'lead' | 'member' | 'viewer';
export type MemberStatus = 'active' | 'paused' | 'left';
export type CampaignStatus = 'draft' | 'running' | 'paused' | 'done';
export type PostStatus = 'draft' | 'scheduled' | 'published' | 'failed';

export interface DbProject {
  id: string; code: string; name: string; url: string; description: string;
  status: ProjectStatus; created_by: string | null; created_at: string;
}
export interface DbMember {
  id: string; project_id: string; employee_id: string; project_role: MemberRole; title: string; status: MemberStatus; created_at: string;
  employees: { employee_code: string; display_name: string; team_id: string | null; department_id?: string | null; teams: { name: string } | null } | null;
}
export interface DbProjectDetail extends DbProject {
  members: DbMember[];
  counts: { campaigns: number; posts: number; assets: number };
}
export interface DbCampaign {
  id: string; project_id: string; title: string; brief: string; status: CampaignStatus;
  start_date: string | null; end_date: string | null; created_at: string;
}
export interface PostMetrics { exposure?: number; reach?: number; engagement?: number; replies?: number; [k: string]: unknown }
export interface DbPost {
  id: string; project_id: string; campaign_id: string | null; member_id: string | null;
  platform: string; content: string; status: PostStatus; scheduled_at: string | null; url: string;
  metrics: PostMetrics; created_at: string;
}

export interface CampaignTask {
  id: string;
  platform: string;
  content: string;
  url: string;
  status: PostStatus;
  campaigns: Pick<DbCampaign, 'id' | 'title' | 'start_date' | 'end_date'>;
}

async function call<T>(fn: string, path = '', opts: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!supabase) throw new Error('Chưa cấu hình Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY)');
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

export const projectApi = {
  list: () => call<DbProject[]>('org-projects'),
  get: (id: string) => call<DbProjectDetail>('org-projects', `/${id}`),
  create: (b: { code: string; name: string; description?: string; status?: ProjectStatus }) => call<DbProject>('org-projects', '', { method: 'POST', body: b }),
  update: (id: string, b: Partial<{ code: string; name: string; description: string; status: ProjectStatus }>) => call<DbProject>('org-projects', `/${id}`, { method: 'PATCH', body: b }),
  remove: (id: string) => call<{ deleted: string }>('org-projects', `/${id}`, { method: 'DELETE' }),

  members: (projectId: string) => call<DbMember[]>('org-members', qs({ project_id: projectId })),
  addMember: (b: { project_id: string; employee_id: string; project_role?: MemberRole; title?: string }) => call<DbMember>('org-members', '', { method: 'POST', body: b }),
  updateMember: (id: string, b: Partial<{ project_role: MemberRole; title: string; status: MemberStatus }>) => call<DbMember>('org-members', `/${id}`, { method: 'PATCH', body: b }),
  removeMember: (id: string) => call<{ deleted: string }>('org-members', `/${id}`, { method: 'DELETE' }),

  campaigns: (projectId?: string) => call<DbCampaign[]>('org-campaigns', qs({ project_id: projectId })),
  generateCampaign: (b: { project_id: string; title: string; brief: string; asset_names?: string[]; targets: { channel: string; language: string; format: string }[] }) =>
    call<{ campaign: DbCampaign; count: number }>('org-campaigns', '/generate', { method: 'POST', body: b }),
  myCampaignTasks: (memberId: string) => call<CampaignTask[]>('org-campaigns', `/my-tasks${qs({ member_id: memberId })}`),
  approveCampaign: (id: string) => call<DbCampaign>('org-campaigns', `/${id}/approve`, { method: 'POST' }),
  createCampaign: (b: { project_id: string; title: string; brief?: string; status?: CampaignStatus }) => call<DbCampaign>('org-campaigns', '', { method: 'POST', body: b }),

  updateCampaign: (id: string, b: Partial<{ title: string; brief: string; status: CampaignStatus; start_date: string | null; end_date: string | null }>) => call<DbCampaign>('org-campaigns', `/${id}`, { method: 'PATCH', body: b }),
  removeCampaign: (id: string) => call<{ deleted: string }>('org-campaigns', `/${id}`, { method: 'DELETE' }),

  posts: (p: { project_id?: string; campaign_id?: string } = {}) => call<DbPost[]>('org-posts', qs(p)),
  createPost: (b: { project_id: string; platform: string; campaign_id?: string | null; content?: string; status?: PostStatus; scheduled_at?: string | null; url?: string; metrics?: PostMetrics }) => call<DbPost>('org-posts', '', { method: 'POST', body: b }),
  updatePost: (id: string, b: Partial<{ campaign_id: string | null; platform: string; content: string; status: PostStatus; scheduled_at: string | null; url: string; metrics: PostMetrics }>) => call<DbPost>('org-posts', `/${id}`, { method: 'PATCH', body: b }),
  removePost: (id: string) => call<{ deleted: string }>('org-posts', `/${id}`, { method: 'DELETE' }),
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { active: 'Đang chạy', paused: 'Tạm dừng', archived: 'Lưu trữ' };
export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = { lead: 'Trưởng project', member: 'Thành viên', viewer: 'Chỉ xem' };
export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = { draft: 'Nháp', running: 'Đang chạy', paused: 'Tạm dừng', done: 'Hoàn tất' };
export const POST_STATUS_LABEL: Record<PostStatus, string> = { draft: 'Nháp', scheduled: 'Đã lên lịch', published: 'Đã đăng', failed: 'Lỗi' };
