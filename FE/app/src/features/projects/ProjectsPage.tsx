import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, ExternalLink, Plus, RefreshCw, Search, Trash2, UserRound, X } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, Stat, fmtDate, fmtNum, toast } from '../../components/ui';
import { hasSupabase } from '../../services/supabase';
import { orgApi, type DeptNode, type Employee } from '../../services/org';
import {
  projectApi, CAMPAIGN_STATUS_LABEL, MEMBER_ROLE_LABEL, POST_STATUS_LABEL, PROJECT_STATUS_LABEL,
  type DbCampaign, type DbMember, type DbPost, type DbProject, type DbProjectDetail, type MemberRole,
} from '../../services/projects';
import { useOrgMe } from '../auth/session';
import { applyDbProjects, selectProject, syncDbProjects } from '../../lib/projectSync';
import { refreshProjectContent, useProjectContent } from '../../lib/projectContent';

const PLATFORM_COLOR: Record<string, string> = { Facebook: '#1877f2', TikTok: '#010101', YouTube: '#ff0000', Zalo: '#0068ff', Instagram: '#e1306c' };
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

interface Totals { posts: number; published: number; exposure: number; reach: number; engagement: number; replies: number }
function totals(posts: DbPost[]): Totals {
  return posts.reduce<Totals>((t, p) => ({
    posts: t.posts + 1, published: t.published + (p.status === 'published' ? 1 : 0),
    exposure: t.exposure + num(p.metrics?.exposure), reach: t.reach + num(p.metrics?.reach),
    engagement: t.engagement + num(p.metrics?.engagement), replies: t.replies + num(p.metrics?.replies),
  }), { posts: 0, published: 0, exposure: 0, reach: 0, engagement: 0, replies: 0 });
}

function NoSupabase({ title }: { title: string }) {
  return (
    <div className="page">
      <PageHeader title={title} />
      <Card><Empty>Chưa cấu hình Supabase. Điền <code>VITE_SUPABASE_URL</code> và <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> vào <code>.env</code> rồi khởi động lại.</Empty></Card>
    </div>
  );
}

// ------------------------------------------------------------ list ---------

