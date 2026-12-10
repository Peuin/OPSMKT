// Quy định tương tác hằng ngày của môi giới (bảng engagement_rules, edge function org-rules).
import { call } from './org';

export interface EngagementRule {
  id?: string; employee_id?: string | null;
  code: string; parent_code: string | null; label: string; min_per_day: number;
  window_start: string | null; window_end: string | null; note: string;
  require_source: boolean; active: boolean; sort: number;
}
export type RuleInput = Omit<EngagementRule, 'id' | 'employee_id'>;

export const rulesApi = {
  list: (employeeId?: string) => call<{ defaults: EngagementRule[]; overrides: EngagementRule[] }>('org-rules', employeeId ? `?employee_id=${employeeId}` : ''),
  save: (employeeId: string | null, rules: RuleInput[]) => call<EngagementRule[]>('org-rules', '', { method: 'PUT', body: { employee_id: employeeId, rules } }),
  reset: (employeeId: string) => call<{ reset: string }>('org-rules', `?employee_id=${employeeId}`, { method: 'DELETE' }),
};

/** Quy định áp dụng cho một môi giới: dòng riêng ghi đè dòng mặc định cùng mã. */
export function effectiveRules(defaults: EngagementRule[], overrides: EngagementRule[]) {
  const byCode = new Map(overrides.map((r) => [r.code, r]));
  const rows = defaults.map((d) => ({ rule: byCode.get(d.code) ?? d, custom: byCode.has(d.code), base: d as EngagementRule | null }));
  for (const o of overrides) if (!defaults.some((d) => d.code === o.code)) rows.push({ rule: o, custom: true, base: null });
  return rows.sort((a, b) => a.rule.sort - b.rule.sort || a.rule.code.localeCompare(b.rule.code));
}

export const toInput = (r: EngagementRule): RuleInput => ({
  code: r.code, parent_code: r.parent_code, label: r.label, min_per_day: r.min_per_day,
  window_start: r.window_start?.slice(0, 5) ?? null, window_end: r.window_end?.slice(0, 5) ?? null,
  note: r.note, require_source: r.require_source, active: r.active, sort: r.sort,
});
