import { useMemo, useState } from 'react';
import { Bookmark, Copy, Download, ExternalLink, Pause, Play, Radar, RotateCcw, Sparkles, Trash2, UserPlus, X } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, PageHeader, Select, StatusBadge, SwitchRow, Tabs, TextArea, copy, toast } from '../../components/ui';
import { mutate, uid, useDB, useProject } from '../../lib/store';
import { SIGNAL_SOURCES } from '../../data/catalog';
import type { Signal, SignalSettings } from '../../lib/types';

const DEFAULT: SignalSettings = { listenFor: '', exclude: '', sources: ['Reddit', 'Hacker News', 'Stack Overflow'], otherCommunities: '', minScore: 40, onlyQuestions: true, paused: false, autoCapture: false };

export function SignalifyPage() {
  const project = useProject();
  const settings = useDB((d) => d.signalSettings[project.id]) ?? DEFAULT;
  const [tab, setTab] = useState<'setup' | 'inbox' | 'people'>('inbox');
  return (
    <div className="page">
      <PageHeader crumb="Cộng đồng" title="Signalify" sub="Tìm người đang hỏi đúng thứ bạn bán, chấm điểm ý định 0–100 kèm lý do, và soạn sẵn câu trả lời. Không bao giờ tự đăng — bạn luôn là người gửi."
        actions={<><Badge tone={settings.paused ? 'warning' : 'success'}>{settings.paused ? 'Đang tạm dừng' : 'Đang lắng nghe'}</Badge><button className="btn" onClick={() => mutate((d) => { d.signalSettings[project.id] = { ...settings, paused: !settings.paused }; })}>{settings.paused ? <><Play />Tiếp tục</> : <><Pause />Tạm dừng</>}</button></>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'setup', label: 'Thiết lập' }, { id: 'inbox', label: 'Hộp thư' }, { id: 'people', label: 'Mọi người' }]} />
      {tab === 'setup' && <Setup settings={settings} />}
      {tab === 'inbox' && <InboxView settings={settings} />}
      {tab === 'people' && <People />}
    </div>
  );
}

function Setup({ settings }: { settings: SignalSettings }) {
  const project = useProject();
  const [s, setS] = useState(settings);
  const suggestions = project.competitors.map((c) => `${c} alternative`).filter((l) => !s.listenFor.includes(l));
  return (
    <div className="grid g2">
      <Card title="Lắng nghe">
        <div className="col" style={{ gap: 12 }}>
          <Field label="Theo dõi" hint="Mỗi dòng một cụm từ">
            <TextArea value={s.listenFor} onChange={(e) => setS({ ...s, listenFor: e.target.value })} />
          </Field>
          {suggestions.length > 0 && <div className="row"><span className="small muted">Gợi ý từ đối thủ:</span>{suggestions.map((l) => <button key={l} className="chip" onClick={() => setS({ ...s, listenFor: `${s.listenFor.trim()}\n${l}`.trim() })}>+ {l}</button>)}</div>}
          <Field label="Loại bài có nhắc đến" hint="Mỗi dòng một cụm từ"><TextArea value={s.exclude} onChange={(e) => setS({ ...s, exclude: e.target.value })} style={{ minHeight: 60 }} /></Field>
          <Field label="Điểm ý định tối thiểu"><div className="row nowrap"><input type="range" min={0} max={100} value={s.minScore} onChange={(e) => setS({ ...s, minScore: Number(e.target.value) })} style={{ flex: 1 }} /><span className="strong">{s.minScore}</span></div></Field>
          <SwitchRow label="Chỉ câu hỏi, xin gợi ý và phàn nàn" on={s.onlyQuestions} onChange={(v) => setS({ ...s, onlyQuestions: v })} />
        </div>
      </Card>
      <Card title="Nơi theo dõi">
        {SIGNAL_SOURCES.map((src) => <SwitchRow key={src} label={src} on={s.sources.includes(src)} onChange={(v) => setS({ ...s, sources: v ? [...s.sources, src] : s.sources.filter((x) => x !== src) })} />)}
        <Field label="Cộng đồng khác" hint="Mỗi dòng một domain"><TextArea value={s.otherCommunities} onChange={(e) => setS({ ...s, otherCommunities: e.target.value })} style={{ minHeight: 60 }} placeholder="community.example.com" /></Field>
      </Card>
      <Card title="Tiện ích trình duyệt">
        <div className="col" style={{ gap: 10 }}>
          <div className="row"><span className="dot warning" /><span className="strong">Chưa kết nối tiện ích</span></div>
          <p className="small secondary">Extension tìm thêm trên Reddit, X, LinkedIn, Quora trong tab nền bằng tài khoản bạn đã đăng nhập, và báo khi có tín hiệu ý định cao.</p>
          <div className="row"><button className="btn" onClick={() => toast('Đã xuất thư mục extension')}><Download />Xuất thư mục tiện ích</button></div>
          <SwitchRow label="Tự ghi lại khi tôi duyệt web" hint="Lưu bài khớp trên các site đã bật" on={s.autoCapture} onChange={(v) => setS({ ...s, autoCapture: v })} />
        </div>
      </Card>
      <div className="row" style={{ alignSelf: 'end', justifyContent: 'flex-end' }}><button className="btn primary" onClick={() => { mutate((d) => { d.signalSettings[project.id] = s; }); toast('Đã lưu Listening Settings'); }}>Lưu cài đặt theo dõi</button></div>
    </div>
  );
}

