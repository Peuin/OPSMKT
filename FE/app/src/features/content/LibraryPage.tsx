import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Download, ExternalLink, FileText, FolderKanban, LayoutGrid, Pencil, Plus, Recycle, RefreshCw, Rows3, Trash2, Undo2 } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Seg, Select, Stat, StatusBadge, TextArea, downloadFile, fmtDate, fmtDT, fmtNum, toCSV, toast } from '../../components/ui';
import { mutate, pieceText, pieceTitle, useDB, useProject } from '../../lib/store';
import { PIECE_LABEL, pieceToChannel } from '../../data/catalog';
import type { Piece } from '../../lib/types';
import { useOrgMe } from '../auth/session';
import { hasSupabase, supabase } from '../../services/supabase';
import { CAMPAIGN_STATUS_LABEL, POST_STATUS_LABEL, projectApi, type CampaignStatus, type DbCampaign, type DbPost, type PostStatus } from '../../services/projects';
import { PLATFORMS } from '../../services/org';
import { mutateProject, useProjectContent } from '../../lib/projectContent';
import { NewCampaignDbModal } from '../projects/ProjectsPage';

interface Row { id: string; link: string; title: string; sub: string; type: string; project: string; language: string; status: string; created: string; words: number; pieceIds: string[]; raw: Piece | null }
type SortKey = 'title' | 'type' | 'project' | 'language' | 'status' | 'created' | 'words';

