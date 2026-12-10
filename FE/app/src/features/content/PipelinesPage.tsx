import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronRight, Lock, Pause, Play, Plus, Settings2, Trash2, Zap } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, StatusBadge, SwitchRow, Tabs, TextArea, ago, fmtDT, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { CAMPAIGN_CHANNELS, CHANNELS, LANGUAGES, PIECE_LABEL, channelById, pieceToChannel } from '../../data/catalog';
import { FIRST_DELAYS, INTERVALS, runPipeline } from '../../lib/pipelines';
import type { OutputFormat, Pipeline } from '../../lib/types';

const SOURCE_ACCOUNTS = ['facebook', 'youtube', 'tiktok', 'zalo'];
const FILE_TYPES = ['Markdown', 'Text & data', 'Images', 'Video'];

const blank = (projectId: string, kind: Pipeline['kind']): Pipeline => ({
  id: uid('pl'), projectId, name: kind === 'social' ? 'Social repurpose' : 'Folder watch', kind, live: false, createdAt: now(),
  source: { mode: 'account', channel: 'facebook', url: '', interval: 'Every 6 hours' },
  folder: { paths: [], subfolders: true, mode: 'file', ignoreExisting: true, types: ['Markdown', 'Text & data', 'Images'], otherExt: '', notes: '' },
  transform: { language: 'English', detail: 'Balanced', format: 'Plain text' }, destinations: [{ channel: 'facebook', languages: [] }, { channel: 'zalo', languages: [] }],
  delivery: { mode: 'drafts', firstDelay: '1 hour' }, runs: [],
});