function InboxView({ settings }: { settings: SignalSettings }) {
  const project = useProject();
  const all = useDB((d) => d.signals.filter((s) => s.projectId === project.id));
  const [f, setF] = useState<'open' | 'saved' | 'replied' | 'dismissed' | 'all'>('open');
  const [q, setQ] = useState('');
  const [plat, setPlat] = useState('');
  const [minScore, setMin] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const list = useMemo(() => all.filter((s) => (f === 'all' || s.status === f) && (!plat || s.platform === plat) && s.score >= minScore && (!q || `${s.title} ${s.author} ${s.community}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.score - a.score), [all, f, plat, minScore, q]);
  const cur = all.find((s) => s.id === sel) ?? list[0];
  const scan = () => settings.paused ? toast('Đang tạm dừng lắng nghe', true) : toast('Chưa có tích hợp nguồn dữ liệu cộng đồng', true);
  const setStatus = (id: string, status: Signal['status']) => mutate((d) => { d.signals.find((x) => x.id === id)!.status = status; });
  return (
    <>
      <Card>
        <div className="row between">
          <div className="row">
            {(['open', 'saved', 'replied', 'dismissed', 'all'] as const).map((k) => <button key={k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{{ open: 'Open', saved: 'Saved', replied: 'Replied', dismissed: 'Dismissed', all: 'All' }[k]} ({k === 'all' ? all.length : all.filter((s) => s.status === k).length})</button>)}
          </div>
          <button className="btn primary" onClick={scan}><Radar />Quét ngay</button>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <Input placeholder="Tìm bài, tác giả, cộng đồng…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} />
          <Select value={plat} onChange={(e) => setPlat(e.target.value)} options={[{ value: '', label: 'Mọi nền tảng' }, ...SIGNAL_SOURCES]} style={{ width: 170 }} />
          <Select value={String(minScore)} onChange={(e) => setMin(Number(e.target.value))} options={[{ value: '0', label: 'Mọi điểm' }, { value: '60', label: 'Score ≥ 60' }, { value: '80', label: 'Score ≥ 80 (nóng)' }]} style={{ width: 170 }} />
        </div>
      </Card>
      {list.length === 0 ? <Card><Empty icon={<Radar />}>Không có signal. Bấm Scan Now.</Empty></Card> : (
        <div className="split" style={{ gridTemplateColumns: '420px 1fr' }}>
          <Card>
            <div className="col" style={{ gap: 4, maxHeight: 640, overflow: 'auto' }}>
              {list.map((s) => (
                <div key={s.id} className={`list-item ${cur?.id === s.id ? 'active' : ''}`} onClick={() => setSel(s.id)}>
                  <span className={`score ${s.score >= 80 ? 'hot' : s.score >= 60 ? 'warm' : ''}`}>{s.score}</span>
                  <div className="grow" style={{ minWidth: 0 }}><div className="small muted">{s.platform} · {s.community} · {s.ageHours}h</div><div className="strong" style={{ fontSize: 13 }}>{s.title}</div></div>
                </div>
              ))}
            </div>
          </Card>
          {cur && <Inspector key={cur.id} s={cur} setStatus={setStatus} />}
        </div>
      )}
    </>
  );
}

function Inspector({ s, setStatus }: { s: Signal; setStatus: (id: string, st: Signal['status']) => void }) {
  const project = useProject();
  const [angle, setAngle] = useState(s.angle);
  const [draft, setDraft] = useState(s.draft);
  const save = (patch: Partial<Signal>) => mutate((d) => { Object.assign(d.signals.find((x) => x.id === s.id)!, patch); });
  const words = draft.split(/\s+/).filter(Boolean).length;
  return (
    <Card>
      <div className="col" style={{ gap: 12 }}>
        <div className="row between"><div className="small muted">{s.platform} · {s.community} · {s.author} · {s.ageHours} giờ trước · {s.replies} trả lời · {s.upvotes} upvote</div><StatusBadge s={s.status} /></div>
        <h2>{s.title}</h2>
        <p style={{ whiteSpace: 'pre-wrap' }} className="secondary">{s.body}</p>
        <div className="card flat" style={{ padding: 12 }}>
          <div className="row between"><span className="strong">Vì sao có điểm này</span><span className={`score ${s.score >= 80 ? 'hot' : s.score >= 60 ? 'warm' : ''}`}>{s.score}</span></div>
          <div className="row" style={{ marginTop: 8 }}>{s.reasons.map((r) => <Badge key={r}>{r}</Badge>)}</div>
        </div>
        <Field label="Góc tiếp cận" hint="Góc trả lời bạn muốn nhấn"><Input value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="Ví dụ: chia sẻ quy trình thật của team mình" /></Field>
        <div className="row"><button className="btn" onClick={() => toast('Chưa có tích hợp soạn phản hồi AI', true)}><Sparkles />Soạn bằng AI</button>
          <span className="small muted">Trả lời câu hỏi trước · nhắc sản phẩm tối đa 1 lần · công khai liên quan · 60–170 từ{s.platform === 'X' ? ' (<270 ký tự trên X)' : ''}</span></div>
        <TextArea value={draft} onChange={(e) => setDraft(e.target.value)} style={{ minHeight: 140 }} placeholder="Bản nháp trả lời…" />
        <div className="small muted">{words} từ · {draft.length} ký tự</div>
        <div className="row">
          <button className="btn primary" disabled={!draft} onClick={() => { void copy(draft, 'Đã copy — dán vào thread'); window.open(s.url, '_blank'); }}><Copy />Sao chép & mở thread</button>
          <button className="btn" onClick={() => { save({ draft, angle }); toast('Đã lưu nháp'); }}>Lưu nháp</button>
          <button className="btn" onClick={() => setStatus(s.id, 'replied')}>Đánh dấu đã trả lời</button>
          <a className="btn" href={s.url} target="_blank" rel="noreferrer"><ExternalLink />Mở thread</a>
        </div>
        <hr style={{ margin: 0 }} />
        <div className="row">
          {s.status !== 'saved' && <button className="btn sm" onClick={() => setStatus(s.id, 'saved')}><Bookmark />Lưu</button>}
          {s.status !== 'dismissed' ? <button className="btn sm" onClick={() => setStatus(s.id, 'dismissed')}><X />Bỏ qua</button> : <button className="btn sm" onClick={() => setStatus(s.id, 'open')}><RotateCcw />Khôi phục</button>}
          {s.status === 'replied' && <button className="btn sm" onClick={() => setStatus(s.id, 'open')}><RotateCcw />Mở lại</button>}
          <button className="btn sm" onClick={() => { mutate((d) => { d.people.push({ id: uid('pp'), projectId: project.id, name: s.author, platform: s.platform, context: s.title, status: 'shortlisted', draft: '' }); }); toast('Đã thêm vào People'); }}><UserPlus />Shortlist tác giả</button>
          <button className="btn sm danger" onClick={() => { if (confirm('Xoá signal này?')) mutate((d) => { d.signals = d.signals.filter((x) => x.id !== s.id); }); }}><Trash2 /></button>
        </div>
      </div>
    </Card>
  );
}

function People() {
  const project = useProject();
  const people = useDB((d) => d.people.filter((p) => p.projectId === project.id));
  const [f, setF] = useState('');
  const list = people.filter((p) => !f || p.status === f);
  return (
    <Card actions={<Select value={f} onChange={(e) => setF(e.target.value)} options={[{ value: '', label: 'Mọi trạng thái' }, 'new', 'shortlisted', 'contacted']} style={{ width: 170 }} />} title="Mọi người">
      {list.length === 0 ? <Empty>Shortlist tác giả từ Inbox để soạn outreach.</Empty> : <table className="table"><thead><tr><th>Người</th><th>Ngữ cảnh</th><th>Trạng thái</th><th>Tiếp cận</th><th></th></tr></thead><tbody>
        {list.map((p) => <tr key={p.id}><td className="strong">{p.name}<div className="small muted">{p.platform}</div></td><td className="small" style={{ maxWidth: 260 }}>{p.context}</td><td><StatusBadge s={p.status} /></td>
          <td style={{ minWidth: 280 }}><textarea className="textarea" style={{ minHeight: 60 }} value={p.draft} onChange={(e) => mutate((d) => { d.people.find((x) => x.id === p.id)!.draft = e.target.value; })} /></td>
          <td><div className="col"><button className="btn sm" onClick={() => toast('Chưa có tích hợp soạn phản hồi AI', true)}><Sparkles />Soạn nháp bằng AI</button>
            <button className="btn sm" disabled={!p.draft} onClick={() => { void copy(p.draft); mutate((d) => { d.people.find((x) => x.id === p.id)!.status = 'contacted'; }); }}><Copy />Sao chép & đánh dấu đã liên hệ</button></div></td></tr>)}
      </tbody></table>}
    </Card>
  );
}
