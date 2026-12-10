// Broker workspace — nhật ký tương tác (bảng interactions, edge function org-interactions).
// Chỉ tiêu nằm ở engagement_rules → services/rules.ts (defaults + override theo môi giới).
// Interactions gắn project_members → cùng 1 nhân viên ở 2 project có 2 lịch sử riêng.
import { call } from './org';
import type { EngagementRule } from './rules';
import type { DbMember } from './projects';

export type InteractionKind = 'like' | 'share' | 'comment' | 'post_remix' | 'post_original';
export const INTERACTION_KINDS: InteractionKind[] = ['like', 'share', 'comment', 'post_remix', 'post_original'];

export type SubmissionStatus = 'DRAFT' | 'PENDING' | 'VERIFIED' | 'UNAVAILABLE' | 'REJECTED';
export type ReviewStatus = Exclude<SubmissionStatus, 'DRAFT'>;

export interface Interaction {
  id: string; member_id: string; kind: InteractionKind; source_ref: string;
  post_id: string | null; url: string; note: string; created_at: string;
  // nộp & duyệt (migration 20261211190000) — có thể thiếu nếu DB chưa chạy migration
  status?: SubmissionStatus; origin?: 'manual' | 'import'; submission_id?: string; broker_code?: string;
  account_claim?: string; platform?: string; metric?: string; post_type_claim?: string; image_file?: string;
  submitted_at?: string | null; reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string;
}
/** Dòng trong hàng chờ duyệt của trưởng dự án (kèm thông tin môi giới). */
export interface ReviewItem extends Interaction { project_id: string; employee_id: string; employee_code: string; display_name: string }
export interface ImportResult { inserted: number; skipped: number; errors: { row: number; error: string }[] }

/** Trạng thái của một bản ghi; bản ghi cũ (trước migration) coi như đã nộp. */
export const statusOf = (i: Pick<Interaction, 'status'>): SubmissionStatus => i.status ?? 'PENDING';
export const STATUS_INFO: Record<SubmissionStatus, { label: string; tone: string; hint: string }> = {
  DRAFT:       { label: 'Chưa nộp',     tone: '',        hint: 'Đã ghi/nhập nhưng chưa nộp cho quản lý' },
  PENDING:     { label: 'Chờ duyệt',    tone: 'info',    hint: 'Tự khai, đang chờ trưởng dự án duyệt — không phải vi phạm' },
  VERIFIED:    { label: 'Đã xác minh',  tone: 'success', hint: 'Dữ liệu đã được xác minh (mô phỏng hoặc trưởng dự án xác nhận)' },
  UNAVAILABLE: { label: 'Không xác minh được', tone: 'warning', hint: 'Không có quyền hoặc không quan sát được bài — không phải vi phạm' },
  REJECTED:    { label: 'Không hợp lệ', tone: 'danger',  hint: 'Bị loại, không tính vào chỉ tiêu' },
};

// ------------------------------------------------------------ import file --
export const TEMPLATE_COLUMNS = ['submission_id', 'broker_id', 'account_claim', 'platform', 'metric', 'post_type_claim', 'company_post_id', 'submitted_url', 'image_file', 'submitted_at'] as const;
export type TemplateRow = Record<(typeof TEMPLATE_COLUMNS)[number], string>;

/** Đọc CSV/TSV (tự nhận dấu phân cách tab, phẩy hoặc chấm phẩy; hỗ trợ ô có ngoặc kép). */
export function parseTable(text: string): { header: string[]; rows: string[][] } {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const out: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) out.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) out.push(row);
  const [header = [], ...rows] = out;
  return { header: header.map((h) => h.trim().toLowerCase()), rows };
}

