import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as RMouseEvent, type ReactNode } from 'react';
import { Building2, ChevronsDownUp, ChevronsUpDown, Minus, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserRound, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { Badge, Card, Drawer, Empty, Field, Input, Modal, PageHeader, Select, toast } from '../../components/ui';
import { hasSupabase } from '../../services/supabase';
import {
  orgApi, PLATFORMS, ROLE_LABEL, EMP_STATUS_LABEL, ACCT_STATUS_LABEL,
  type AccountStatus, type Department, type DeptNode, type Employee, type EmployeeAccount, type EmployeeStatus, type OrgRole, type Team,
} from '../../services/org';
import { useOrgMe } from '../auth/session';

const COMPANY_NAME = 'Công ty Kansas';
const NO_TEAM = 'Chưa gán team';

// Pastel tones for department branches (root = blue), cycling past 6.
const TONES = ['red', 'green', 'purple', 'amber', 'teal', 'yellow'] as const;

interface TeamNode { key: string; name: string; members: Employee[] }

/** Group a department's employees into teams, natural-sorted, unassigned last. */
function teamsOf(emps: Employee[]): TeamNode[] {
  const by = new Map<string, Employee[]>();
  for (const e of emps) {
    const t = e.team?.trim() || NO_TEAM;
    by.set(t, [...(by.get(t) ?? []), e]);
  }
  return [...by.entries()]
    .sort(([a], [b]) => (a === NO_TEAM ? 1 : b === NO_TEAM ? -1 : a.localeCompare(b, 'vi', { numeric: true })))
    .map(([name, members]) => ({ key: name, name, members: members.sort((x, y) => Number(y.role === 'head_of_department') - Number(x.role === 'head_of_department')) }));
}

export function OrgChartPage() {
  const { me, loading: meLoading } = useOrgMe();
  const [tree, setTree] = useState<DeptNode[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [modal, setModal] = useState<
    | { kind: 'dept'; dept?: Department }
    | { kind: 'team'; team?: Team; deptId: string }
    | { kind: 'emp'; emp?: Employee; deptId?: string }
    | { kind: 'acct'; acct?: EmployeeAccount; employeeId: string }
    | null
  >(null);

  const role = me?.role ?? null;
  const reload = useCallback(() => {
    if (!hasSupabase) return;
    setError('');
    orgApi.tree().then(setTree).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(reload, [reload]);

  // --------------------------------------------------- derived structure --
  const { admins, depts, total } = useMemo(() => {
    const all = tree ?? [];
    const unassigned = all.find((d) => d.id === 'no-department')?.employees ?? [];
    const real = all.filter((d) => d.id !== 'no-department');
    const loose = unassigned.filter((e) => e.role !== 'admin');
    const depts = loose.length ? [...real, { id: 'no-department', code: '', name: 'Chưa phân phòng', active: true, created_at: '', employees: loose }] : real;
    return {
      admins: [...all.flatMap((d) => d.employees.filter((e) => e.role === 'admin'))],
      depts: depts.map((d) => ({ dept: d, teams: teamsOf(d.employees.filter((e) => e.role !== 'admin')) })),
      total: all.reduce((n, d) => n + d.employees.length, 0),
    };
  }, [tree]);

  const q = search.trim().toLowerCase();
  const match = useCallback((e: Employee) =>
    !q || e.display_name.toLowerCase().includes(q) || e.employee_code.toLowerCase().includes(q)
    || (e.email ?? '').toLowerCase().includes(q) || (e.team ?? '').toLowerCase().includes(q), [q]);

  // Searching auto-expands every branch holding a match.
  const isOpen = (key: string, dflt: boolean) => (q ? true : open[key] ?? dflt);
  const toggle = (key: string, dflt: boolean) => setOpen((o) => ({ ...o, [key]: !(o[key] ?? dflt) }));
  const setAll = (v: boolean) => {
    const next: Record<string, boolean> = { root: true };
    for (const { dept, teams } of depts) { next[`d:${dept.id}`] = v; for (const t of teams) next[`t:${dept.id}:${t.key}`] = v; }
    setOpen(next);
  };

  // ---------------------------------------------------- canvas: pan + center --
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const onDown = (e: RMouseEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, .oc-member')) return;
    const c = canvas.current!; drag.current = { x: e.clientX, y: e.clientY, l: c.scrollLeft, t: c.scrollTop };
  };
  const onMove = (e: RMouseEvent) => {
    const d = drag.current; if (!d) return;
    canvas.current!.scrollLeft = d.l - (e.clientX - d.x);
    canvas.current!.scrollTop = d.t - (e.clientY - d.y);
  };
  const centered = useRef(false);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !tree || centered.current) return;
    c.scrollLeft = (c.scrollWidth - c.clientWidth) / 2;
    centered.current = true;
  }, [tree]);

  if (!hasSupabase) {
    return (
      <div className="page">
        <PageHeader title="Sơ đồ tổ chức" />
        <Card><Empty>Chưa cấu hình Supabase. Điền <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> vào <code>.env</code> rồi khởi động lại.</Empty></Card>
      </div>
    );
  }

  const canAdmin = role === 'admin';
  const myDept = me?.employee?.department_id ?? null;
  const myEmpId = me?.employee?.id ?? null;
  const canEditAccounts = (emp: Employee) =>
    canAdmin || (role === 'head_of_department' && emp.department_id === myDept) || emp.id === myEmpId;

  const allEmps = (tree ?? []).flatMap((d) => d.employees);
  const selEmp = selected ? allEmps.find((e) => e.id === selected) ?? null : null;

  const delDept = async (d: Department) => {
    if (!confirm(`Xóa phòng "${d.name}"? Nhân viên thuộc phòng sẽ mất gắn kết.`)) return;
    try { await orgApi.deleteDepartment(d.id); toast('Đã xóa phòng'); reload(); } catch (e) { toast((e as Error).message, true); }
  };
  const delTeam = async (t: Team) => {
    if (!confirm(`Xóa team "${t.name}"? Nhân viên thuộc team sẽ mất gắn kết.`)) return;
    try { await orgApi.deleteTeam(t.id); toast('Đã xóa team'); reload(); } catch (e) { toast((e as Error).message, true); }
  };
  const delEmp = async (e: Employee) => {
    if (!confirm(`Xóa nhân viên "${e.display_name}"? Tài khoản MXH của họ cũng bị xóa.`)) return;
    try { await orgApi.deleteEmployee(e.id); toast('Đã xóa nhân viên'); setSelected(null); reload(); } catch (err2) { toast((err2 as Error).message, true); }
  };
  const delAcct = async (a: EmployeeAccount) => {
    if (!confirm(`Xóa tài khoản ${a.platform} · ${a.handle}?`)) return;
    try { await orgApi.deleteAccount(a.id); toast('Đã xóa tài khoản'); reload(); } catch (e) { toast((e as Error).message, true); }
  };

  const visibleDepts = depts
    .map(({ dept, teams }) => ({ dept, teams: teams.map((t) => ({ ...t, shown: t.members.filter(match) })).filter((t) => !q || t.shown.length) }))
    .filter(({ teams }) => !q || teams.length);
  const rootOpen = isOpen('root', true);

  // Departments hang off the admin node when there is one, else off the company.
  const deptBranch = rootOpen && (
    <ul>
      {visibleDepts.map(({ dept, teams }, i) => {
        const dKey = `d:${dept.id}`;
        const dOpen = isOpen(dKey, false);
        const tone = dept.id === 'no-department' ? 'gray' : TONES[i % TONES.length];
        const head = dept.employees.find((e) => e.role === 'head_of_department');
        const members = teams.reduce((n, t) => n + t.members.length, 0);
        return (
          <li key={dept.id}>
            <div className="oc-branch">
            <Node tone={tone} dept open={dOpen} hasKids={teams.length > 0} onToggle={() => toggle(dKey, false)} dim={!dept.active}
              actions={canAdmin && dept.id !== 'no-department' && <>
                <button className="oc-act" title="Thêm team" onClick={() => setModal({ kind: 'team', deptId: dept.id })}><Users size={13} /></button>
                <button className="oc-act" title="Thêm nhân viên" onClick={() => setModal({ kind: 'emp', deptId: dept.id })}><Plus size={13} /></button>
                <button className="oc-act" title="Sửa phòng" onClick={() => setModal({ kind: 'dept', dept })}><Pencil size={12} /></button>
                <button className="oc-act" title="Xóa phòng" onClick={() => delDept(dept)}><Trash2 size={12} /></button>
              </>}>
              <div className="oc-kicker"><Building2 size={12} />{dept.code || 'Phòng ban'}</div>
              <div className="oc-title">{dept.name}</div>
              {head && <div className="oc-sub">TP: {head.display_name}</div>}
              <div className="oc-meta">{teams.length} team · {members} người{!dept.active && ' · ngừng'}</div>
            </Node>
            {dOpen && teams.length > 0 && (
              <div className="oc-vlist">
                {teams.map((t) => {
                  const tKey = `t:${dept.id}:${t.key}`;
                  const tOpen = isOpen(tKey, false);
                  return (
                    <div className="oc-vitem" key={t.key}>
                      <Node tone={tone} soft open={tOpen} hasKids={t.shown.length > 0} onToggle={() => toggle(tKey, false)}
                        actions={canAdmin && dept.id !== 'no-department' && dept.teams?.find((x) => x.id === t.key || x.name === t.name) && (() => {
                          const real = dept.teams!.find((x) => x.name === t.name)!;
                          return <>
                            <button className="oc-act" title="Sửa team" onClick={() => setModal({ kind: 'team', team: real, deptId: dept.id })}><Pencil size={12} /></button>
                            <button className="oc-act" title="Xóa team" onClick={() => delTeam(real)}><Trash2 size={12} /></button>
                          </>;
                        })()}>
                        <div className="oc-kicker"><Users size={12} />Team</div>
                        <div className="oc-title">{t.name}</div>
                        <div className="oc-meta">{t.members.length} người</div>
                        {tOpen && (
                          <div className="oc-members">
                            {t.shown.map((e) => <Member key={e.id} emp={e} active={e.id === selected} hit={!!q} onClick={() => setSelected(e.id)} />)}
                          </div>
                        )}
                      </Node>
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="page">
      <PageHeader crumb="Tổ chức" title="Sơ đồ tổ chức"
        sub={role ? `Vai trò: ${ROLE_LABEL[role]}${me?.employee ? ` · ${me.employee.display_name}` : ''}` : 'Đang tải quyền…'}
        actions={<div className="row">
          <Input placeholder="Tìm nhân viên, mã, team…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 220 }} />
          <button className="btn icon" title="Tải lại" onClick={reload}><RefreshCw /></button>
          {canAdmin && <button className="btn primary" onClick={() => setModal({ kind: 'dept' })}><Plus />Phòng ban</button>}
        </div>} />

      {error && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}
      {(meLoading || !tree) && !error && <div className="muted">Đang tải sơ đồ…</div>}

      {tree && (
        <div className="oc-wrap">
          <div className="oc-toolbar">
            <div className="row" style={{ gap: 6 }}>
              <button className="btn sm" onClick={() => setAll(true)}><ChevronsUpDown size={14} />Mở tất cả</button>
              <button className="btn sm" onClick={() => setAll(false)}><ChevronsDownUp size={14} />Thu gọn</button>
            </div>
            <div className="small muted">{depts.length} phòng · {depts.reduce((n, d) => n + d.teams.length, 0)} team · {total} người{q && ` · ${visibleDepts.reduce((n, d) => n + d.teams.reduce((m, t) => m + t.shown.length, 0), 0)} khớp`}</div>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn sm icon" title="Thu nhỏ" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(1)))}><ZoomOut size={14} /></button>
              <button className="btn sm" style={{ minWidth: 58 }} title="Về 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
              <button className="btn sm icon" title="Phóng to" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(1)))}><ZoomIn size={14} /></button>
            </div>
          </div>
          <div className="oc-canvas" ref={canvas} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={() => (drag.current = null)} onMouseLeave={() => (drag.current = null)}>
            {q && !visibleDepts.length && !admins.some(match) ? <div className="muted" style={{ padding: 40, textAlign: 'center' }}>Không có nhân viên khớp “{search}”.</div> : (
              <div className="oc" style={{ zoom }}>
                <ul>
                  <li>
                    <Node tone="blue" root open={rootOpen} hasKids={depts.length > 0 || admins.length > 0} onToggle={() => toggle('root', true)}>
                      <span className="brand-logo" role="img" aria-label="Kansas" style={{ height: 22, color: 'var(--info)' }} />
                      <div className="oc-title" style={{ fontSize: 15 }}>{COMPANY_NAME}</div>
                      <div className="oc-meta">{depts.length} phòng ban · {total} người</div>
                    </Node>
                    {rootOpen && (admins.length ? (
                      <ul>
                        <li>
                          <Node tone="dark" open hasKids={depts.length > 0}>
                            <div className="oc-kicker"><ShieldCheck size={12} />Quản trị</div>
                            {admins.map((a) => (
                              <button key={a.id} className={`oc-admin ${a.id === selected ? 'active' : ''}`} onClick={() => setSelected(a.id)}>
                                <span className="oc-avatar">{initials(a.display_name)}</span>
                                <span><b>{a.display_name}</b><small>{a.title || ROLE_LABEL[a.role]}</small></span>
                              </button>
                            ))}
                          </Node>
                          {deptBranch}
                        </li>
                      </ul>
                    ) : deptBranch)}
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {selEmp && (
        <EmpDrawer emp={selEmp} dept={(tree ?? []).find((d) => d.id === selEmp.department_id) ?? null}
          canAdmin={canAdmin} canEditAccounts={canEditAccounts(selEmp)} onClose={() => setSelected(null)}
          onEdit={() => setModal({ kind: 'emp', emp: selEmp })} onDelete={() => delEmp(selEmp)}
          onAddAcct={() => setModal({ kind: 'acct', employeeId: selEmp.id })}
          onEditAcct={(a) => setModal({ kind: 'acct', acct: a, employeeId: selEmp.id })} onDelAcct={delAcct} />
      )}

      {modal?.kind === 'dept' && <DeptModal dept={modal.dept} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
      {modal?.kind === 'team' && <TeamModal team={modal.team} deptId={modal.deptId} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
      {modal?.kind === 'emp' && <EmpModal emp={modal.emp} deptId={modal.deptId} depts={tree ?? []} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
      {modal?.kind === 'acct' && <AcctModal acct={modal.acct} employeeId={modal.employeeId} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
    </div>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();

function Node({ tone, soft, root, dept, dim, open, hasKids, onToggle, actions, children }: {
  tone: string; soft?: boolean; root?: boolean; dept?: boolean; dim?: boolean; open: boolean; hasKids: boolean;
  onToggle?: () => void; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <div className={`oc-node tone-${tone} ${soft ? 'soft' : ''} ${root ? 'root' : ''} ${dim ? 'dim' : ''} ${dept ? 'dept' : ''}`}>
      {hasKids && onToggle && (
        <button className="oc-toggle" title={open ? 'Thu gọn' : 'Mở rộng'} onClick={onToggle}>{open ? <Minus size={10} /> : <Plus size={10} />}</button>
      )}
      {actions && <div className="oc-actions">{actions}</div>}
      {children}
    </div>
  );
}

function Member({ emp, active, hit, onClick }: { emp: Employee; active: boolean; hit: boolean; onClick: () => void }) {
  const head = emp.role === 'head_of_department';
  return (
    <button className={`oc-member ${active ? 'active' : ''} ${hit ? 'hit' : ''}`} onClick={onClick} title={`${emp.display_name} · ${emp.employee_code}`}>
      <span className="oc-avatar">{head ? <ShieldCheck size={11} /> : <UserRound size={11} />}</span>
      <span className="oc-member-name">{emp.display_name}</span>
      {head && <span className="oc-tag">TP</span>}
      {emp.status !== 'active' && <span className={`oc-dot ${emp.status}`} title={EMP_STATUS_LABEL[emp.status]} />}
    </button>
  );
}

function EmpDrawer({ emp, dept, canAdmin, canEditAccounts, onClose, onEdit, onDelete, onAddAcct, onEditAcct, onDelAcct }: {
  emp: Employee; dept: DeptNode | null; canAdmin: boolean; canEditAccounts: boolean; onClose: () => void;
  onEdit: () => void; onDelete: () => void; onAddAcct: () => void;
  onEditAcct: (a: EmployeeAccount) => void; onDelAcct: (a: EmployeeAccount) => void;
}) {
  const accts = emp.accounts ?? [];
  const rows: [string, ReactNode][] = [
    ['Mã NV', emp.employee_code],
    ['Phòng ban', dept && dept.id !== 'no-department' ? dept.name : '—'],
    ['Team', emp.team || '—'],
    ['Chức danh', emp.title || '—'],
    ['Email', emp.email || '—'],
    ['Phạm vi đồng ý', emp.consent_scope || '—'],
  ];
  return (
    <Drawer title={emp.display_name} onClose={onClose}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <Badge tone={emp.role === 'admin' ? 'dark' : emp.role === 'head_of_department' ? 'info' : ''}>{ROLE_LABEL[emp.role]}</Badge>
        <Badge tone={emp.status === 'active' ? 'success' : emp.status === 'suspended' ? 'warning' : 'danger'}>{EMP_STATUS_LABEL[emp.status]}</Badge>
        {emp.pilot && <Badge tone="info">Pilot</Badge>}
        {!emp.user_id && <Badge tone="warning">chưa link user</Badge>}
      </div>
      <dl className="oc-dl">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {canAdmin && (
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" onClick={onEdit}><Pencil size={14} />Sửa</button>
          <button className="btn sm ghost" style={{ color: 'var(--danger)' }} onClick={onDelete}><Trash2 size={14} />Xóa</button>
        </div>
      )}
      <hr style={{ margin: 0 }} />
      <div className="row between">
        <div className="strong">Tài khoản MXH ({accts.length})</div>
        {canEditAccounts && <button className="btn sm" onClick={onAddAcct}><Plus size={14} />Tài khoản</button>}
      </div>
      {accts.length === 0 ? <div className="small muted">Chưa có tài khoản nào.</div> : (
        <div className="col" style={{ gap: 8 }}>
          {accts.map((a) => (
            <div key={a.id} className="oc-acct">
              <div className="row between nowrap">
                <div className="row nowrap" style={{ gap: 8 }}><Badge>{a.platform}</Badge><span className="strong">{a.handle}</span></div>
                <div className="row nowrap" style={{ gap: 2 }}>
                  <Badge tone={a.status === 'active' ? 'success' : a.status === 'paused' ? 'warning' : 'danger'}>{ACCT_STATUS_LABEL[a.status] ?? a.status}</Badge>
                  {canEditAccounts && <>
                    <button className="btn sm icon ghost" title="Sửa" onClick={() => onEditAcct(a)}><Pencil size={13} /></button>
                    <button className="btn sm icon ghost" title="Xóa" onClick={() => onDelAcct(a)}><Trash2 size={13} /></button>
                  </>}
                </div>
              </div>
              {a.url && <a className="small" href={a.url} target="_blank" rel="noreferrer" style={{ color: 'var(--info)', wordBreak: 'break-all' }}>{a.url}</a>}
              {a.note && <div className="small muted">{a.note}</div>}
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}

// ------------------------------------------------------------- modals ------

function DeptModal({ dept, onClose, onSaved }: { dept?: Department; onClose: () => void; onSaved: () => void }) {
  const [code, setCode] = useState(dept?.code ?? '');
  const [name, setName] = useState(dept?.name ?? '');
  const [active, setActive] = useState(dept?.active ?? true);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (dept) await orgApi.updateDepartment(dept.id, { code, name, active });
      else await orgApi.createDepartment({ code, name, active });
      toast(dept ? 'Đã cập nhật phòng' : 'Đã tạo phòng'); onSaved();
    } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title={dept ? 'Sửa phòng ban' : 'Thêm phòng ban'} onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <Field label="Mã phòng"><Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="PKD3" /></Field>
        <Field label="Tên phòng"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Phòng kinh doanh 3" /></Field>
        <Field label="Trạng thái"><Select value={active ? '1' : '0'} onChange={(e) => setActive(e.target.value === '1')} options={[{ value: '1', label: 'Hoạt động' }, { value: '0', label: 'Ngừng hoạt động' }]} /></Field>
        <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </form>
    </Modal>
  );
}

function TeamModal({ team, deptId, onClose, onSaved }: { team?: Team; deptId: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(team?.name ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (team) await orgApi.updateTeam(team.id, { name });
      else await orgApi.createTeam({ department_id: deptId, name });
      toast(team ? 'Đã đổi tên team' : 'Đã tạo team'); onSaved();
    } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title={team ? 'Sửa team' : 'Thêm team'} onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <Field label="Tên team"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Team 21" /></Field>
        <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </form>
    </Modal>
  );
}

function EmpModal({ emp, deptId, depts, onClose, onSaved }: { emp?: Employee; deptId?: string; depts: DeptNode[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    employee_code: emp?.employee_code ?? '', display_name: emp?.display_name ?? '', email: emp?.email ?? '',
    title: emp?.title ?? '', team_id: emp?.team_id ?? '', role: (emp?.role ?? 'employee') as OrgRole, status: (emp?.status ?? 'active') as EmployeeStatus,
    pilot: emp?.pilot ?? false, consent_scope: emp?.consent_scope ?? '', department_id: emp?.department_id ?? deptId ?? '', invite: false,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  const deptTeams = depts.find((d) => d.id === f.department_id)?.teams ?? [];
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (emp) await orgApi.updateEmployee(emp.id, { ...f, department_id: f.department_id || null, team_id: f.team_id || null });
      else await orgApi.createEmployee({ ...f, department_id: f.department_id || null, team_id: f.team_id || null });
      toast(emp ? 'Đã cập nhật nhân viên' : f.invite ? 'Đã tạo nhân viên + gửi email mời' : 'Đã tạo nhân viên'); onSaved();
    } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title={emp ? 'Sửa nhân viên' : 'Thêm nhân viên'} onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Mã NV"><Input required value={f.employee_code} onChange={(e) => set('employee_code', e.target.value)} placeholder="NV007" /></Field>
          <Field label="Họ tên"><Input required value={f.display_name} onChange={(e) => set('display_name', e.target.value)} /></Field>
        </div>
        <Field label={`Email${f.invite ? '' : ' (không bắt buộc)'}`}><Input required={f.invite} type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Chức danh"><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Nhân viên" /></Field>
          <Field label="Phòng ban"><Select value={f.department_id} onChange={(e) => { set('department_id', e.target.value); set('team_id', ''); }} options={[{ value: '', label: '— Chưa gán —' }, ...depts.filter((d) => d.id !== 'no-department').map((d) => ({ value: d.id, label: d.name }))]} /></Field>
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Team"><Select value={f.team_id} onChange={(e) => set('team_id', e.target.value)} options={[{ value: '', label: '— Chưa gán —' }, ...deptTeams.map((t) => ({ value: t.id, label: t.name }))]} /></Field>
          <Field label="Phạm vi đồng ý"><Input value={f.consent_scope} onChange={(e) => set('consent_scope', e.target.value)} placeholder="WORK_ACCOUNTS_ONLY" /></Field>
        </div>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Vai trò"><Select value={f.role} onChange={(e) => set('role', e.target.value)} options={Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
          <Field label="Trạng thái"><Select value={f.status} onChange={(e) => set('status', e.target.value)} options={Object.entries(EMP_STATUS_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
        </div>
        <label className="row small" style={{ gap: 8 }}>
          <input type="checkbox" checked={f.pilot} onChange={(e) => set('pilot', e.target.checked)} />
          Pilot
        </label>
        {!emp && (
          <label className="row small" style={{ gap: 8 }}>
            <input type="checkbox" checked={f.invite} onChange={(e) => set('invite', e.target.checked)} />
            Gửi email mời đăng nhập (tạo user Supabase Auth, gắn user_id tự động)
          </label>
        )}
        <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </form>
    </Modal>
  );
}

function AcctModal({ acct, employeeId, onClose, onSaved }: { acct?: EmployeeAccount; employeeId: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    platform: acct?.platform ?? 'Facebook', handle: acct?.handle ?? '', url: acct?.url ?? '',
    status: (acct?.status ?? 'active') as AccountStatus, note: acct?.note ?? '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setF((s) => ({ ...s, [k]: v }));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try {
      if (acct) await orgApi.updateAccount(acct.id, f);
      else await orgApi.createAccount({ employee_id: employeeId, ...f });
      toast(acct ? 'Đã cập nhật tài khoản' : 'Đã thêm tài khoản'); onSaved();
    } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title={acct ? 'Sửa tài khoản MXH' : 'Thêm tài khoản MXH'} onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Nền tảng"><Select value={f.platform} onChange={(e) => set('platform', e.target.value)} options={[...PLATFORMS]} /></Field>
          <Field label="Tên tài khoản"><Input required value={f.handle} onChange={(e) => set('handle', e.target.value)} placeholder="@ten.tk" /></Field>
        </div>
        <Field label="URL"><Input value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" /></Field>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Trạng thái"><Select value={f.status} onChange={(e) => set('status', e.target.value)} options={Object.entries(ACCT_STATUS_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
          <Field label="Ghi chú"><Input value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
        </div>
        <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </form>
    </Modal>
  );
}
