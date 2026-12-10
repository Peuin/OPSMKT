import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, FileUp, Map, RefreshCw, Send, Zap } from 'lucide-react';
import { Badge, Card, Drawer, Empty, Field, Input, Modal, PageHeader, Select, Stat, StatusBadge, TextArea, copy, fmtDT, toast } from '../../components/ui';
import { mutate, now, useDB, useProject } from '../../lib/store';
import { DIRECTORIES, DIRECTORY_CATS, INDEXNOW_ENGINES } from '../../data/catalog';
import type { DirSubmission } from '../../lib/types';

const STATUSES: DirSubmission['status'][] = ['Not submitted', 'Submitted', 'Pending', 'Listed', 'Rejected'];

export function DirectoryPage() {
  const project = useProject();
  const subs = useDB((d) => d.directories);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [st, setSt] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const get = (id: string): DirSubmission => subs[`${project.id}:${id}`] ?? { status: 'Not submitted', listingUrl: '', notes: '', reason: '' };
  const fit = (c: string) => (project.categories.toLowerCase().includes(c.toLowerCase()) || ['Launch', 'Startup', 'SaaS'].includes(c) ? 'Phù hợp' : 'Có thể');
  const list = useMemo(() => DIRECTORIES.filter((d) => (!q || d.name.toLowerCase().includes(q.toLowerCase())) && (!cat || d.category === cat) && (!st || get(d.id).status === st)), [q, cat, st, subs, project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = STATUSES.map((s) => ({ s, n: DIRECTORIES.filter((d) => get(d.id).status === s).length }));
  const cur = DIRECTORIES.find((d) => d.id === open);
  const set = (id: string, patch: Partial<DirSubmission>) => mutate((d) => { d.directories[`${project.id}:${id}`] = { ...get(id), ...patch }; });
  return (
    <div className="page">
      <PageHeader crumb="Tiện ích" title="Gửi danh bạ" sub={`Ghép sản phẩm với ${DIRECTORIES.length} directory cho startup/sản phẩm và theo dõi từng submission từ nháp tới khi được listed. Mô tả, category, tag, screenshot, logo lấy từ Company Profile.`} />
      <div className="grid g5">{counts.map((c) => <Card key={c.s}><Stat k={c.s} v={c.n} /></Card>)}</div>
      <Card>
        <div className="row">
          <Input placeholder="Tìm directory…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ width: 240 }} />
          <Select value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }} options={[{ value: '', label: 'Mọi category' }, ...DIRECTORY_CATS]} style={{ width: 170 }} />
          <Select value={st} onChange={(e) => { setSt(e.target.value); setPage(0); }} options={[{ value: '', label: 'Mọi trạng thái' }, ...STATUSES]} style={{ width: 170 }} />
        </div>
        {list.length === 0 && <Empty>Chưa có danh bạ từ nguồn dữ liệu xác thực.</Empty>}
        <table className="table" style={{ marginTop: 10 }}><thead><tr><th>Danh bạ</th><th>Danh mục</th><th>Độ phù hợp</th><th className="num">DA</th><th>Trạng thái</th><th>Trang đăng</th><th></th></tr></thead><tbody>
          {list.slice(page * 25, page * 25 + 25).map((d) => { const s = get(d.id); return (
            <tr key={d.id} className="clickable" onClick={() => setOpen(d.id)}><td className="strong">{d.name}</td><td className="small">{d.category}</td><td><Badge tone={fit(d.category) === 'Phù hợp' ? 'success' : ''}>{fit(d.category)}</Badge></td><td className="num">{d.da}</td><td><StatusBadge s={s.status} /></td><td className="small">{s.listingUrl ? <a href={s.listingUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>link</a> : '—'}</td>
              <td onClick={(e) => e.stopPropagation()}><Select value={s.status} onChange={(e) => set(d.id, { status: e.target.value as DirSubmission['status'] })} options={STATUSES} style={{ width: 150, height: 30 }} /></td></tr>
          ); })}
        </tbody></table>
        <div className="row between" style={{ marginTop: 10 }}><span className="small muted">{list.length} directory</span><div className="row"><button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button><span className="small">{page + 1}/{Math.max(1, Math.ceil(list.length / 25))}</span><button className="btn sm" disabled={(page + 1) * 25 >= list.length} onClick={() => setPage(page + 1)}>Sau</button></div></div>
      </Card>
      {cur && (() => { const s = get(cur.id); return (
        <Drawer title={cur.name} onClose={() => setOpen(null)}>
          <div className="row"><Badge>{cur.category}</Badge><Badge>DA {cur.da}</Badge><StatusBadge s={s.status} /></div>
          <a className="btn" href={cur.url} target="_blank" rel="noreferrer"><ExternalLink />Mở trang submit</a>
          <Card flat title="Copy đã duyệt từ Company Profile">
            {[['Name', project.name], ['URL', project.url], ['Tagline', project.tagline], ['Short description', project.short], ['Categories', project.categories], ['Tags', project.tags]].map(([k, v]) => <div key={k} className="row between nowrap" style={{ padding: '4px 0' }}><span className="small"><b>{k}:</b> {v || <span className="muted">trống</span>}</span>{v && <button className="btn sm icon ghost" onClick={() => copy(v)}><Copy /></button>}</div>)}
            <Link className="small" to={`/app/projects/${project.id}`}>Mở project →</Link>
          </Card>
          <Field label="Trạng thái"><Select value={s.status} onChange={(e) => set(cur.id, { status: e.target.value as DirSubmission['status'] })} options={STATUSES} /></Field>
          <Field label="URL trang đăng"><Input value={s.listingUrl} onChange={(e) => set(cur.id, { listingUrl: e.target.value })} /></Field>
          {s.status === 'Rejected' && <Field label="Lý do từ chối"><Input value={s.reason} onChange={(e) => set(cur.id, { reason: e.target.value })} /></Field>}
          <Field label="Ghi chú"><TextArea value={s.notes} onChange={(e) => set(cur.id, { notes: e.target.value })} /></Field>
        </Drawer>
      ); })()}
    </div>
  );
}

/** Nhập URL hàng loạt từ file (mỗi dòng một URL hoặc ô CSV/TSV) hoặc sitemap — gộp, bỏ trùng, liệt kê URL bị bỏ qua kèm lý do. */
function BulkImport({ onAdd, origin }: { onAdd: (urls: string[]) => void; origin: string }) {
  const [mode, setMode] = useState<null | 'sitemap'>(null);
  const [maps, setMaps] = useState(`${origin.replace(/\/$/, '')}/sitemap.xml`);
  const [progress] = useState<{ url: string; state: 'ok' | 'fail' | 'empty' | 'pending' }[]>([]);
  const [skipped, setSkipped] = useState<{ url: string; reason: string }[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const process = (raw: string[]) => {
    const seen = new Set<string>(); const ok: string[] = []; const skip: { url: string; reason: string }[] = [];
    raw.map((x) => x.trim()).filter(Boolean).forEach((u) => {
      if (!/^https?:\/\//.test(u)) return skip.push({ url: u, reason: 'Không phải URL http(s)' });
      if (!u.startsWith(new URL(origin).origin)) return skip.push({ url: u, reason: 'Khác domain project' });
      if (seen.has(u)) return skip.push({ url: u, reason: 'Trùng lặp' });
      seen.add(u); ok.push(u);
    });
    setSkipped(skip); onAdd(ok); toast(`Đã xếp ${ok.length} URL để xem lại · bỏ qua ${skip.length}`);
  };
  const fromFile = async (f: File) => process((await f.text()).split(/[\n,\t;]/).map((x) => x.replace(/^"|"$/g, '')));
  const fetchMaps = () => toast('Chưa có tích hợp đọc sitemap', true);
  return (
    <>
      <div className="row"><button className="btn" onClick={() => file.current?.click()}><FileUp />Nhập file</button><button className="btn" onClick={() => setMode('sitemap')}><Map />Từ sitemap</button><input ref={file} type="file" accept=".txt,.csv,.tsv" hidden onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} /></div>
      {skipped.length > 0 && <details><summary className="small" style={{ cursor: 'pointer' }}>{skipped.length} URL bị bỏ qua</summary><div className="row" style={{ marginTop: 6 }}><button className="btn sm" onClick={() => copy(skipped.map((s) => `${s.url}\t${s.reason}`).join('\n'))}><Copy />Sao chép</button></div>{skipped.map((s, i) => <div key={i} className="small"><code>{s.url}</code> — {s.reason}</div>)}</details>}
      {mode === 'sitemap' && <Modal title="Nhập từ sitemap" onClose={() => setMode(null)} footer={<button className="btn primary" onClick={fetchMaps}>Lấy dữ liệu</button>}>
        <Field label="Sitemap URLs (mỗi dòng một)" hint="Tải tối đa 3 sitemap cùng lúc, thử lại 1 lần; sitemap rỗng được gắn cờ"><TextArea value={maps} onChange={(e) => setMaps(e.target.value)} /></Field>
        {progress.map((p) => <div key={p.url} className="row between small"><span>{p.url}</span><Badge tone={p.state === 'ok' ? 'success' : p.state === 'empty' ? 'warning' : p.state === 'fail' ? 'danger' : ''}>{p.state}</Badge></div>)}
      </Modal>}
    </>
  );
}

export function IndexNowPage() {
  const project = useProject();
  const entries = useDB((d) => d.indexEntries.filter((e) => e.projectId === project.id && e.target === 'indexnow'));
  const [text, setText] = useState('');
  const [key] = useState(() => localStorage.getItem('opsmkt.indexnow') ?? (() => { const k = crypto.randomUUID().replace(/-/g, ''); localStorage.setItem('opsmkt.indexnow', k); return k; })());
  const submit = () => toast('Chưa có tích hợp IndexNow', true);
  return (
    <div className="page">
      <PageHeader crumb="Tiện ích" title="IndexNow" sub={`Báo cho các công cụ hỗ trợ IndexNow (${INDEXNOW_ENGINES.join(', ')}) rằng URL đã đổi. Chỉ là thông báo — không đảm bảo crawl, index hay xếp hạng.`} />
      <div className="grid g2">
        <Card title="Gửi">
          <div className="col" style={{ gap: 10 }}>
            <TextArea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 180 }} placeholder={`${project.url}/\n${project.url}/blog/new-post`} />
            <BulkImport origin={project.url} onAdd={(u) => setText([...new Set([...text.split('\n').filter(Boolean), ...u])].join('\n'))} />
            <button className="btn primary" onClick={submit}><Zap />Gửi</button>
          </div>
        </Card>
        <Card title="Key file">
          <p className="small secondary">Đặt file này ở gốc website để chứng minh sở hữu (cũng dùng để cho phép crawl không theo robots.txt trong Site Audit).</p>
          <div className="row nowrap" style={{ marginTop: 8 }}><Input readOnly value={`${project.url.replace(/\/$/, '')}/${key}.txt`} /><button className="btn icon" onClick={() => copy(key, 'Đã copy key')}><Copy /></button></div>
        </Card>
      </div>
      <Card title="Lịch sử">{entries.length === 0 ? <Empty>Chưa submit.</Empty> : <table className="table"><tbody>{entries.slice(0, 100).map((e) => <tr key={e.id}><td className="small">{fmtDT(e.at)}</td><td>{e.url}</td><td><Badge tone="success">accepted</Badge></td></tr>)}</tbody></table>}</Card>
    </div>
  );
}