/** Ghép cột theo tên tiêu đề; trả về lỗi nếu thiếu cột bắt buộc. */
export function toTemplateRows(text: string): { rows: TemplateRow[]; missing: string[] } {
  const { header, rows } = parseTable(text);
  const missing = TEMPLATE_COLUMNS.filter((c) => !header.includes(c));
  const idx = Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c, header.indexOf(c)]));
  return {
    missing,
    rows: rows.map((r) => Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c, idx[c] >= 0 ? (r[idx[c]] ?? '').trim() : ''])) as TemplateRow),
  };
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function templateCsv(brokerCode: string) {
  const d = vnDay();
  const sample = [
    [`${brokerCode}-${d}-01`, brokerCode, 'ten.tai.khoan', 'Facebook', 'LIKE', '', 'CP101', 'https://facebook.com/…', '', `${d}T08:15:00+07:00`],
    [`${brokerCode}-${d}-02`, brokerCode, 'ten.tai.khoan', 'Facebook', 'POST', 'REMIX', 'CP101', 'https://facebook.com/…', 'anh-bai-01.jpg', `${d}T09:05:00+07:00`],
    [`${brokerCode}-${d}-03`, brokerCode, '@ten.tiktok', 'TikTok', 'POST', 'ORIGINAL', '', 'https://tiktok.com/…', '', `${d}T19:30:00+07:00`],
  ];
  return [TEMPLATE_COLUMNS.join(','), ...sample.map((r) => r.map(csvCell).join(','))].join('\n');
}

/** Kịch bản xác thực (đề 05 · Xac_thuc_*): đủ các ca — trùng link/đổi tham số,
    ảnh trùng, sai tác giả, ngoài khung giờ, nền tảng không quan sát được.
    Import vào bản nháp → nộp → AI xác thực sẽ phân loại từng dòng. */
