import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, FileCode2, Pencil, Plus, RefreshCw, RotateCcw, Save, Search, Trash2, Undo2, UserRound } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Switch, SwitchRow, Tabs, TextArea, toast } from '../../components/ui';
import { hasSupabase } from '../../services/supabase';
import { orgApi, type DeptNode } from '../../services/org';
import { effectiveRules, rulesApi, toInput, type EngagementRule, type RuleInput } from '../../services/rules';
import { useOrgMe } from '../auth/session';

type Row = RuleInput & { key: string; custom: boolean; base: RuleInput | null };
type Mode = 'default' | 'employee';
const newKey = () => Math.random().toString(36).slice(2, 9);
const blankRule = (sort: number): RuleInput => ({ code: '', parent_code: null, label: '', min_per_day: 1, window_start: null, window_end: null, note: '', require_source: false, active: true, sort });
const strip = ({ key: _k, custom: _c, base: _b, ...r }: Row): RuleInput => r;
const hhmm = (t: string | null) => t?.slice(0, 5) ?? '';
const fmtWindow = (r: RuleInput) => (r.window_start && r.window_end ? `${hhmm(r.window_start)}–${hhmm(r.window_end)}` : '');

/** Cảnh báo khi tổng chỉ tiêu con vượt chỉ tiêu cha (vd. Đăng bài 2 = chế biến 1 + tự phát triển 1). */
function parentWarnings(rows: RuleInput[]) {
  const out: string[] = [];
  for (const p of rows.filter((r) => r.active && !r.parent_code)) {
    const kids = rows.filter((r) => r.active && r.parent_code === p.code);
    const sum = kids.reduce((a, r) => a + r.min_per_day, 0);
    if (kids.length && sum > p.min_per_day) out.push(`${p.label || p.code}: tổng nhóm con (${sum}) lớn hơn tối thiểu của chỉ tiêu (${p.min_per_day}).`);
  }
  return out;
}
const totalMin = (rows: RuleInput[]) => rows.filter((r) => r.active && !r.parent_code).reduce((a, r) => a + r.min_per_day, 0);

/** Những trường khác mặc định, để hiện "mặc định: …" cạnh giá trị riêng. */
function diffFromBase(r: RuleInput, b: RuleInput | null) {
  if (!b) return [];
  const d: string[] = [];
  if (r.min_per_day !== b.min_per_day) d.push(`tối thiểu ${b.min_per_day}`);
  if (fmtWindow(r) !== fmtWindow(b)) d.push(`khung giờ ${fmtWindow(b) || 'cả ngày'}`);
  if (r.active !== b.active) d.push(b.active ? 'đang bật' : 'đang tắt');
  if (r.label !== b.label || r.note !== b.note || r.require_source !== b.require_source) d.push('nội dung khác');
  return d;
}

// ------------------------------------------------------------ danh sách ---

function RuleItem({ r, mode, editable, child, onEdit, onToggle, onRevert, onDelete }: {
  r: Row; mode: Mode; editable: boolean; child?: boolean;
  onEdit: () => void; onToggle: (v: boolean) => void; onRevert: () => void; onDelete: () => void;
}) {
  const diff = mode === 'employee' && r.custom ? diffFromBase(r, r.base) : [];
  const win = fmtWindow(r);
  return (
    <div className={`rule-item ${child ? 'child' : ''} ${r.active ? '' : 'off'}`}>
      <div className="rule-num"><b>{r.min_per_day}</b><span>/ngày</span></div>
      <div className="rule-body">
        <div className="row nowrap" style={{ gap: 8, minWidth: 0 }}>
          <span className="strong ellipsis">{r.label || '(chưa đặt tên)'}</span>
          <span className="rule-code">{r.code || '—'}</span>
          {mode === 'employee' && (r.custom ? <Badge tone="info">{r.base ? 'Riêng' : 'Chỉ tiêu riêng'}</Badge> : <Badge>Mặc định</Badge>)}
          {!r.active && <Badge tone="warning">{mode === 'employee' ? 'Được miễn' : 'Đang tắt'}</Badge>}
        </div>
        {r.note && <div className="small muted rule-note">{r.note}</div>}
        {(win || r.require_source || diff.length > 0) && (
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            {win && <span className="rule-chip on"><Clock size={12} />{win}</span>}
            {r.require_source && <span className="rule-chip on"><FileCode2 size={12} />Cần mã bài nguồn</span>}
            {diff.length > 0 && <span className="small muted">Mặc định: {diff.join(' · ')}</span>}
          </div>
        )}
      </div>
      <div className="rule-actions">
        {editable && <Switch on={r.active} onChange={onToggle} />}
        {editable && <button className="btn sm icon ghost" title="Sửa" onClick={onEdit}><Pencil size={14} /></button>}
        {editable && mode === 'employee' && r.custom && r.base && <button className="btn sm icon ghost" title="Về giá trị mặc định" onClick={onRevert}><Undo2 size={14} /></button>}
        {editable && (mode === 'default' || !r.base) && <button className="btn sm icon ghost" title="Xoá chỉ tiêu" onClick={onDelete}><Trash2 size={14} /></button>}
      </div>
    </div>
  );
}