export function PipelinesPage() {
  const project = useProject();
  const pipelines = useDB((d) => d.pipelines.filter((p) => p.projectId === project.id));
  const conns = useDB((d) => d.channels.filter((c) => c.projectId === project.id && c.status === 'connected'));
  const [tab, setTab] = useState<'social' | 'folder' | 'logs' | 'seo' | 'ai'>('social');
  const [open, setOpen] = useState<string[]>([]);
  const [edit, setEdit] = useState<Pipeline | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const list = pipelines.filter((p) => p.kind === tab);
  const allRuns = pipelines.flatMap((p) => p.runs.map((r) => ({ ...r, pipeline: p.name }))).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Pipeline" sub="Tự động lấy nội dung mới (từ tài khoản mạng xã hội, URL công khai hoặc thư mục) và chuyển thể sang các kênh. App kiểm tra pipeline Live mỗi 15 phút khi đang mở, bắt kịp khi khởi động; tối đa 5 mục mới mỗi lần, cũ nhất trước."
        actions={tab === 'social' || tab === 'folder' ? <button className="btn primary" onClick={() => setEdit(blank(project.id, tab))}><Plus />Pipeline mới</button> : undefined} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'social', label: 'Mạng xã hội' }, { id: 'folder', label: 'Danh bạ' }, { id: 'logs', label: 'Nhật ký' }, { id: 'seo', label: <><Lock size={12} />SEO</>, disabled: true }, { id: 'ai', label: <><Lock size={12} />Tìm kiếm AI</>, disabled: true }]} />
      {tab === 'logs' ? (
        <Card>
          {allRuns.length === 0 ? <Empty>Chưa có lần chạy nào.</Empty> : <table className="table"><thead><tr><th>Thời gian</th><th>Pipeline</th><th>Kiểu</th><th>Kết quả</th><th>Chi tiết</th><th></th></tr></thead><tbody>
            {allRuns.map((r) => <tr key={r.id}><td className="small">{fmtDT(r.at)}</td><td>{r.pipeline}</td><td className="small">{r.manual ? 'Run now' : 'Theo lịch'}</td><td><Badge tone={r.result === 'ok' ? 'success' : r.result === 'failed' ? 'danger' : ''}>{r.result}</Badge></td><td className="small">{r.message}</td>
              <td><div className="row nowrap">{r.campaignId && <Link className="btn sm" to={`/app/content/campaign/${r.campaignId}`}>Chiến dịch</Link>}{r.result === 'ok' && <Link className="btn sm" to="/app/distribution/history">Phân phối</Link>}</div></td></tr>)}
          </tbody></table>}
        </Card>
      ) : list.length === 0 ? <Card><Empty icon={<Zap />} action={<button className="btn primary" onClick={() => setEdit(blank(project.id, tab as Pipeline['kind']))}><Plus />Pipeline mới</button>}>{tab === 'social' ? 'Repurpose tự động mỗi bài mới từ một tài khoản hoặc URL công khai.' : 'Theo dõi thư mục: mỗi file (hoặc mỗi thư mục con) mới trở thành một bài.'}</Empty></Card> : (
        <Card>
          {list.map((p) => { const exp = open.includes(p.id); return (
            <div key={p.id} style={{ borderBottom: '1px solid var(--border)', padding: '10px 0' }}>
              <div className="row between">
                <button className="btn ghost" onClick={() => setOpen(exp ? open.filter((x) => x !== p.id) : [...open, p.id])}>{exp ? <ChevronDown /> : <ChevronRight />}<span className="strong">{p.name}</span></button>
                <div className="row">
                  <Badge tone={p.live ? 'success' : ''}>{p.live ? 'Live' : 'Paused'}</Badge>
                  <span className="small muted">{p.lastCheck ? `kiểm tra ${ago(p.lastCheck)}` : 'chưa chạy'}</span>
                </div>
              </div>
              {exp && (
                <div className="col" style={{ padding: '8px 12px 4px' }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge info">{p.kind === 'social' ? (p.source.mode === 'account' ? channelById(p.source.channel)?.name : p.source.url || 'Watch URL') : `${p.folder.paths.length} thư mục`}</span><ArrowRight size={14} />
                    <span className="badge ai">{p.transform.language} · {p.transform.format} · {p.transform.detail}</span><ArrowRight size={14} />
                    {p.destinations.map((d) => <span key={d.channel} className="badge">{PIECE_LABEL[d.channel] ?? d.channel}{!conns.some((c) => c.channelId === pieceToChannel(d.channel)) && ' ⚠'}</span>)}<ArrowRight size={14} />
                    <span className="badge dark">{p.delivery.mode === 'drafts' ? 'Save as drafts' : 'Auto-schedule'}</span>
                  </div>
                  <div className="row">
                    <button className="btn sm" onClick={() => setEdit(structuredClone(p))}><Settings2 />Cấu hình</button>
                    <button className="btn sm" disabled={running === p.id} onClick={async () => { setRunning(p.id); await runPipeline(p.id, true); setRunning(null); toast('Chưa có tích hợp nguồn dữ liệu cho pipeline', true); }}><Play />{running === p.id ? 'Đang chạy…' : 'Run now'}</button>
                    <button className="btn sm" onClick={() => mutate((d) => { const x = d.pipelines.find((y) => y.id === p.id)!; x.live = !x.live; })}>{p.live ? <><Pause />Tạm dừng</> : <><Play />Kích hoạt</>}</button>
                    <button className="btn sm danger" onClick={() => { if (confirm('Xoá pipeline? Nội dung và log đã tạo vẫn được giữ.')) mutate((d) => { d.pipelines = d.pipelines.filter((x) => x.id !== p.id); }); }}><Trash2 />Xoá</button>
                  </div>
                  {p.runs.slice(0, 3).map((r) => <div key={r.id} className="small muted">{fmtDT(r.at)} · <StatusBadge s={r.result === 'ok' ? 'OK' : r.result === 'failed' ? 'Failed' : r.result} /> {r.message}</div>)}
                </div>
              )}
            </div>
          ); })}
        </Card>
      )}
      {edit && <PipelineEditor value={edit} onClose={() => setEdit(null)} connected={conns.map((c) => c.channelId)} />}
    </div>
  );
}