export function verifyScenarioCsv(brokerCode: string, acct: string) {
  const d = vnDay();
  const a = (acct || `@${brokerCode.toLowerCase()}`).replace(/^@/, '');
  const rows: string[][] = [
    [`${brokerCode}-${d}-V01`, brokerCode, a, 'Facebook', 'LIKE', '', 'CP101', 'https://fb.com/company/posts/CP101', '', `${d}T08:15:00+07:00`],
    [`${brokerCode}-${d}-V02`, brokerCode, a, 'Facebook', 'LIKE', '', 'CP101', 'https://fb.com/company/posts/CP101?fbclid=xyz', '', `${d}T08:40:00+07:00`],
    [`${brokerCode}-${d}-V03`, brokerCode, a, 'Facebook', 'SHARE', '', 'CP101', `https://fb.com/${a}/posts/s1`, 'share-1.jpg', `${d}T09:00:00+07:00`],
    [`${brokerCode}-${d}-V04`, brokerCode, a, 'Facebook', 'COMMENT', '', 'CP201', '', 'cmt-1.jpg', `${d}T09:20:00+07:00`],
    [`${brokerCode}-${d}-V05`, brokerCode, a, 'Facebook', 'COMMENT', '', 'CP202', 'https://example.invalid/company/CP202', '', `${d}T09:30:00+07:00`],
    [`${brokerCode}-${d}-V06`, brokerCode, a, 'Facebook', 'POST', 'REMIX', 'CP301', `https://fb.com/${a}/posts/r1`, 'remix-1.jpg', `${d}T09:45:00+07:00`],
    [`${brokerCode}-${d}-V07`, brokerCode, a, 'Facebook', 'POST', 'REMIX', 'CP301', `https://fb.com/${a}/posts/r1?utm_source=share`, '', `${d}T09:50:00+07:00`],
    [`${brokerCode}-${d}-V08`, brokerCode, a, 'Facebook', 'POST', 'ORIGINAL', '', `https://fb.com/${a}/posts/o1`, 'own-1.jpg', `${d}T15:30:00+07:00`],
    [`${brokerCode}-${d}-V09`, brokerCode, a, 'Facebook', 'POST', 'ORIGINAL', '', 'https://fb.com/nguoi.khac/posts/o2', 'own-2.jpg', `${d}T20:00:00+07:00`],
    [`${brokerCode}-${d}-V10`, brokerCode, a, 'Zalo', 'SHARE', '', 'CP104', 'https://zalo.me/share/cp104', 'zalo-1.jpg', `${d}T08:30:00+07:00`],
    [`${brokerCode}-${d}-V11`, brokerCode, a, 'Facebook', 'SHARE', '', 'CP105', `https://fb.com/${a}/posts/s5`, 'share-1.jpg', `${d}T10:00:00+07:00`],
  ];
  return [TEMPLATE_COLUMNS.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
}

/** Mã chỉ tiêu (engagement_rules.code) → loại tương tác ghi vào interactions.kind. */
export const CODE_TO_KIND: Record<string, InteractionKind> = {
  LIKE: 'like', SHARE: 'share', COMMENT: 'comment',
  POST_REPURPOSE: 'post_remix', POST_REMIX: 'post_remix', POST_ORIGINAL: 'post_original',
};
export const kindOf = (r: Pick<EngagementRule, 'code'>): InteractionKind | null =>
  CODE_TO_KIND[r.code] ?? (INTERACTION_KINDS.includes(r.code.toLowerCase() as InteractionKind) ? r.code.toLowerCase() as InteractionKind : null);

export const brokerApi = {
  myMemberships: (employeeId: string) => call<DbMember[]>('org-members', `?employee_id=${employeeId}`),

  interactions: (p: { member_id?: string; project_id?: string; from?: string; to?: string; kind?: InteractionKind }) => {
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return call<Interaction[]>('org-interactions', q ? `?${q}` : '');
  },
  logInteraction: (b: { member_id: string; kind: InteractionKind; source_ref?: string; post_id?: string; url?: string; note?: string }) =>
    call<Interaction>('org-interactions', '', { method: 'POST', body: b }),
  removeInteraction: (id: string) => call<{ deleted: string }>('org-interactions', `/${id}`, { method: 'DELETE' }),

  importRows: (memberId: string, rows: TemplateRow[]) => call<ImportResult>('org-interactions', '/import', { method: 'POST', body: { member_id: memberId, rows } }),
  submit: (memberId: string, ids?: string[]) => call<{ submitted: number }>('org-interactions', '/submit', { method: 'POST', body: { member_id: memberId, ids } }),
  reviewQueue: (p: { project_id?: string; status?: ReviewStatus; from?: string }) => {
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return call<ReviewItem[]>('org-interactions', `/review${q ? `?${q}` : ''}`);
  },
  review: (id: string, status: ReviewStatus, review_note = '') => call<Interaction>('org-interactions', `/${id}`, { method: 'PATCH', body: { status, review_note } }),
  simulate: (b: { project_id?: string; ids?: string[] }) => call<{ checked: number; VERIFIED: number; UNAVAILABLE: number; REJECTED: number }>('org-interactions', '/simulate', { method: 'POST', body: b }),
  /** AI xác thực các bản PENDING — trả thêm `results` kèm lý do từng dòng. */
  verify: (b: { project_id?: string; ids?: string[] }) =>
    call<{ checked: number; VERIFIED: number; UNAVAILABLE: number; REJECTED: number; results: { id: string; status: ReviewStatus; note: string }[] }>('org-interactions', '/verify', { method: 'POST', body: b }),
};

export const KIND_LABEL: Record<InteractionKind, string> = {
  like: 'LIKE', share: 'SHARE', comment: 'COMMENT',
  post_remix: 'Bài chế biến', post_original: 'Bài tự phát triển',
};

// ------------------------------------------------- giờ VN cho khung giờ --
const VN_TZ = 'Asia/Ho_Chi_Minh';
/** HH:mm theo giờ VN của một timestamp. */
export const vnTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: VN_TZ });
/** Ngày YYYY-MM-DD theo giờ VN. */
export const vnDay = (d: Date | string = new Date()) =>
  new Date(d).toLocaleDateString('en-CA', { timeZone: VN_TZ });
/** Mốc ISO đầu ngày hôm nay theo giờ VN. */
export const vnTodayStartIso = () => new Date(`${vnDay()}T00:00:00+07:00`).toISOString();
/** Timestamp có nằm trong khung giờ (VN) của rule không; không có khung = luôn hợp lệ. */
export const inWindow = (iso: string, ws: string | null, we: string | null) =>
  !ws || !we || ((vnTime(iso) >= ws.slice(0, 5)) && (vnTime(iso) <= we.slice(0, 5)));