function RulesList({ rows, setRows, editable, mode, onEdit }: {
  rows: Row[]; setRows: (r: Row[]) => void; editable: boolean; mode: Mode; onEdit: (r: Row) => void;
}) {
  const sorted = [...rows].sort((a, b) => a.sort - b.sort);
  const codes = new Set(rows.map((r) => r.code));
  const tops = sorted.filter((r) => !r.parent_code || !codes.has(r.parent_code));
  const patch = (key: string, p: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const item = (r: Row, child = false) => (
    <RuleItem key={r.key} r={r} mode={mode} editable={editable} child={child}
      onEdit={() => onEdit(r)}
      onToggle={(v) => patch(r.key, { active: v, custom: true })}
      onRevert={() => r.base && patch(r.key, { ...r.base, custom: false })}
      onDelete={() => {
        const kids = rows.filter((x) => x.parent_code === r.code && r.code);
        if (kids.length && !confirm(`Xoá "${r.label || r.code}" cùng ${kids.length} chỉ tiêu con?`)) return;
        setRows(rows.filter((x) => x.key !== r.key && !kids.includes(x)));
      }} />
  );
  return (
    <div className="rule-list">
      {tops.map((t) => {
        const kids = sorted.filter((r) => r.parent_code === t.code && r.key !== t.key);
        return (
          <div key={t.key} className="rule-group">
            {item(t)}
            {kids.length > 0 && <div className="rule-kids">{kids.map((k) => item(k, true))}</div>}
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------- hộp thoại ---

function RuleModal({ initial, isNew, lockCode, parents, onClose, onSave }: {
  initial: RuleInput; isNew: boolean; lockCode: boolean; parents: RuleInput[];
  onClose: () => void; onSave: (r: RuleInput) => void;
}) {
  const [r, setR] = useState<RuleInput>(initial);
  const [timed, setTimed] = useState(!!initial.window_start);
  const set = (p: Partial<RuleInput>) => setR({ ...r, ...p });
  const submit = () => {
    if (!/^[A-Z][A-Z0-9_]{1,31}$/.test(r.code)) return toast('Mã gồm chữ in hoa, số, _ (2–32 ký tự, bắt đầu bằng chữ)', true);
    if (!r.label.trim()) return toast('Cần tên chỉ tiêu', true);
    if (timed && (!r.window_start || !r.window_end)) return toast('Cần giờ bắt đầu và kết thúc', true);
    onSave({ ...r, label: r.label.trim(), note: r.note.trim(), window_start: timed ? hhmm(r.window_start) : null, window_end: timed ? hhmm(r.window_end) : null });
  };
  return (
    <Modal title={isNew ? 'Thêm chỉ tiêu' : `Sửa chỉ tiêu · ${initial.label || initial.code}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn primary" onClick={submit}>Xong</button></>}>
      <form className="col" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Tên chỉ tiêu *"><Input autoFocus value={r.label} onChange={(e) => set({ label: e.target.value })} placeholder="VD: Share" /></Field>
          <Field label="Mã *" hint={lockCode ? 'Mã theo quy định mặc định' : 'Chữ in hoa, số, _'}>
            <Input value={r.code} disabled={lockCode} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="VD: SHARE" />
          </Field>
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Tối thiểu mỗi ngày">
            <div className="row nowrap" style={{ gap: 6 }}>
              <button type="button" className="btn icon" onClick={() => set({ min_per_day: Math.max(0, r.min_per_day - 1) })}>−</button>
              <Input type="number" min={0} max={1000} value={r.min_per_day} style={{ textAlign: 'center' }} onChange={(e) => set({ min_per_day: Math.max(0, Math.min(1000, Math.trunc(Number(e.target.value) || 0))) })} />
              <button type="button" className="btn icon" onClick={() => set({ min_per_day: Math.min(1000, r.min_per_day + 1) })}>+</button>
            </div>
          </Field>
          <Field label="Thuộc chỉ tiêu">
            <select className="select" value={r.parent_code ?? ''} disabled={lockCode} onChange={(e) => set({ parent_code: e.target.value || null })}>
              <option value="">Chỉ tiêu độc lập</option>
              {parents.filter((p) => p.code && p.code !== r.code).map((p) => <option key={p.code} value={p.code}>Nhóm trong “{p.label || p.code}”</option>)}
            </select>
          </Field>
        </div>
        <Field label="Cách ghi nhận"><TextArea rows={2} value={r.note} onChange={(e) => set({ note: e.target.value })} placeholder="VD: Bình luận có liên quan trên bài công ty" /></Field>
        <SwitchRow label="Giới hạn khung giờ" hint="Chỉ ghi nhận khi thực hiện trong khung giờ này" on={timed} onChange={(v) => { setTimed(v); if (v && !r.window_start) set({ window_start: '08:00', window_end: '10:00' }); }} />
        {timed && (
          <div className="row nowrap" style={{ gap: 8 }}>
            <Input type="time" value={hhmm(r.window_start)} onChange={(e) => set({ window_start: e.target.value })} />
            <span className="muted">đến</span>
            <Input type="time" value={hhmm(r.window_end)} onChange={(e) => set({ window_end: e.target.value })} />
          </div>
        )}
        <SwitchRow label="Cần mã bài nguồn" hint="Bài phải ghi mã bài gốc của công ty" on={r.require_source} onChange={(v) => set({ require_source: v })} />
        <SwitchRow label="Đang áp dụng" on={r.active} onChange={(v) => set({ active: v })} />
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ trang --

export function EngagementRulesPage() {
  const { me } = useOrgMe();
  const isAdmin = me?.role === 'admin';
  const [tab, setTab] = useState<Mode>('default');
  const [defaults, setDefaults] = useState<EngagementRule[] | null>(null);
  const [overrides, setOverrides] = useState<EngagementRule[]>([]);
  const [tree, setTree] = useState<DeptNode[]>([]);
  const [error, setError] = useState('');
  const [defRows, setDefRows] = useState<Row[]>([]);
  const [empId, setEmpId] = useState('');
  const [empRows, setEmpRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<{ row: Row | null; mode: Mode } | null>(null);

  const load = useCallback(() => {
    if (!hasSupabase) return;
    setError('');
    Promise.all([rulesApi.list(), orgApi.tree()])
      .then(([r, t]) => {
        setDefaults(r.defaults); setOverrides(r.overrides); setTree(t);
        setDefRows(r.defaults.map((d) => ({ ...toInput(d), key: newKey(), custom: true, base: null })));
        setDirty(false);
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const employees = useMemo(() => tree.flatMap((d) => d.employees.map((e) => ({ ...e, dept: d.name }))), [tree]);
  const customCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of overrides) if (o.employee_id) m.set(o.employee_id, (m.get(o.employee_id) ?? 0) + 1);
    return m;
  }, [overrides]);
  const shown = employees.filter((e) => !q.trim() || [e.display_name, e.employee_code, e.team, e.dept].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())));
  const selected = employees.find((e) => e.id === empId);

  // Không phải admin: mở thẳng quy định của chính mình.
  useEffect(() => { if (me && !isAdmin && me.employee && !empId) { setEmpId(me.employee.id); setTab('employee'); } }, [me, isAdmin, empId]);
  // Admin vào tab môi giới: chọn sẵn người đầu tiên.
  useEffect(() => { if (isAdmin && tab === 'employee' && !empId && employees[0]) setEmpId(employees[0].id); }, [isAdmin, tab, empId, employees]);

  useEffect(() => {
    if (!empId || !defaults) return;
    setDirty(false);
    setEmpRows(effectiveRules(defaults, overrides.filter((o) => o.employee_id === empId))
      .map(({ rule, custom, base }) => ({ ...toInput(rule), key: newKey(), custom, base: base ? toInput(base) : null })));
  }, [empId, defaults, overrides]);

  if (!hasSupabase) return <div className="page"><PageHeader title="Quy định tương tác" /><Card><Empty>Chưa cấu hình Supabase.</Empty></Card></div>;

  const switchEmployee = (id: string) => {
    if (dirty && !confirm('Bỏ các thay đổi chưa lưu?')) return;
    setEmpId(id);
  };
  const switchTab = (t: Mode) => {
    if (dirty && !confirm('Bỏ các thay đổi chưa lưu?')) return;
    if (dirty) load();
    setTab(t);
  };
  const saveDefaults = async () => {
    setBusy(true);
    try { await rulesApi.save(null, defRows.map(strip)); toast('Đã lưu quy định mặc định'); load(); }
    catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const saveEmployee = async () => {
    if (!selected) return;
    const rows = empRows.filter((r) => r.custom && diffFromBase(r, r.base).length + (r.base ? 0 : 1) > 0).map(strip);
    setBusy(true);
    try { await rulesApi.save(selected.id, rows); toast(rows.length ? `Đã lưu quy định riêng cho ${selected.display_name}` : `${selected.display_name} dùng quy định mặc định`); load(); }
    catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const resetEmployee = async () => {
    if (!selected || !confirm(`Bỏ toàn bộ quy định riêng của ${selected.display_name} và dùng quy định mặc định?`)) return;
    setBusy(true);
    try { await rulesApi.reset(selected.id); toast('Đã về quy định mặc định'); load(); }
    catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };

  const rowsOf = (m: Mode) => (m === 'default' ? defRows : empRows);
  const setRowsOf = (m: Mode) => (r: Row[]) => { (m === 'default' ? setDefRows : setEmpRows)(r); setDirty(true); };
  const applyEdit = (m: Mode, row: Row | null, r: RuleInput) => {
    const rows = rowsOf(m);
    if (rows.some((x) => x.code === r.code && x.key !== row?.key)) return toast(`Mã ${r.code} đã có`, true);
    if (!row) setRowsOf(m)([...rows, { ...r, key: newKey(), custom: true, base: null, sort: r.parent_code ? (rows.find((x) => x.code === r.parent_code)?.sort ?? 0) + 1 + rows.filter((x) => x.parent_code === r.parent_code).length : (Math.max(0, ...rows.map((x) => x.sort)) + 10) }]);
    else {
      // Đổi mã chỉ tiêu cha → cập nhật luôn các chỉ tiêu con.
      setRowsOf(m)(rows.map((x) => (x.key === row.key ? { ...x, ...r, custom: true } : row.code && x.parent_code === row.code && r.code !== row.code ? { ...x, parent_code: r.code } : x)));
    }
    setEditing(null);
  };

  const warn = parentWarnings(rowsOf(tab));
  const saveBar = (onSave: () => void, extra?: React.ReactNode) => isAdmin && (
    <div className="row">
      {extra}
      <button className="btn sm" onClick={() => setEditing({ row: null, mode: tab })}><Plus size={14} />{tab === 'default' ? 'Thêm chỉ tiêu' : 'Chỉ tiêu riêng'}</button>
      <button className="btn sm primary" disabled={busy || !dirty} onClick={onSave}><Save size={14} />{busy ? 'Đang lưu…' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}</button>
    </div>
  );

  return (
    <div className="page">
      <PageHeader crumb="Tổ chức" title="Quy định tương tác"
        sub="Chỉ tiêu tối thiểu mỗi ngày của môi giới trên bài của công ty. Admin đặt bộ mặc định và có thể đặt quy định riêng cho từng môi giới."
        actions={<button className="btn icon" title="Tải lại" onClick={() => { if (!dirty || confirm('Bỏ các thay đổi chưa lưu?')) load(); }}><RefreshCw /></button>} />
      {error && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}
      {!defaults && !error && <div className="muted">Đang tải quy định…</div>}
      {defaults && (<>
        {isAdmin && <Tabs tabs={[{ id: 'default', label: 'Mặc định công ty' }, { id: 'employee', label: <>Theo môi giới {customCount.size > 0 && <Badge tone="info">{customCount.size} riêng</Badge>}</> }]} value={tab} onChange={switchTab} />}
        <div style={{ height: 14 }} />

        {tab === 'default' && (
          <Card title={<span>Quy định mặc định <span className="muted small">· {defRows.filter((r) => r.active).length} chỉ tiêu · tổng {totalMin(defRows)} lượt/ngày</span></span>}
            actions={saveBar(saveDefaults)}>
            {defRows.length === 0 ? <Empty>Chưa có chỉ tiêu nào.</Empty>
              : <RulesList rows={defRows} setRows={setRowsOf('default')} editable={isAdmin} mode="default" onEdit={(row) => setEditing({ row, mode: 'default' })} />}
            {warn.map((w) => <div key={w} className="small row rule-warn"><AlertTriangle size={14} />{w}</div>)}
            {!isAdmin && <div className="small muted" style={{ marginTop: 8 }}>Chỉ admin được sửa quy định.</div>}
          </Card>
        )}

        {tab === 'employee' && (
          <div className={isAdmin ? 'rules-split' : ''}>
            {isAdmin && (
              <Card title={`Môi giới (${employees.length})`}>
                <div className="rel" style={{ marginBottom: 8 }}>
                  <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-subtle)' }} />
                  <input className="input" placeholder="Tìm tên, mã, team…" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} />
                </div>
                <div className="col rules-people">
                  {shown.length === 0 && <div className="small muted">Không có môi giới khớp.</div>}
                  {shown.map((e) => (
                    <button key={e.id} className={`menu-item ${e.id === empId ? 'active' : ''}`} onClick={() => switchEmployee(e.id)}>
                      <UserRound size={15} />
                      <span className="grow" style={{ minWidth: 0 }}><div className="ellipsis">{e.display_name}</div><div className="small muted ellipsis">{[e.employee_code, e.dept, e.team].filter(Boolean).join(' · ')}</div></span>
                      {customCount.get(e.id) ? <Badge tone="info">{customCount.get(e.id)} riêng</Badge> : null}
                    </button>
                  ))}
                </div>
              </Card>
            )}
            <Card title={selected ? <span>{selected.display_name} <span className="muted small">· {selected.employee_code} · tổng {totalMin(empRows)} lượt/ngày</span></span> : 'Quy định của môi giới'}
              actions={selected && saveBar(saveEmployee, customCount.get(selected.id)
                ? <button className="btn sm" disabled={busy} onClick={resetEmployee}><RotateCcw size={14} />Về mặc định</button> : null)}>
              {!selected ? <Empty>{isAdmin ? 'Chọn một môi giới để xem và chỉnh quy định.' : 'Tài khoản của bạn chưa gắn với hồ sơ môi giới.'}</Empty> : (<>
                {isAdmin && <div className="small muted" style={{ marginBottom: 10 }}>Sửa một chỉ tiêu để đặt giá trị riêng cho môi giới này; tắt để miễn. Chỉ tiêu ghi “Mặc định” tự theo bộ mặc định khi bộ đó thay đổi.</div>}
                <RulesList rows={empRows} setRows={setRowsOf('employee')} editable={isAdmin} mode="employee" onEdit={(row) => setEditing({ row, mode: 'employee' })} />
                {warn.map((w) => <div key={w} className="small row rule-warn"><AlertTriangle size={14} />{w}</div>)}
              </>)}
            </Card>
          </div>
        )}
      </>)}

      {editing && (
        <RuleModal
          initial={editing.row ? strip(editing.row) : blankRule(0)}
          isNew={!editing.row}
          lockCode={editing.mode === 'employee' && !!editing.row?.base}
          parents={rowsOf(editing.mode).filter((r) => !r.parent_code)}
          onClose={() => setEditing(null)}
          onSave={(r) => applyEdit(editing.mode, editing.row, r)} />
      )}
    </div>
  );
}