export function RequestIndexingPage() {
  const project = useProject();
  const entries = useDB((d) => d.indexEntries.filter((e) => e.projectId === project.id && e.target === 'google'));
  const [text, setText] = useState('');
  const inspect = () => toast('Chưa có tích hợp Google URL Inspection', true);
  const submit = () => toast('Chưa có tích hợp Google Indexing API', true);
  const confirmed = entries.filter((e) => e.verdict === 'indexed').length;
  return (
    <div className="page">
      <PageHeader crumb="Tiện ích" title="Yêu cầu Google lập chỉ mục" sub="Gửi URL tới Google qua Indexing API và xem verdict URL Inspection cho từng URL. Trạng thái đọc từ cache cục bộ trước; URL chưa thấy được kiểm tra một lần tự động." />
      <div className="grid g4">
        <Card><Stat k="Confirmed indexed" v={confirmed} /></Card><Card><Stat k="Not indexed" v={entries.filter((e) => e.verdict === 'not-indexed').length} /></Card>
        <Card><Stat k="Unknown / queued" v={entries.filter((e) => !e.verdict || e.verdict === 'unknown').length} /></Card><Card><Stat k="Quota hôm nay" v={`${entries.filter((e) => e.at.slice(0, 10) === now().slice(0, 10)).length}/200`} /></Card>
      </div>
      <Card title="Gửi URL">
        <div className="col" style={{ gap: 10 }}>
          <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder="mỗi dòng một URL" />
          <BulkImport origin={project.url} onAdd={(u) => setText([...new Set([...text.split('\n').filter(Boolean), ...u])].join('\n'))} />
          <div className="row"><button className="btn primary" onClick={submit}><Send />Yêu cầu lập chỉ mục</button><button className="btn" disabled={!entries.length} onClick={inspect}><RefreshCw />Re-check tất cả</button></div>
        </div>
      </Card>
      <Card title="URL">{entries.length === 0 ? <Empty>Chưa có URL.</Empty> : <table className="table"><thead><tr><th>URL</th><th>Gửi lúc</th><th>Kết luận</th><th>Kiểm tra</th><th></th></tr></thead><tbody>
        {entries.map((e) => <tr key={e.id}><td style={{ maxWidth: 420 }} className="ellipsis">{e.url}</td><td className="small">{fmtDT(e.at)}</td><td>{e.status === 'queued' ? <Badge>queued</Badge> : <Badge tone={e.verdict === 'indexed' ? 'success' : e.verdict === 'not-indexed' ? 'danger' : ''}>{e.verdict ?? '…'}</Badge>}</td><td className="small muted">{e.checkedAt ? fmtDT(e.checkedAt) : '—'}</td><td><button className="btn sm" onClick={inspect}><RefreshCw />Kiểm tra lại</button></td></tr>)}
      </tbody></table>}</Card>
    </div>
  );
}