/** Nội dung AI soạn trong app (lưu trên máy, chưa lên Supabase). */
function LocalPiecesSection({ standalone }: { standalone?: boolean }) {
  const { pieces, campaigns, projects } = useDB((d) => ({ pieces: d.pieces, campaigns: d.campaigns, projects: d.projects }));
  const nav = useNavigate();
  const [view, setView] = useState<'table' | 'grid'>(() => (localStorage.getItem('opsmkt.lib.view') as 'table' | 'grid') ?? 'table');
  const [group, setGroup] = useState<'campaign' | 'pieces'>('campaign');
  const [q, setQ] = useState('');
  const [ch, setCh] = useState('');
  const [st, setSt] = useState('');
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'created', dir: -1 });
  const [sel, setSel] = useState<string[]>([]);
  const setV = (v: 'table' | 'grid') => { setView(v); localStorage.setItem('opsmkt.lib.view', v); };
  const pName = (id: string) => projects.find((p) => p.id === id)?.name ?? '';
  const cName = (id: string) => campaigns.find((c) => c.id === id)?.title ?? '';
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

  const filtered = useMemo(() => pieces.filter((p) => (!ch || p.type === ch) && (!st || p.status === st) && (!q || (pieceText(p) + cName(p.campaignId)).toLowerCase().includes(q.toLowerCase()))), [pieces, ch, st, q, campaigns]);
  const rows = useMemo((): Row[] => {
    if (group === 'pieces') {
      return filtered.map((p) => ({ id: p.id, link: `/app/content/campaign/${p.campaignId}`, title: pieceTitle(p), sub: cName(p.campaignId), type: PIECE_LABEL[p.type] ?? p.type, project: pName(p.projectId), language: p.language, status: p.status, created: p.createdAt, words: words(pieceText(p)), pieceIds: [p.id], raw: p }));
    }
    return campaigns.map((c) => {
      const ps = filtered.filter((p) => p.campaignId === c.id);
      if (!ps.length) return null;
      const statuses = [...new Set(ps.map((p) => p.status))];
      return { id: c.id, link: `/app/content/campaign/${c.id}`, title: c.title, sub: `${ps.length} piece`, type: ps.map((p) => PIECE_LABEL[p.type]?.split(' ')[0] ?? p.type).join(', '), project: pName(c.projectId), language: [...new Set(ps.map((p) => p.language))].join(', '), status: statuses.length === 1 ? statuses[0] : 'mixed', created: c.createdAt, words: ps.reduce((a, p) => a + words(pieceText(p)), 0), pieceIds: ps.map((p) => p.id), raw: null };
    }).filter((x): x is NonNullable<typeof x> => x !== null) as Row[];
  }, [group, filtered, campaigns, projects]);
  const sorted = [...rows].sort((a, b) => { const k = sort.k; const va = a[k], vb = b[k]; return (typeof va === 'number' ? (va as number) - (vb as number) : String(va).localeCompare(String(vb))) * sort.dir; });
  const selPieces = sorted.filter((r) => sel.includes(r.id)).flatMap((r) => r.pieceIds);
  const draftsInSel = pieces.filter((p) => selPieces.includes(p.id) && p.status === 'draft').length;

  const th = (k: SortKey, label: string) => <th className="sortable" onClick={() => setSort({ k, dir: sort.k === k ? (sort.dir === 1 ? -1 : 1) : 1 })}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>;
  const bulk = (fn: 'approve' | 'draft' | 'delete') => {
    if (fn === 'delete' && !confirm(`Xoá ${selPieces.length} piece? Không thể hoàn tác.`)) return;
    mutate((d) => {
      if (fn === 'delete') { d.pieces = d.pieces.filter((p) => !selPieces.includes(p.id)); d.campaigns = d.campaigns.filter((c) => d.pieces.some((p) => p.campaignId === c.id)); }
      else d.pieces.forEach((p) => { if (!selPieces.includes(p.id)) return; if (fn === 'approve' && p.status === 'draft') p.status = 'approved'; if (fn === 'draft' && p.status === 'approved') p.status = 'draft'; });
    });
    setSel([]); toast('Đã cập nhật');
  };
  const exportCsv = () => {
    const data = [['Title', 'Detail', 'Channel', 'Project', 'Language', 'Status', 'Created', 'Words'], ...sorted.map((r) => [r.title, r.sub, r.type, r.project, r.language, r.status, r.created, r.words])];
    downloadFile(`content-library-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(data), 'text/csv');
  };

  if (!standalone && pieces.length === 0) return null;
  return (
    <div className={standalone ? 'page' : 'lib-local'}>
      {standalone
        ? <PageHeader crumb="Sản xuất nội dung" title="Thư viện nội dung" sub="Mọi piece đã sinh, trên mọi dự án. Duyệt (Approve) trước khi lên lịch hoặc đăng."
            actions={<><button className="btn" onClick={exportCsv}><Download />Xuất CSV</button><Link className="btn primary" to="/app/content/new">Chiến dịch mới</Link></>} />
        : <div className="row between" style={{ margin: '28px 0 10px' }}>
            <div><h3 style={{ margin: 0 }}>Bản nháp AI trên máy ({pieces.length})</h3><div className="small muted">Nội dung soạn bằng AI trong app, lưu trên trình duyệt này — chưa thuộc chiến dịch trên Supabase.</div></div>
            <button className="btn sm" onClick={exportCsv}><Download size={14} />Xuất CSV</button>
          </div>}
      <Card>
        <div className="row between">
          <div className="row">
            <input className="input" placeholder="Tìm kiếm…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
            <Select value={ch} onChange={(e) => setCh(e.target.value)} options={[{ value: '', label: 'Mọi kênh' }, ...Object.entries(PIECE_LABEL).map(([v, l]) => ({ value: v, label: l }))]} style={{ width: 180 }} />
            <Select value={st} onChange={(e) => setSt(e.target.value)} options={[{ value: '', label: 'Mọi trạng thái' }, 'draft', 'approved', 'scheduled', 'published', 'failed']} style={{ width: 160 }} />
          </div>
          <div className="row">
            <Seg options={[{ id: 'campaign', label: 'Nhóm theo chiến dịch' }, { id: 'pieces', label: 'Tất cả nội dung' }]} value={group} onChange={(v) => { setGroup(v); setSel([]); }} />
            <Seg options={[{ id: 'table', label: <><Rows3 />Bảng</> }, { id: 'grid', label: <><LayoutGrid />Lưới</> }]} value={view} onChange={setV} />
          </div>
        </div>
        {sel.length > 0 && (
          <div className="row" style={{ marginTop: 12, padding: 10, background: 'var(--surface-2)', borderRadius: 12 }}>
            <span className="strong">{sel.length} đã chọn</span>
            <button className="btn sm" disabled={!draftsInSel} onClick={() => bulk('approve')}><Check />Approve ({draftsInSel})</button>
            <button className="btn sm" onClick={() => bulk('draft')}><Undo2 />Chuyển về Nháp</button>
            <button className="btn sm danger" onClick={() => bulk('delete')}><Trash2 />Xoá</button>
            <button className="btn sm ghost" onClick={() => setSel([])}>Bỏ chọn</button>
          </div>
        )}
      </Card>
      {sorted.length === 0 ? <Card><Empty icon={<FileText />}>Chưa có nội dung khớp bộ lọc.</Empty></Card> : view === 'table' ? (
        <Card>
          <div className="table-wrap"><table className="table">
            <thead><tr><th><input type="checkbox" checked={sel.length === sorted.length} onChange={(e) => setSel(e.target.checked ? sorted.map((r) => r.id) : [])} title="Chọn tất cả" /></th>{th('title', group === 'campaign' ? 'Campaign' : 'Piece')}{th('type', 'Kênh')}{th('project', 'Project')}{th('language', 'Ngôn ngữ')}{th('status', 'Status')}{th('words', 'Từ')}{th('created', 'Tạo lúc')}</tr></thead>
            <tbody>{sorted.map((r) => (
              <tr key={r.id} className={`clickable ${sel.includes(r.id) ? 'selected' : ''}`} onClick={() => nav(r.link)}>
                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} /></td>
                <td style={{ maxWidth: 360 }}><div className="strong ellipsis">{r.title}</div><div className="small muted ellipsis">{r.sub}</div></td>
                <td className="small" style={{ maxWidth: 220 }}><span className="ellipsis" style={{ display: 'block' }}>{r.type}</span></td>
                <td className="small">{r.project}</td><td className="small">{r.language}</td>
                <td><div className="row nowrap">{r.status === 'mixed' ? <Badge>Hỗn hợp</Badge> : <StatusBadge s={r.status} />}
                  {group === 'pieces' && r.raw && <button className="btn sm icon ghost" title="Tái sử dụng" onClick={(e) => { e.stopPropagation(); mutate((d) => { d.activeProjectId = r.raw!.projectId; }); nav('/app/content/new', { state: { repurposeText: pieceText(r.raw!), from: pieceToChannel(r.raw!.type) } }); }}><Recycle /></button>}
                </div></td>
                <td className="num small">{r.words}</td><td className="small muted">{fmtDate(r.created)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      ) : (
        <div className="grid g3">
          {sorted.map((r) => (
            <div key={r.id} className="card col" style={{ cursor: 'pointer' }} onClick={() => nav(r.link)}>
              <div className="row between"><Badge>{r.type.split(',')[0]}</Badge>{r.status === 'mixed' ? <Badge>Hỗn hợp</Badge> : <StatusBadge s={r.status} />}</div>
              <h3 className="ellipsis">{r.title}</h3>
              <div className="small muted">{r.sub} · {r.project} · {fmtDate(r.created)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// ------------------------------------------- chiến dịch & bài đăng (Supabase) --

const PF_COLOR: Record<string, string> = { Facebook: '#1877f2', TikTok: '#010101', YouTube: '#ff0000', Zalo: '#0068ff', Instagram: '#e1306c' };
const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const POST_TONE: Record<string, string> = { published: 'success', scheduled: 'info', failed: 'danger', draft: '' };
const CAMP_TONE: Record<string, string> = { running: 'success', paused: 'warning', done: 'info', draft: '' };
const METRICS = [['exposure', 'Hiển thị'], ['reach', 'Tiếp cận'], ['engagement', 'Tương tác'], ['replies', 'Phản hồi']] as const;
const sum = (ps: DbPost[], k: string) => ps.reduce((a, p) => a + n0(p.metrics?.[k]), 0);
const PfDot = ({ pf }: { pf: string }) => <span className="pf-dot sm" style={{ background: PF_COLOR[pf] ?? '#888' }} title={pf}>{pf[0]}</span>;

export function LibraryPage() {
  if (!hasSupabase) return <LocalPiecesSection standalone />;
  return <DbLibrary />;
}

function DbLibrary() {
  const { me } = useOrgMe();
  const [approving, setApproving] = useState<string | null>(null);
  const project = useProject();
  const pid = project?.id;
  const { campaigns, posts, loaded, loading, error, reload } = useProjectContent(pid);
  const [view, setView] = useState<'campaign' | 'posts'>('campaign');
  const [q, setQ] = useState('');
  const [pf, setPf] = useState('');
  const [st, setSt] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<string[]>([]);
  const [editPost, setEditPost] = useState<{ post: DbPost | null; campaignId: string | null } | null>(null);
  const [editCamp, setEditCamp] = useState<DbCampaign | null>(null);
  const [newCamp, setNewCamp] = useState(false);

  const cName = (id: string | null) => campaigns.find((c) => c.id === id)?.title ?? 'Không thuộc chiến dịch';
  const filtered = useMemo(() => posts.filter((p) => (!pf || p.platform === pf) && (!st || p.status === st)
    && (!q.trim() || `${p.url} ${p.content} ${cName(p.campaign_id)}`.toLowerCase().includes(q.trim().toLowerCase()))), [posts, pf, st, q, campaigns]);
  const filtering = !!(pf || st || q.trim());
  const groups = [
    ...campaigns.map((c) => ({ c, ps: filtered.filter((p) => p.campaign_id === c.id) })),
    { c: null as DbCampaign | null, ps: filtered.filter((p) => !p.campaign_id || !campaigns.some((c) => c.id === p.campaign_id)) },
  ].filter((g) => g.c ? !filtering || g.ps.length > 0 || g.c.title.toLowerCase().includes(q.trim().toLowerCase()) : g.ps.length > 0);
  const published = posts.filter((p) => p.status === 'published').length;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    if (!pid) return;
    try { await mutateProject(pid, fn); toast(ok); } catch (e) { toast((e as Error).message, true); }
  };
  const bulk = (status: PostStatus | 'delete') => {
    if (status === 'delete' && !confirm(`Xoá ${sel.length} bài đăng? Không thể hoàn tác.`)) return;
    const ids = [...sel]; setSel([]);
    void run(() => Promise.all(ids.map((id) => status === 'delete' ? projectApi.removePost(id) : projectApi.updatePost(id, { status }))),
      status === 'delete' ? `Đã xoá ${ids.length} bài` : `Đã chuyển ${ids.length} bài sang “${POST_STATUS_LABEL[status]}”`);
  };
  const exportCsv = () => downloadFile(`thu-vien-${project?.name ?? 'du-an'}-${new Date().toISOString().slice(0, 10)}.csv`, toCSV([
    ['Chiến dịch', 'Kênh', 'Link', 'Trạng thái', 'Giờ đăng', ...METRICS.map(([, l]) => l)],
    ...filtered.map((p) => [cName(p.campaign_id), p.platform, p.url, POST_STATUS_LABEL[p.status], p.scheduled_at ?? '', ...METRICS.map(([k]) => n0(p.metrics?.[k]))]),
  ]), 'text/csv');

  const [attachment, setAttachment] = useState<{ name: string; url: string } | null>(null);
  async function openAttachment(path: string) {
    const { data, error } = await supabase!.storage.from('asset').createSignedUrl(path, 300);
    if (error || !data) return toast('Không mở được tệp đính kèm.', true);
    setAttachment({ name: path.split('/').pop() ?? path, url: data.signedUrl });
  }

  const toggleSel = (id: string, on: boolean) => setSel(on ? [...sel, id] : sel.filter((x) => x !== id));
  const postRow = (p: DbPost, showCampaign: boolean) => (
    <tr key={p.id} className={sel.includes(p.id) ? 'selected' : ''}>
      <td><input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => toggleSel(p.id, e.target.checked)} /></td>
      <td><div className="row nowrap" style={{ gap: 8 }}><PfDot pf={p.platform} /><span className="small strong">{p.platform}</span></div></td>
      <td style={{ maxWidth: 320 }}>
        {p.url ? <a className="small pj-link ellipsis" href={p.url} target="_blank" rel="noreferrer" title={p.url}>{p.url.replace(/^https?:\/\//, '')}<ExternalLink size={11} /></a> : <span className="small muted">chưa có link</span>}
        {p.content && <div className="small muted ellipsis" title={p.content}>{p.content}</div>}
        {Array.isArray(p.metrics?.asset_paths) && <div className="row">
          {p.metrics.asset_paths.filter((path): path is string => typeof path === 'string' && path.startsWith(`${p.project_id}/`)).map((path) =>
            <button key={path} className="btn sm ghost" onClick={() => void openAttachment(path)}>{path.split('/').pop()}</button>)}
        </div>}
      </td>
      {showCampaign && <td className="small strong">{cName(p.campaign_id)}</td>}
      <td><Badge tone={POST_TONE[p.status]}>{POST_STATUS_LABEL[p.status]}</Badge>{p.scheduled_at && <div className="small muted">{fmtDT(p.scheduled_at)}</div>}</td>
      {METRICS.map(([k]) => <td key={k} className="num small">{fmtNum(n0(p.metrics?.[k]))}</td>)}
      <td className="num"><div className="row nowrap" style={{ gap: 2, justifyContent: 'flex-end' }}>
        <button className="btn sm icon ghost" title="Sửa bài" onClick={() => setEditPost({ post: p, campaignId: p.campaign_id })}><Pencil size={14} /></button>
        <button className="btn sm icon ghost" title="Xoá bài" onClick={() => { if (confirm('Xoá bài đăng này?')) void run(() => projectApi.removePost(p.id), 'Đã xoá bài'); }}><Trash2 size={14} /></button>
      </div></td>
    </tr>
  );
  const head = (showCampaign: boolean, ids: string[]) => (
    <thead><tr>
      <th style={{ width: 30 }}><input type="checkbox" title="Chọn tất cả" checked={ids.length > 0 && ids.every((id) => sel.includes(id))}
        onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...ids])] : sel.filter((x) => !ids.includes(x)))} /></th>
      <th style={{ width: 110 }}>Kênh</th><th>Link bài đăng</th>{showCampaign && <th>Chiến dịch</th>}<th style={{ width: 120 }}>Trạng thái</th>
      {METRICS.map(([k, l]) => <th key={k} className="num" style={{ width: 84 }}>{l}</th>)}<th style={{ width: 70 }} />
    </tr></thead>
  );

  if (!project) return <div className="page"><PageHeader title="Thư viện nội dung" /><Card><Empty>Chọn một dự án ở thanh trên cùng.</Empty></Card></div>;

  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Thư viện nội dung"
        sub={<>Toàn bộ chiến dịch và bài đăng của dự án <b>{project.name}</b> — cùng dữ liệu với <Link to={`/app/projects/${project.id}`}>trang dự án</Link>.</>}
        actions={<div className="row">
          <button className="btn icon" title="Tải lại" disabled={loading} onClick={() => void reload()}><RefreshCw /></button>
          <button className="btn" disabled={!filtered.length} onClick={exportCsv}><Download />Xuất CSV</button>
          <Link className="btn" to={`/app/projects/${project.id}`}><FolderKanban />Dự án</Link>
          <button className="btn primary" onClick={() => setNewCamp(true)}><Plus />Chiến dịch</button>
        </div>} />
      {error && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</div>}

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Stat k="Chiến dịch" v={campaigns.length} />
        <Stat k="Bài đã đăng" v={`${published} / ${posts.length}`} />
        <Stat k="Tiếp cận" v={fmtNum(sum(posts, 'reach'))} />
        <Stat k="Tương tác" v={fmtNum(sum(posts, 'engagement'))} />
      </div>

      <Card>
        <div className="row between">
          <div className="row">
            <input className="input" placeholder="Tìm link, nội dung, chiến dịch…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 240 }} />
            <Select value={pf} onChange={(e) => setPf(e.target.value)} options={[{ value: '', label: 'Mọi kênh' }, ...PLATFORMS]} style={{ width: 140 }} />
            <Select value={st} onChange={(e) => setSt(e.target.value)} options={[{ value: '', label: 'Mọi trạng thái' }, ...Object.entries(POST_STATUS_LABEL).map(([value, label]) => ({ value, label }))]} style={{ width: 150 }} />
          </div>
          <div className="row">
            {view === 'campaign' && <button className="btn sm ghost" onClick={() => setCollapsed(Object.keys(collapsed).some((k) => collapsed[k]) ? {} : Object.fromEntries(groups.map((g) => [g.c?.id ?? '', true])))}>
              {Object.values(collapsed).some(Boolean) ? 'Mở tất cả' : 'Thu gọn tất cả'}</button>}
            <Seg options={[{ id: 'campaign', label: <><LayoutGrid />Theo chiến dịch</> }, { id: 'posts', label: <><Rows3 />Tất cả bài</> }]} value={view} onChange={(v) => { setView(v); setSel([]); }} />
          </div>
        </div>
        {sel.length > 0 && (
          <div className="row" style={{ marginTop: 12, padding: 10, background: 'var(--surface-2)', borderRadius: 12 }}>
            <span className="strong">{sel.length} bài đã chọn</span>
            <button className="btn sm" onClick={() => bulk('published')}><Check />Đã đăng</button>
            <button className="btn sm" onClick={() => bulk('scheduled')}>Đã lên lịch</button>
            <button className="btn sm" onClick={() => bulk('draft')}><Undo2 />Về nháp</button>
            <button className="btn sm danger" onClick={() => bulk('delete')}><Trash2 />Xoá</button>
            <button className="btn sm ghost" onClick={() => setSel([])}>Bỏ chọn</button>
          </div>
        )}
      </Card>

      {!loaded && loading && <div className="muted" style={{ marginTop: 16 }}>Đang tải chiến dịch…</div>}
      {loaded && campaigns.length === 0 && posts.length === 0 && (
        <Card><Empty icon={<FileText />} action={<button className="btn primary" onClick={() => setNewCamp(true)}><Plus />Tạo chiến dịch</button>}>Dự án chưa có chiến dịch nào.</Empty></Card>
      )}
      {loaded && (campaigns.length > 0 || posts.length > 0) && groups.length === 0 && <Card><Empty>Không có bài đăng khớp bộ lọc.</Empty></Card>}

      {loaded && view === 'campaign' && groups.map(({ c, ps }) => {
        const key = c?.id ?? '';
        const open = !collapsed[key];
        const all = c ? posts.filter((p) => p.campaign_id === c.id) : ps;
        const pfs = [...new Set(all.map((p) => p.platform))];
        return (
          <div key={key || 'loose'} className="card lib-camp">
            <div className="lib-camp-head" onClick={() => setCollapsed({ ...collapsed, [key]: open })}>
              <span className="pj-chev">{open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="row nowrap" style={{ gap: 8 }}>
                  <h3 className="ellipsis" style={{ margin: 0 }}>{c ? c.title : 'Bài không thuộc chiến dịch'}</h3>
                  {c && <Badge tone={CAMP_TONE[c.status]}>{CAMPAIGN_STATUS_LABEL[c.status]}</Badge>}
                </div>
                <div className="row small muted" style={{ gap: 6, marginTop: 4 }}>
                  {pfs.map((x) => <PfDot key={x} pf={x} />)}
                  <span>{all.filter((p) => p.status === 'published').length}/{all.length} bài đã đăng</span>
                  {c && <span>· tạo {fmtDate(c.created_at)}</span>}
                  {c?.brief && <span className="ellipsis" style={{ maxWidth: 360 }}>· {c.brief}</span>}
                </div>
              </div>
              <div className="lib-camp-metrics">
                {METRICS.map(([k, l]) => <div key={k}><b>{fmtNum(sum(all, k))}</b><span>{l}</span></div>)}
              </div>
              <div className="row nowrap" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
                <button className="btn sm" onClick={() => setEditPost({ post: null, campaignId: c?.id ?? null })}><Plus size={14} />Bài</button>
                {c?.status === 'draft' && me?.role === 'admin' && <button className="btn sm primary" disabled={approving !== null} onClick={async () => {
                  setApproving(c.id);
                  try { await run(() => projectApi.approveCampaign(c.id), 'Đã duyệt chiến dịch và giao bài cho môi giới đang tham gia dự án'); }
                  finally { setApproving(null); }
                }}><Check size={14} />{approving === c.id ? 'Đang duyệt…' : 'Duyệt chiến dịch'}</button>}
                {c && <button className="btn sm icon ghost" title="Sửa chiến dịch" onClick={() => setEditCamp(c)}><Pencil size={14} /></button>}
                {c && <button className="btn sm icon ghost" title="Xoá chiến dịch" onClick={() => {
                  if (confirm(`Xoá chiến dịch “${c.title}”? ${all.length ? `${all.length} bài đăng sẽ không còn thuộc chiến dịch nào.` : ''}`)) void run(() => projectApi.removeCampaign(c.id), 'Đã xoá chiến dịch');
                }}><Trash2 size={14} /></button>}
              </div>
            </div>
            {open && (ps.length === 0
              ? <div className="small muted lib-camp-empty">{all.length ? 'Không có bài khớp bộ lọc.' : 'Chưa có bài đăng. Bấm “+ Bài” để thêm link bài theo từng kênh.'}</div>
              : <div className="table-wrap"><table className="table">{head(false, ps.map((p) => p.id))}<tbody>{ps.map((p) => postRow(p, false))}</tbody></table></div>)}
          </div>
        );
      })}

      {loaded && view === 'posts' && filtered.length > 0 && (
        <Card><div className="table-wrap"><table className="table">{head(true, filtered.map((p) => p.id))}
          <tbody>{[...filtered].sort((a, b) => cName(a.campaign_id).localeCompare(cName(b.campaign_id), 'vi') || a.platform.localeCompare(b.platform)).map((p) => <Fragment key={p.id}>{postRow(p, true)}</Fragment>)}</tbody>
        </table></div></Card>
      )}

      <LocalPiecesSection />

      {newCamp && <NewCampaignDbModal projectId={project.id} onClose={() => setNewCamp(false)} onCreated={() => { setNewCamp(false); void reload(); }} />}
      {editCamp && <CampaignModal c={editCamp} onClose={() => setEditCamp(null)}
        onSave={(b) => { setEditCamp(null); void run(() => projectApi.updateCampaign(editCamp.id, b), 'Đã lưu chiến dịch'); }} />}
      {attachment && <Modal title={attachment.name} onClose={() => setAttachment(null)}>
        {/\.(png|jpe?g|webp|gif|avif)$/i.test(attachment.name) && <img src={attachment.url} alt={attachment.name} style={{ maxWidth: '100%' }} />}
        <a className="btn" href={attachment.url} target="_blank" rel="noreferrer">Mở tệp</a>
      </Modal>}
      {editPost && <PostModal post={editPost.post} campaignId={editPost.campaignId} campaigns={campaigns} onClose={() => setEditPost(null)}
        onSave={(b) => {
          const target = editPost.post;
          setEditPost(null);
          void run(() => target ? projectApi.updatePost(target.id, b) : projectApi.createPost({ ...b, project_id: project.id }), target ? 'Đã lưu bài đăng' : 'Đã thêm bài đăng');
        }} />}
    </div>
  );
}

function CampaignModal({ c, onClose, onSave }: { c: DbCampaign; onClose: () => void; onSave: (b: { title: string; brief: string; status: CampaignStatus }) => void }) {
  const [title, setTitle] = useState(c.title);
  const [brief, setBrief] = useState(c.brief);
  const [status, setStatus] = useState<CampaignStatus>(c.status);
  return (
    <Modal title="Sửa chiến dịch" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn primary" onClick={() => title.trim() ? onSave({ title: title.trim(), brief: brief.trim(), status }) : toast('Cần tên chiến dịch', true)}>Lưu</button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Tên chiến dịch *"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Trạng thái"><Select value={status} onChange={(e) => setStatus(e.target.value as CampaignStatus)} options={Object.entries(CAMPAIGN_STATUS_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
        <Field label="Mô tả / brief"><TextArea rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

type PostBody = { platform: string; campaign_id: string | null; url: string; content: string; status: PostStatus; scheduled_at: string | null; metrics: Record<string, number> };
const toLocalInput = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function PostModal({ post, campaignId, campaigns, onClose, onSave }: {
  post: DbPost | null; campaignId: string | null; campaigns: DbCampaign[]; onClose: () => void; onSave: (b: PostBody) => void;
}) {
  const [b, setB] = useState<PostBody>({
    platform: post?.platform ?? 'Facebook', campaign_id: post ? post.campaign_id : campaignId, url: post?.url ?? '', content: post?.content ?? '',
    status: post?.status ?? 'published', scheduled_at: post?.scheduled_at ?? null,
    metrics: Object.fromEntries(METRICS.map(([k]) => [k, n0(post?.metrics?.[k])])),
  });
  const set = (p: Partial<PostBody>) => setB({ ...b, ...p });
  const submit = () => {
    if (b.url && !/^https?:\/\/\S+$/i.test(b.url.trim())) return toast('Link phải bắt đầu bằng http:// hoặc https://', true);
    onSave({ ...b, url: b.url.trim(), content: b.content.trim(), metrics: { ...(post?.metrics as Record<string, number> | undefined), ...b.metrics } });
  };
  return (
    <Modal title={post ? 'Sửa bài đăng' : 'Thêm bài đăng'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn primary" onClick={submit}>{post ? 'Lưu' : 'Thêm bài'}</button></>}>
      <form className="col" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Kênh"><Select value={b.platform} onChange={(e) => set({ platform: e.target.value })} options={[...PLATFORMS]} /></Field>
          <Field label="Chiến dịch"><Select value={b.campaign_id ?? ''} onChange={(e) => set({ campaign_id: e.target.value || null })}
            options={[{ value: '', label: 'Không thuộc chiến dịch' }, ...campaigns.map((c) => ({ value: c.id, label: c.title }))]} /></Field>
        </div>
        <Field label="Link bài đăng"><Input autoFocus value={b.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" /></Field>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="Trạng thái"><Select value={b.status} onChange={(e) => set({ status: e.target.value as PostStatus })} options={Object.entries(POST_STATUS_LABEL).map(([value, label]) => ({ value, label }))} /></Field>
          <Field label="Giờ đăng"><Input type="datetime-local" value={toLocalInput(b.scheduled_at)} onChange={(e) => set({ scheduled_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></Field>
        </div>
        <Field label="Nội dung / ghi chú"><TextArea rows={2} value={b.content} onChange={(e) => set({ content: e.target.value })} /></Field>
        <div className="grid g4" style={{ gap: 10 }}>
          {METRICS.map(([k, l]) => (
            <Field key={k} label={l}><Input type="number" min={0} value={b.metrics[k]} onChange={(e) => set({ metrics: { ...b.metrics, [k]: Math.max(0, Number(e.target.value) || 0) } })} /></Field>
          ))}
        </div>
      </form>
    </Modal>
  );
}
