import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { Badge, Card, Drawer, Empty, Field, Input, PageHeader, Seg, Select, StatusBadge, Tabs, TextArea, ago, fmtDT, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { CHANNELS, channelById } from '../../data/catalog';
import { publishPost } from '../../lib/publish';
import { PostComposer } from './PostComposer';
import type { ScheduledPost } from '../../lib/types';

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function CalendarPage() {
  const project = useProject();
  const posts = useDB((d) => d.posts.filter((p) => p.projectId === project.id));
  const drafts = useDB((d) => d.drafts.filter((x) => x.projectId === project.id && x.kind === 'schedule'));
  const [tab, setTab] = useState<'calendar' | 'list' | 'comments' | 'library'>('calendar');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [chFilter, setChFilter] = useState('');
  const [compose, setCompose] = useState<{ at?: string; text?: string } | null>(null);
  const [open, setOpen] = useState<ScheduledPost | null>(null);
  const shown = posts.filter((p) => !chFilter || p.channelId === chFilter);
  const days = useMemo(() => {
    const start = new Date(month); const off = (start.getDay() + 6) % 7; start.setDate(1 - off);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const byDay = useMemo(() => { const m: Record<string, ScheduledPost[]> = {}; shown.forEach((p) => { const k = new Date(p.at); (m[key(new Date(k.getFullYear(), k.getMonth(), k.getDate(), 12))] ??= []).push(p); }); return m; }, [shown]);
  const today = key(new Date(new Date().setHours(12)));
  return (
    <div className="page">
      <PageHeader crumb="Phân phối" title="Lịch nội dung" sub="Lên lịch một lần, đăng mọi nơi. Tự đăng theo giờ đã đặt cho từng kênh — best-effort: app phải đang mở và có mạng."
        actions={<button className="btn primary" onClick={() => setCompose({})}><Plus />Lên lịch</button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'calendar', label: 'Lịch' }, { id: 'list', label: 'Danh sách' }, { id: 'comments', label: 'Bình luận' }, { id: 'library', label: 'Bình luận đã lưu' }]} />
      {tab === 'calendar' && (
        <Card>
          <div className="row between" style={{ marginBottom: 12 }}>
            <div className="row"><button className="btn icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></button><h2 style={{ minWidth: 170, textAlign: 'center' }}>Tháng {month.getMonth() + 1}/{month.getFullYear()}</h2><button className="btn icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></button><button className="btn sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hôm nay</button></div>
            <Select value={chFilter} onChange={(e) => setChFilter(e.target.value)} options={[{ value: '', label: 'Mọi kênh' }, ...CHANNELS.map((c) => ({ value: c.id, label: c.name }))]} style={{ width: 180 }} />
          </div>
          <div className="cal">
            {WD.map((w) => <div key={w} className="head">{w}</div>)}
            {days.map((d) => { const k = key(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)); const evs = byDay[k] ?? []; return (
              <div key={k} className={`cell ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''}`} onDoubleClick={() => setCompose({ at: `${k}T09:00` })}>
                <span className="dnum">{d.getDate()}</span>
                {evs.length > 3 && <span className="small muted">⚠ {evs.length} bài — dày</span>}
                {evs.slice(0, 4).map((e) => <div key={e.id} className={`ev ${e.status}`} onClick={() => setOpen(e)} title={e.text}>{new Date(e.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} {channelById(e.channelId)?.name}</div>)}
                {evs.length > 4 && <span className="small muted">+{evs.length - 4}</span>}
              </div>
            ); })}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Double-click một ngày để lên lịch. Bấm vào bài để sửa, đăng ngay hoặc huỷ.</p>
        </Card>
      )}
      {tab === 'list' && (
        <div className="grid" style={{ gridTemplateColumns: '1fr 300px' }}>
          <Card title="Sắp đăng">
            {posts.filter((p) => p.status === 'scheduled').length === 0 ? <Empty>Không có bài nào đang chờ.</Empty> : <table className="table"><tbody>
              {posts.filter((p) => p.status === 'scheduled').sort((a, b) => a.at.localeCompare(b.at)).map((p) => <tr key={p.id} className="clickable" onClick={() => setOpen(p)}><td className="small">{fmtDT(p.at)}</td><td>{channelById(p.channelId)?.name}</td><td className="ellipsis" style={{ maxWidth: 360 }}>{p.text}</td><td>{p.comments.length > 0 && <Badge>{p.comments.length} comment</Badge>}</td><td><Badge>{p.source}</Badge></td></tr>)}
            </tbody></table>}
          </Card>
          <Card title="Nháp lịch đăng">
            {drafts.length === 0 ? <p className="small muted">Nháp giữ qua lần khởi động lại.</p> : drafts.map((d) => <div key={d.id} className="row between nowrap" style={{ padding: '4px 0' }}><button className="btn sm ghost grow" style={{ justifyContent: 'flex-start' }} onClick={() => setCompose({ text: String(d.data.text ?? '') })}><span className="ellipsis">{d.title}</span></button><button className="btn sm icon ghost" onClick={() => mutate((x) => { x.drafts = x.drafts.filter((y) => y.id !== d.id); })}><Trash2 /></button></div>)}
          </Card>
        </div>
      )}
      {tab === 'comments' && <CommentQueue />}
      {tab === 'library' && <SavedCommentLibrary />}
      {compose && <PostComposer mode="schedule" at={compose.at} text={compose.text} onClose={() => setCompose(null)} />}
      {open && <PostDrawer post={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function PostDrawer({ post, onClose }: { post: ScheduledPost; onClose: () => void }) {
  const live = useDB((d) => d.posts.find((p) => p.id === post.id)) ?? post;
  const [text, setText] = useState(live.text);
  const [at, setAt] = useState(new Date(new Date(live.at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const editable = live.status === 'scheduled';
  return (
    <Drawer title={`${channelById(live.channelId)?.name} · ${fmtDT(live.at)}`} onClose={onClose}>
      <div className="row"><StatusBadge s={live.status} /><Badge>{live.source}</Badge>{live.shortened && <Badge tone="warning">Đã rút gọn</Badge>}{live.url && <a href={live.url} target="_blank" rel="noreferrer" className="small">Mở bài công khai</a>}</div>
      {live.error && <div className="badge danger" style={{ height: 'auto', padding: 10 }}>{live.error}</div>}
      <Field label="Nội dung"><TextArea value={text} readOnly={!editable} onChange={(e) => setText(e.target.value)} style={{ minHeight: 180 }} /></Field>
      {editable && <Field label="Thời gian"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>}
      <div className="col"><div className="label">Bình luận tiếp theo</div>{live.comments.length === 0 ? <span className="small muted">Không có</span> : live.comments.map((c) => <div key={c.id} className="row between nowrap small"><span className="ellipsis grow">{c.text}</span><StatusBadge s={c.status} /></div>)}</div>
      <div className="row">
        {editable && <button className="btn primary" onClick={() => { mutate((d) => { const p = d.posts.find((x) => x.id === live.id)!; p.text = text; p.at = new Date(at).toISOString(); }); toast('Đã cập nhật'); onClose(); }}>Lưu</button>}
        {(editable || live.status === 'failed') && <button className="btn" onClick={() => { void publishPost(live.id); toast('Đang đăng…'); }}>{live.status === 'failed' ? <><RotateCcw />Thử lại</> : <><Send />Đăng ngay</>}</button>}
        {editable && <button className="btn danger" onClick={() => { mutate((d) => { d.posts = d.posts.filter((x) => x.id !== live.id); }); onClose(); }}><X />Huỷ lịch</button>}
      </div>
      {live.status === 'failed' && <p className="small muted">Trước khi retry, kiểm tra xem nền tảng đã thực sự đăng chưa — một số lỗi xảy ra sau khi nền tảng đã nhận bài.</p>}
    </Drawer>
  );
}

export function CommentQueue() {
  const project = useProject();
  const posts = useDB((d) => d.posts.filter((p) => p.projectId === project.id));
  const [f, setF] = useState<'waiting' | 'posted' | 'needs-attention'>('waiting');
  const rows = posts.flatMap((p) => p.comments.map((c) => ({ p, c }))).filter((x) => x.c.status === f);
  return (
    <Card actions={<Seg options={[{ id: 'waiting', label: 'Đang chờ' }, { id: 'posted', label: 'Đã đăng' }, { id: 'needs-attention', label: 'Cần chú ý' }]} value={f} onChange={setF} />} title="Hàng chờ bình luận">
      {rows.length === 0 ? <Empty>Không có comment ở trạng thái này.</Empty> : <table className="table"><thead><tr><th>Bài</th><th>Kênh</th><th>Bình luận</th><th>Trạng thái</th><th></th></tr></thead><tbody>
        {rows.map(({ p, c }) => <tr key={c.id}><td className="small ellipsis" style={{ maxWidth: 220 }}>{p.text}</td><td>{channelById(p.channelId)?.name}</td><td className="small">{c.text}<div className="muted">{c.delaySec ? `+${c.delaySec}s sau mục trước` : 'Cùng lúc với bài'}{c.at && ` · ${ago(c.at)}`}</div></td><td><StatusBadge s={c.status} /></td>
          <td><div className="row nowrap">{c.url && <a className="small" href={c.url} target="_blank" rel="noreferrer">Link</a>}{c.status !== 'posted' && p.status === 'published' && <button className="btn sm" onClick={() => mutate((d) => { const x = d.posts.find((y) => y.id === p.id)!.comments.find((y) => y.id === c.id)!; x.status = 'posted'; x.at = now(); x.url = `${p.url}#c-${c.id}`; })}>Đăng ngay</button>}{c.status === 'waiting' && <button className="btn sm danger" onClick={() => mutate((d) => { const x = d.posts.find((y) => y.id === p.id)!.comments.find((y) => y.id === c.id)!; x.status = 'cancelled'; })}>Huỷ</button>}</div></td></tr>)}
      </tbody></table>}
    </Card>
  );
}

function SavedCommentLibrary() {
  const saved = useDB((d) => d.savedComments);
  const [n, setN] = useState({ name: '', text: '' });
  return (
    <Card title="Thư viện bình luận mẫu" actions={<span className="small muted">Khối dùng lại, chèn một click; có thể tự gắn làm chữ ký cho từng kênh</span>}>
      <table className="table"><thead><tr><th>Tên</th><th>Nội dung</th><th>Tự gắn cho kênh</th><th></th></tr></thead><tbody>
        {saved.map((s) => <tr key={s.id}><td className="strong">{s.name}</td><td className="small">{s.text}</td>
          <td><div className="row">{CHANNELS.filter((c) => c.followUp).map((c) => <button key={c.id} className={`chip ${s.autoChannels.includes(c.id) ? 'on' : ''}`} style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => mutate((d) => { const x = d.savedComments.find((y) => y.id === s.id)!; x.autoChannels = x.autoChannels.includes(c.id) ? x.autoChannels.filter((y) => y !== c.id) : [...x.autoChannels, c.id]; })}>{c.name}</button>)}</div></td>
          <td><button className="btn sm icon ghost" onClick={() => mutate((d) => { d.savedComments = d.savedComments.filter((x) => x.id !== s.id); })}><Trash2 /></button></td></tr>)}
        <tr><td><Input placeholder="Tên (vd: Contact info)" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></td><td colSpan={2}><Input placeholder="Nội dung" value={n.text} onChange={(e) => setN({ ...n, text: e.target.value })} /></td>
          <td><button className="btn sm primary" disabled={!n.name || !n.text} onClick={() => { mutate((d) => { d.savedComments.push({ id: uid('sc'), ...n, autoChannels: [] }); }); setN({ name: '', text: '' }); }}><Plus /></button></td></tr>
      </tbody></table>
    </Card>
  );
}