function PipelineEditor({ value, onClose, connected }: { value: Pipeline; onClose: () => void; connected: string[] }) {
  const [p, setP] = useState(value);
  const tabs = p.kind === 'social' ? ['Source', 'Transform', 'Destinations', 'Delivery'] : ['Folders', 'File types', 'Transform', 'Destinations', 'Delivery'];
  const [tab, setTab] = useState(tabs[0]);
  const [recent] = useState<string[]>([]);
  const up = (patch: Partial<Pipeline>) => setP({ ...p, ...patch });
  const needsMilestone = p.kind === 'social' && !p.source.milestone;
  const save = (live: boolean) => {
    if (needsMilestone) return toast('Chọn milestone (bài mới nhất đã xử lý) ở tab Source trước khi lưu', true);
    if (p.kind === 'folder' && !p.folder.paths.length) return toast('Thêm ít nhất một thư mục', true);
    mutate((d) => { const i = d.pipelines.findIndex((x) => x.id === p.id); const v = { ...p, live }; if (i >= 0) d.pipelines[i] = v; else d.pipelines.push(v); });
    toast(live ? 'Pipeline đang Live' : 'Đã lưu nháp (Paused)'); onClose();
  };
  const unconnected = p.destinations.filter((d) => d.channel !== 'reddit' && !connected.includes(pieceToChannel(d.channel)));
  return (
    <Modal lg title="Cấu hình pipeline" onClose={onClose} footer={<><button className="btn" onClick={() => save(false)}>Lưu nháp</button><button className="btn primary" onClick={() => save(true)}>Lưu & kích hoạt</button></>}>
      <Field label="Tên pipeline"><Input value={p.name} onChange={(e) => up({ name: e.target.value })} /></Field>
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'Source' && (
        <div className="col" style={{ gap: 12 }}>
          <div className="row"><button className={`chip ${p.source.mode === 'account' ? 'on' : ''}`} onClick={() => up({ source: { ...p.source, mode: 'account' } })}>Tài khoản đã kết nối</button><button className={`chip ${p.source.mode === 'url' ? 'on' : ''}`} onClick={() => up({ source: { ...p.source, mode: 'url' } })}>Theo dõi URL</button></div>
          {p.source.mode === 'account' ? (
            <Field label="Tài khoản nguồn"><Select value={p.source.channel} onChange={(e) => up({ source: { ...p.source, channel: e.target.value, milestone: undefined } })} options={SOURCE_ACCOUNTS.map((c) => ({ value: c, label: `${channelById(c)?.name}${c === 'linkedin' ? ' — Approval required' : connected.includes(c) ? '' : ' (chưa kết nối)'}` }))} /></Field>
          ) : (
            <Field label="URL hồ sơ/bài công khai" hint="Trang riêng tư hoặc cần đăng nhập sẽ thất bại"><Input value={p.source.url} onChange={(e) => up({ source: { ...p.source, url: e.target.value } })} placeholder="https://…" /></Field>
          )}
          <div className="row"><button className="btn" onClick={() => toast('Chưa có tích hợp tải bài viết', true)}>Tải bài viết gần đây</button>
            {p.source.milestone && <Badge tone="success">Milestone: {p.source.milestone}</Badge>}</div>
          {recent.length > 0 && <div className="col">{recent.map((r) => <label key={r} className="check"><input type="radio" name="ms" checked={p.source.milestone === r} onChange={() => up({ source: { ...p.source, milestone: r } })} />{r}</label>)}<span className="small muted">Milestone = bài mới nhất đã xử lý; chỉ bài mới hơn mới được repurpose.</span></div>}
          <Field label="Kiểm tra nội dung mới"><Select value={p.source.interval} onChange={(e) => up({ source: { ...p.source, interval: e.target.value } })} options={INTERVALS} /></Field>
        </div>
      )}
      {tab === 'Folders' && (
        <div className="col" style={{ gap: 10 }}>
          {p.folder.paths.map((f, i) => <div key={i} className="row nowrap"><Input value={f} onChange={(e) => { const paths = [...p.folder.paths]; paths[i] = e.target.value; up({ folder: { ...p.folder, paths } }); }} /><button className="btn icon ghost" onClick={() => up({ folder: { ...p.folder, paths: p.folder.paths.filter((_, k) => k !== i) } })}><Trash2 /></button></div>)}
          <button className="btn" onClick={() => up({ folder: { ...p.folder, paths: [...p.folder.paths, '~/Documents/marketing/inbox'] } })}><Plus />Thêm thư mục</button>
          <SwitchRow label="Gồm thư mục con" on={p.folder.subfolders} onChange={(v) => up({ folder: { ...p.folder, subfolders: v } })} />
          <Field label="Cách file mới thành bài"><Select value={p.folder.mode} onChange={(e) => up({ folder: { ...p.folder, mode: e.target.value as 'file' } })} options={[{ value: 'file', label: 'Mỗi file là một bài' }, { value: 'subfolder', label: 'Mỗi thư mục con là một bài' }]} /></Field>
          <SwitchRow label="Bỏ qua file đã có" on={p.folder.ignoreExisting} onChange={(v) => up({ folder: { ...p.folder, ignoreExisting: v } })} />
          <p className="small muted">File chỉ được nhận sau ~30 giây không đổi; thư mục con chờ đủ mọi file. File .md/.txt cùng tên cạnh media trở thành brief.</p>
        </div>
      )}
      {tab === 'File types' && (
        <div className="col" style={{ gap: 10 }}>
          <div className="row">{FILE_TYPES.map((t) => <button key={t} className={`chip ${p.folder.types.includes(t) ? 'on' : ''}`} onClick={() => up({ folder: { ...p.folder, types: p.folder.types.includes(t) ? p.folder.types.filter((x) => x !== t) : [...p.folder.types, t] } })}>{t}</button>)}</div>
          <Field label="Phần mở rộng khác" hint="Đọc như text thuần, phân tách bằng dấu phẩy"><Input value={p.folder.otherExt} onChange={(e) => up({ folder: { ...p.folder, otherExt: e.target.value } })} placeholder=".rst, .adoc" /></Field>
          <Field label="Ghi chú cho người viết"><TextArea value={p.folder.notes} onChange={(e) => up({ folder: { ...p.folder, notes: e.target.value } })} /></Field>
        </div>
      )}
      {tab === 'Transform' && (
        <div className="grid g3">
          <Field label="Ngôn ngữ"><Select value={p.transform.language} onChange={(e) => up({ transform: { ...p.transform, language: e.target.value } })} options={LANGUAGES} /></Field>
          <Field label="Chi tiết nội dung"><Select value={p.transform.detail} onChange={(e) => up({ transform: { ...p.transform, detail: e.target.value as 'Balanced' } })} options={['Concise', 'Balanced', 'Detailed']} /></Field>
          <Field label="Định dạng đầu ra"><Select value={p.transform.format} onChange={(e) => up({ transform: { ...p.transform, format: e.target.value as OutputFormat } })} options={['Plain text', 'Markdown', 'HTML']} /></Field>
        </div>
      )}
      {tab === 'Destinations' && (
        <div className="col" style={{ gap: 10 }}>
          <div className="row">{CAMPAIGN_CHANNELS.map((t) => { const on = p.destinations.some((d) => d.channel === t); return <button key={t} className={`chip ${on ? 'on' : ''}`} onClick={() => up({ destinations: on ? p.destinations.filter((d) => d.channel !== t) : [...p.destinations, { channel: t, languages: [] }] })}>{PIECE_LABEL[t]}</button>; })}</div>
          {p.destinations.map((d, i) => (
            <div key={d.channel} className="row nowrap card flat" style={{ padding: 8 }}>
              <span className="strong" style={{ width: 160 }}>{PIECE_LABEL[d.channel]}</span>
              <span className="badge">{(d.languages[0] ?? p.transform.language).slice(0, 2).toUpperCase()} · {d.format ?? p.transform.format} · {d.detail ?? p.transform.detail}</span>
              <Select value={d.languages[0] ?? ''} onChange={(e) => { const ds = [...p.destinations]; ds[i] = { ...d, languages: e.target.value ? [e.target.value] : [] }; up({ destinations: ds }); }} options={[{ value: '', label: 'Theo mặc định pipeline' }, ...LANGUAGES]} />
              <Select value={d.format ?? ''} onChange={(e) => { const ds = [...p.destinations]; ds[i] = { ...d, format: (e.target.value || undefined) as OutputFormat }; up({ destinations: ds }); }} options={[{ value: '', label: 'Định dạng mặc định' }, 'Plain text', 'Markdown', 'HTML']} />
              <Select value={d.detail ?? ''} onChange={(e) => { const ds = [...p.destinations]; ds[i] = { ...d, detail: e.target.value || undefined }; up({ destinations: ds }); }} options={[{ value: '', label: 'Mức chi tiết mặc định' }, 'Concise', 'Balanced', 'Detailed']} />
            </div>
          ))}
        </div>
      )}
      {tab === 'Delivery' && (
        <div className="col" style={{ gap: 12 }}>
          <div className="row"><button className={`chip ${p.delivery.mode === 'drafts' ? 'on' : ''}`} onClick={() => up({ delivery: { ...p.delivery, mode: 'drafts' } })}>Lưu thành nháp</button><button className={`chip ${p.delivery.mode === 'auto' ? 'on' : ''}`} onClick={() => up({ delivery: { ...p.delivery, mode: 'auto' } })}>Tự lên lịch</button></div>
          {p.delivery.mode === 'auto' && <>
            <Field label="Lên lịch nội dung đầu tiên" hint="Mỗi piece tiếp theo cách 15 phút. Bài tự lên lịch sẽ đăng mà không qua duyệt."><Select value={p.delivery.firstDelay} onChange={(e) => up({ delivery: { ...p.delivery, firstDelay: e.target.value } })} options={FIRST_DELAYS} /></Field>
            {unconnected.length > 0 && <div className="row" style={{ padding: 10, background: 'var(--warning-soft)', borderRadius: 12 }}><span className="small grow">Chưa kết nối: {unconnected.map((d) => CHANNELS.find((c) => c.id === pieceToChannel(d.channel))?.name ?? d.channel).join(', ')}</span><Link className="btn sm" to="/app/distribution/channels">Mở Kênh</Link></div>}
          </>}
        </div>
      )}
    </Modal>
  );
}
