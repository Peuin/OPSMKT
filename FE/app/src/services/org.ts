import { SUPABASE_URL, SUPABASE_KEY, supabase } from './supabase';

export type OrgRole = 'admin' | 'head_of_department' | 'employee';
export type EmployeeStatus = 'active' | 'suspended' | 'left';
export type AccountStatus = 'active' | 'paused' | 'revoked';
export const PLATFORMS = ['Facebook', 'TikTok', 'YouTube', 'Zalo', 'Instagram', 'Other'] as const;

export interface Department { id: string; code: string; name: string; active: boolean; created_at: string }
export interface Team { id: string; department_id: string; name: string; active: boolean; created_at: string }
export interface Employee {
  id: string; user_id: string | null; department_id: string | null; team_id: string | null;
  employee_code: string; display_name: string; email: string | null; title: string;
  team: string; pilot: boolean; consent_scope: string;
  role: OrgRole; status: EmployeeStatus; created_at: string;
  accounts?: EmployeeAccount[];
}
export interface EmployeeAccount {
  id: string; employee_id: string; platform: string; handle: string; url: string;
  status: AccountStatus; note: string; connected_at: string;
}
export interface DeptNode extends Department { teams?: Team[]; employees: Employee[] }
export interface MeResponse { employee: Employee | null; accounts: EmployeeAccount[]; role: OrgRole | null }

export async function call<T>(fn: string, path = '', opts: { method?: string; body?: unknown } = {}): Promise<T> {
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

export const orgApi = {
  me: () => call<MeResponse>('org-me'),
  tree: () => call<DeptNode[]>('org-tree'),

  createDepartment: (b: { code: string; name: string; active?: boolean }) => call<Department>('org-departments', '', { method: 'POST', body: b }),
  updateDepartment: (id: string, b: Partial<{ code: string; name: string; active: boolean }>) => call<Department>('org-departments', `/${id}`, { method: 'PATCH', body: b }),
  deleteDepartment: (id: string) => call<{ deleted: string }>('org-departments', `/${id}`, { method: 'DELETE' }),

  createTeam: (b: { department_id: string; name: string; active?: boolean }) => call<Team>('org-teams', '', { method: 'POST', body: b }),
  updateTeam: (id: string, b: Partial<{ name: string; department_id: string; active: boolean }>) => call<Team>('org-teams', `/${id}`, { method: 'PATCH', body: b }),
  deleteTeam: (id: string) => call<{ deleted: string }>('org-teams', `/${id}`, { method: 'DELETE' }),

  createEmployee: (b: {
    employee_code: string; display_name: string; email?: string; title?: string; team_id?: string | null;
    role?: OrgRole; status?: EmployeeStatus; pilot?: boolean; consent_scope?: string;
    department_id?: string | null; invite?: boolean;
  }) => call<Employee>('org-employees', '', { method: 'POST', body: b }),
  updateEmployee: (id: string, b: Partial<{ employee_code: string; display_name: string; email: string | null; title: string; team_id: string | null; role: OrgRole; status: EmployeeStatus; pilot: boolean; consent_scope: string; department_id: string | null; user_id: string | null }>) =>
    call<Employee>('org-employees', `/${id}`, { method: 'PATCH', body: b }),
  deleteEmployee: (id: string) => call<{ deleted: string }>('org-employees', `/${id}`, { method: 'DELETE' }),

  createAccount: (b: { employee_id: string; platform: string; handle: string; url?: string; status?: AccountStatus; note?: string }) =>
    call<EmployeeAccount>('org-accounts', '', { method: 'POST', body: b }),
  updateAccount: (id: string, b: Partial<{ platform: string; handle: string; url: string; status: AccountStatus; note: string }>) =>
    call<EmployeeAccount>('org-accounts', `/${id}`, { method: 'PATCH', body: b }),
  deleteAccount: (id: string) => call<{ deleted: string }>('org-accounts', `/${id}`, { method: 'DELETE' }),
};

export const ROLE_LABEL: Record<OrgRole, string> = { admin: 'Admin', head_of_department: 'Trưởng phòng', employee: 'Nhân viên' };
export const EMP_STATUS_LABEL: Record<string, string> = { active: 'Đang làm', suspended: 'Tạm ngưng', left: 'Đã nghỉ' };
export const ACCT_STATUS_LABEL: Record<string, string> = { active: 'Hoạt động', paused: 'Tạm dừng', revoked: 'Thu hồi' };