export function ProjectsPage() {
  const { me } = useOrgMe();
  const [projects, setProjects] = useState<DbProject[] | null>(null);
  const [campaigns, setCampaigns] = useState<DbCampaign[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const reload = useCallback(() => {
    if (!hasSupabase) return;
    setError('');
    Promise.all([projectApi.list(), projectApi.campaigns()])
      .then(([p, c]) => { setProjects(p); setCampaigns(c); applyDbProjects(p); })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(reload, [reload]);
  if (!hasSupabase) return <NoSupabase title="Dự án" />;
  const isAdmin = me?.role === 'admin';

  return (
    <div className="page">
      <PageHeader title="Dự án" sub="Mỗi dự án gồm thành viên tham gia và các chiến dịch thuộc dự án."
        actions={<div className="row">
          <button className="btn icon" title="Tải lại" onClick={reload}><RefreshCw /></button>
          {isAdmin && <button className="btn primary" onClick={() => setOpen(true)}><Plus />Thêm dự án</button>}
        </div>} />
      {error && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}
      {!projects && !error && <div className="muted">Đang tải dự án…</div>}
      {projects && projects.length === 0 && <Card><Empty>{isAdmin ? 'Chưa có dự án nào.' : 'Bạn chưa tham gia dự án nào.'}</Empty></Card>}
      {projects && projects.length > 0 && (
        <div className="grid g3">
          {projects.map((p) => (
            <Link key={p.id} to={`/app/projects/${p.id}`} className="card flat col" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row between nowrap">
                <div className="row nowrap" style={{ minWidth: 0 }}><span className="logo-dot">{p.name[0]}</span><h3 className="ellipsis">{p.name}</h3></div>
                <Badge tone={p.status === 'active' ? 'success' : p.status === 'paused' ? 'warning' : ''}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
              </div>
              <div className="small muted">{p.code} · {campaigns.filter((c) => c.project_id === p.id).length} chiến dịch · tạo {fmtDate(p.created_at)}</div>
              {p.description && <p className="small secondary" style={{ margin: 0 }}>{p.description}</p>}
            </Link>
          ))}
        </div>
      )}
      {open && <NewProjectDbModal onClose={() => setOpen(false)} onCreated={(id) => { setOpen(false); reload(); void syncDbProjects().then(() => selectProject(id)); window.history.pushState({}, '', `/app/projects/${id}`); window.dispatchEvent(new PopStateEvent('popstate')); }} />}
    </div>
  );
}

const codeFrom = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20);

export function NewProjectDbModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const c = (codeTouched ? code : codeFrom(name)).trim();
    if (!name.trim() || !c) return toast('Cần tên và mã dự án', true);
    setBusy(true);
    try { const p = await projectApi.create({ name: name.trim(), code: c }); toast('Đã tạo dự án'); onCreated(p.id); }
    catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title="Thêm dự án" onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <Field label="Tên dự án *"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Mã dự án *" hint="Duy nhất, dùng để nhận diện dự án"><Input value={codeTouched ? code : codeFrom(name)} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); }} placeholder="ALPHA" /></Field>
        <button className="btn primary" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo dự án'}</button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------ detail -------

export function ProjectDetailPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { me } = useOrgMe();
  const [project, setProject] = useState<DbProjectDetail | null>(null);
  const content = useProjectContent(id || undefined);
  const { campaigns, posts } = content;
  const [tree, setTree] = useState<DeptNode[] | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [newCampaign, setNewCampaign] = useState(false);

  const reload = useCallback(() => {
    if (!hasSupabase || !id) return;
    setError('');
    void refreshProjectContent(id);
    projectApi.get(id)
      .then((p) => { setProject(p); setName(p.name); selectProject(p.id); })
      .catch((e: Error) => setError(e.message));
  }, [id]);
  useEffect(reload, [reload]);
  useEffect(() => { if (hasSupabase) orgApi.tree().then(setTree).catch(() => setTree([])); }, []);

  const deptName = useMemo(() => new Map((tree ?? []).map((d) => [d.id, d.name])), [tree]);
  const employees = useMemo(() => (tree ?? []).flatMap((d) => d.employees), [tree]);
  const postsByCampaign = useMemo(() => {
    const m = new Map<string, DbPost[]>();
    for (const p of posts) { const k = p.campaign_id ?? ''; m.set(k, [...(m.get(k) ?? []), p]); }
    return m;
  }, [posts]);

  if (!hasSupabase) return <NoSupabase title="Dự án" />;
  if (error) return <div className="page"><PageHeader crumb="Dự án" title="Không mở được dự án" /><div className="note" style={{ color: 'var(--danger)' }}>{error}</div><Link to="/app/projects">← Về danh sách dự án</Link></div>;
  if (!project) return <div className="page"><div className="muted">Đang tải dự án…</div></div>;

  const isAdmin = me?.role === 'admin';
  const myEmp = me?.employee?.id;
  const isLead = project.members.some((m) => m.employee_id === myEmp && m.project_role === 'lead' && m.status === 'active');
  const canManageMembers = isAdmin || isLead;
  const memberEmpIds = new Set(project.members.map((m) => m.employee_id));
  const query = q.trim().toLowerCase();
  const candidates = query
    ? employees.filter((e) => !memberEmpIds.has(e.id) && [e.display_name, e.employee_code, e.team, deptName.get(e.department_id ?? '') ?? ''].some((v) => v.toLowerCase().includes(query))).slice(0, 8)
    : [];
  const all = totals(posts);
  const loose = postsByCampaign.get('') ?? [];

  const guard = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast(ok); reload(); } catch (e) { toast((e as Error).message, true); }
  };
  const rename = () => {
    const n = name.trim();
    if (!n) { setName(project.name); return toast('Tên dự án không được trống', true); }
    if (n !== project.name) guard(async () => { await projectApi.update(project.id, { name: n }); await syncDbProjects(); }, 'Đã đổi tên dự án');
  };
  const addMember = (e: Employee) => { setQ(''); guard(() => projectApi.addMember({ project_id: project.id, employee_id: e.id }), `Đã thêm ${e.display_name}`); };
  const removeMember = (m: DbMember) => {
    if (!confirm(`Bỏ ${m.employees?.display_name ?? 'thành viên'} khỏi dự án?`)) return;
    guard(() => projectApi.removeMember(m.id), 'Đã bỏ thành viên');
  };
  const del = async () => {
    if (!confirm(`Xoá dự án "${project.name}" cùng toàn bộ chiến dịch, bài đăng, thành viên? Không thể hoàn tác.`)) return;
    try { await projectApi.remove(project.id); await syncDbProjects(); toast('Đã xoá dự án'); nav('/app/projects'); } catch (e) { toast((e as Error).message, true); }
  };

  const byPlatform = [...new Set(posts.map((p) => p.platform))].sort().map((pf) => ({ pf, t: totals(posts.filter((p) => p.platform === pf)) }));
  const maxReach = Math.max(1, ...byPlatform.map((x) => x.t.reach));
  const rows = [
    ...campaigns.map((c) => ({ key: c.id, title: c.title, status: c.status as string, created: c.created_at, ps: postsByCampaign.get(c.id) ?? [] })),
    ...(loose.length ? [{ key: '', title: 'Bài không thuộc chiến dịch', status: '', created: '', ps: loose }] : []),
  ];
  const statusTone = (s: string) => (s === 'running' ? 'success' : s === 'paused' ? 'warning' : s === 'done' ? 'info' : '');

  return (
    <div className="page pj-detail">
      <div className="pj-head">
        <div style={{ minWidth: 0 }}>
          <Link to="/app/projects" className="small muted" style={{ textDecoration: 'none' }}>← Dự án</Link>
          {isAdmin
            ? <input className="pj-title" aria-label="Tên dự án" title="Bấm để đổi tên" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setName(project.name); (e.target as HTMLInputElement).blur(); } }} />
            : <h1 className="pj-title">{project.name}</h1>}
          <div className="row small muted" style={{ gap: 8 }}>
            <span className="mono">{project.code}</span>
            <Badge tone={project.status === 'active' ? 'success' : project.status === 'paused' ? 'warning' : ''}>{PROJECT_STATUS_LABEL[project.status]}</Badge>
            <span>· {project.members.length} thành viên · tạo {fmtDate(project.created_at)}</span>
          </div>
        </div>
        <div className="row nowrap">
          <button className="btn icon" title="Tải lại" onClick={reload}><RefreshCw /></button>
          {isAdmin && <button className="btn danger" onClick={del}><Trash2 />Xoá dự án</button>}
        </div>
      </div>

      <div className="pj-stats">
        <Stat k="Chiến dịch" v={campaigns.length} />
        <Stat k="Bài đã đăng" v={`${all.published} / ${all.posts}`} />
        <Stat k="Hiển thị" v={fmtNum(all.exposure)} />
        <Stat k="Tiếp cận" v={fmtNum(all.reach)} />
        <Stat k="Tương tác" v={fmtNum(all.engagement)} />
        <Stat k="Phản hồi" v={fmtNum(all.replies)} />
      </div>

      <div className="pj-grid">
        <Card title={`Chiến dịch (${campaigns.length})`} actions={<div className="row">
          <Link className="btn sm ghost" to="/app/content/library">Quản lý bài đăng →</Link>
          <button className="btn sm" onClick={() => setNewCampaign(true)}><Plus size={14} />Chiến dịch</button>
        </div>}>
          {rows.length === 0 ? <Empty>Chưa có chiến dịch nào trong dự án này.</Empty> : (
            <div className="table-wrap">
              <table className="table pj-table">
                <thead><tr>
                  <th>Chiến dịch</th><th>Trạng thái</th>
                  <th className="num">Bài</th><th className="num">Hiển thị</th><th className="num">Tiếp cận</th>
                  <th className="num">Tương tác</th><th className="num">Phản hồi</th>
                </tr></thead>
                <tbody>
                  {rows.map((row) => {
                    const t = totals(row.ps);
                    const open = !!expanded[row.key];
                    const platforms = [...new Set(row.ps.map((p) => p.platform))];
                    return (
                      <Fragment key={row.key || 'loose'}>
                        <tr className={row.ps.length ? 'clickable' : ''} onClick={() => row.ps.length && setExpanded({ ...expanded, [row.key]: !open })}>
                          <td>
                            <div className="row nowrap" style={{ gap: 8 }}>
                              <span className="pj-chev">{row.ps.length > 0 && (open ? <ChevronDown size={15} /> : <ChevronRight size={15} />)}</span>
                              <div style={{ minWidth: 0 }}>
                                <div className="strong">{row.title}</div>
                                <div className="row nowrap" style={{ gap: 4, marginTop: 4 }}>
                                  {platforms.map((p) => <span key={p} className="pf-dot sm" style={{ background: PLATFORM_COLOR[p] ?? '#888' }} title={p}>{p[0]}</span>)}
                                  {row.created && <span className="small muted" style={{ marginLeft: platforms.length ? 4 : 0 }}>{fmtDate(row.created)}</span>}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>{row.status ? <Badge tone={statusTone(row.status)}>{CAMPAIGN_STATUS_LABEL[row.status as keyof typeof CAMPAIGN_STATUS_LABEL]}</Badge> : <span className="muted">—</span>}</td>
                          <td className="num"><span className="strong">{t.published}</span><span className="muted">/{t.posts}</span></td>
                          <td className="num">{fmtNum(t.exposure)}</td>
                          <td className="num">{fmtNum(t.reach)}</td>
                          <td className="num">{fmtNum(t.engagement)}</td>
                          <td className="num">{fmtNum(t.replies)}</td>
                        </tr>
                        {open && row.ps.map((p) => (
                          <tr key={p.id} className="sub-row">
                            <td>
                              <div className="row nowrap" style={{ gap: 8, paddingLeft: 23, minWidth: 0 }}>
                                <span className="pf-dot sm" style={{ background: PLATFORM_COLOR[p.platform] ?? '#888' }}>{p.platform[0]}</span>
                                <span className="small strong" style={{ width: 62, flex: 'none' }}>{p.platform}</span>
                                {p.url
                                  ? <a className="small ellipsis pj-link" href={p.url} target="_blank" rel="noreferrer" title={p.url} onClick={(e) => e.stopPropagation()}>{p.url.replace(/^https?:\/\//, '')}<ExternalLink size={11} /></a>
                                  : <span className="small muted">chưa có link</span>}
                              </div>
                            </td>
                            <td><Badge tone={p.status === 'published' ? 'success' : p.status === 'failed' ? 'danger' : ''}>{POST_STATUS_LABEL[p.status]}</Badge></td>
                            <td className="num small muted">—</td>
                            <td className="num small">{fmtNum(num(p.metrics?.exposure))}</td>
                            <td className="num small">{fmtNum(num(p.metrics?.reach))}</td>
                            <td className="num small">{fmtNum(num(p.metrics?.engagement))}</td>
                            <td className="num small">{fmtNum(num(p.metrics?.replies))}</td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="pj-side">
          <Card title={`Thành viên (${project.members.length})`}>
            <div className="col" style={{ gap: 10 }}>
              {canManageMembers && (
                <div className="rel">
                  <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-subtle)' }} />
                  <Input placeholder={tree ? 'Thêm nhân viên…' : 'Đang tải nhân viên…'} disabled={!tree}
                    value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} />
                  {candidates.length > 0 && (
                    <div className="popover" style={{ left: 0, right: 0, minWidth: 0 }}>
                      {candidates.map((e) => (
                        <button key={e.id} className="menu-item" onClick={() => addMember(e)}>
                          <UserRound size={15} /><span className="grow">{e.display_name}<div className="small muted">{[e.employee_code, deptName.get(e.department_id ?? ''), e.team].filter(Boolean).join(' · ')}</div></span><Plus size={14} />
                        </button>
                      ))}
                    </div>
                  )}
                  {query && tree && candidates.length === 0 && <div className="small muted" style={{ marginTop: 6 }}>Không có nhân viên khớp “{q}”.</div>}
                </div>
              )}
              {project.members.length === 0 ? <div className="small muted">Chưa có thành viên nào.</div> : (
                <div className="col pj-members">
                  {project.members.map((m) => {
                    const emp = employees.find((e) => e.id === m.employee_id);
                    const nm = m.employees?.display_name ?? '—';
                    return (
                      <div key={m.id} className="pj-member">
                        <span className="pj-avatar">{nm.split(' ').slice(-1)[0]?.[0] ?? '?'}</span>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="strong ellipsis" title={nm}>{nm}</div>
                          <div className="small muted ellipsis">{[m.employees?.employee_code, deptName.get(emp?.department_id ?? m.employees?.department_id ?? ''), m.employees?.teams?.name].filter(Boolean).join(' · ') || '—'}</div>
                        </div>
                        {m.status !== 'active' && <Badge tone="warning">{m.status === 'paused' ? 'Tạm dừng' : 'Đã rời'}</Badge>}
                        {canManageMembers
                          ? <select className="select sm" style={{ width: 'auto' }} value={m.project_role} title="Vai trò trong dự án"
                              onChange={(e) => guard(() => projectApi.updateMember(m.id, { project_role: e.target.value as MemberRole }), 'Đã đổi vai trò')}>
                              {Object.entries(MEMBER_ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                          : <Badge tone={m.project_role === 'lead' ? 'info' : ''}>{MEMBER_ROLE_LABEL[m.project_role]}</Badge>}
                        {canManageMembers && <button className="btn sm icon ghost" title="Bỏ khỏi dự án" onClick={() => removeMember(m)}><X size={14} /></button>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>

          {byPlatform.length > 0 && (
            <Card title="Theo kênh">
              <div className="col" style={{ gap: 10 }}>
                {byPlatform.map(({ pf, t }) => (
                  <div key={pf}>
                    <div className="row between nowrap small">
                      <span className="row nowrap" style={{ gap: 6 }}><span className="pf-dot sm" style={{ background: PLATFORM_COLOR[pf] ?? '#888' }}>{pf[0]}</span><span className="strong">{pf}</span><span className="muted">{t.posts} bài</span></span>
                      <span className="muted">tiếp cận <b style={{ color: 'var(--text-strong)' }}>{fmtNum(t.reach)}</b> · tương tác <b style={{ color: 'var(--text-strong)' }}>{fmtNum(t.engagement)}</b></span>
                    </div>
                    <div className="pj-bar"><span style={{ width: `${(t.reach / maxReach) * 100}%`, background: PLATFORM_COLOR[pf] ?? '#888' }} /></div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {newCampaign && <NewCampaignDbModal projectId={project.id} onClose={() => setNewCampaign(false)} onCreated={() => { setNewCampaign(false); reload(); }} />}
    </div>
  );
}

export function NewCampaignDbModal({ projectId, onClose, onCreated }: { projectId: string; onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<'draft' | 'running'>('draft');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast('Cần tên chiến dịch', true);
    setBusy(true);
    try { await projectApi.createCampaign({ project_id: projectId, title: title.trim(), status }); toast('Đã tạo chiến dịch'); onCreated(); }
    catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title="Thêm chiến dịch" onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        <Field label="Tên chiến dịch *"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Trạng thái"><Select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'running')} options={[{ value: 'draft', label: 'Nháp' }, { value: 'running', label: 'Đang chạy' }]} /></Field>
        <button className="btn primary" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo chiến dịch'}</button>
      </form>
    </Modal>
  );
}
