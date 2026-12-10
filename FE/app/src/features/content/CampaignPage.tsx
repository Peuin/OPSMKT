import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarPlus, Check, Copy, Download, Plus, Recycle, RefreshCw, Send, Trash2, Video } from 'lucide-react';
import { Badge, Card, Field, Modal, PageHeader, Select, StatusBadge, TextArea, copy, fmtDT, toast } from '../../components/ui';
import { getDB, mutate, now, pieceText, uid, useDB, useProject } from '../../lib/store';
import { AI_CLIS, CAMPAIGN_CHANNELS, LANGUAGES, PIECE_LABEL, pieceToChannel } from '../../data/catalog';
import { generatePiece } from '../../lib/ai';
import { PostComposer } from '../distribution/PostComposer';
import type { Asset, OutputFormat, Piece } from '../../lib/types';

const VIDEO_TYPES = ['youtube-short', 'tiktok'];

export function CampaignPage() {
  const { id } = useParams();
  const project = useProject();
  const nav = useNavigate();
  const campaign = useDB((d) => d.campaigns.find((c) => c.id === id));
  const pieces = useDB((d) => d.pieces.filter((p) => p.campaignId === id));
  const assets = useDB((d) => d.assets);
  const [sel, setSel] = useState<string | undefined>(pieces[0]?.id);
  const [addOpen, setAddOpen] = useState(false);
  if (!campaign) return <div className="page"><PageHeader title="Không tìm thấy campaign" /></div>;
  const piece = pieces.find((p) => p.id === sel) ?? pieces[0];
  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung · Chiến dịch" title={campaign.title} sub={<>{campaign.source === 'repurpose' ? `Repurpose từ ${campaign.repurposeFrom}` : `Nguồn: ${campaign.source}`} · {fmtDT(campaign.createdAt)} · {pieces.length} piece</>}
        actions={<>
          <button className="btn" onClick={() => setAddOpen(true)}><Plus />Thêm kênh</button>
          <button className="btn" onClick={() => { mutate((d) => d.pieces.forEach((p) => { if (p.campaignId === id && p.status === 'draft') p.status = 'approved'; })); toast('Đã duyệt mọi draft'); }}><Check />Approve tất cả</button>
          <button className="btn danger" onClick={() => { if (confirm('Xoá campaign và mọi piece? Không thể hoàn tác.')) { mutate((d) => { d.campaigns = d.campaigns.filter((c) => c.id !== id); d.pieces = d.pieces.filter((p) => p.campaignId !== id); }); nav('/app/content/library'); } }}><Trash2 /></button>
        </>} />
      <div className="split">
        <Card>
          <div className="col" style={{ gap: 4 }}>
            {pieces.map((p) => (
              <div key={p.id} className={`list-item ${piece?.id === p.id ? 'active' : ''}`} onClick={() => setSel(p.id)}>
                <div className="grow"><div className="row between nowrap"><span className="strong">{PIECE_LABEL[p.type] ?? p.type}</span><StatusBadge s={p.status} /></div>
                  <div className="small muted">{p.language} · {p.format} · v{p.current + 1}/{p.versions.length}{p.pipeline && ' · Pipeline'}</div>
                  <div className="small secondary ellipsis">{pieceText(p).slice(0, 80)}</div></div>
              </div>
            ))}
          </div>
          <hr />
          <div className="small muted">Brief</div>
          <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{campaign.brief}</p>
        </Card>
        {piece ? <PieceEditor key={piece.id} piece={piece} projectName={project.name} assets={assets} /> : <Card><p className="muted">Không có piece.</p></Card>}
      </div>
      {addOpen && <AddChannelModal campaignId={campaign.id} brief={campaign.brief} existing={pieces.map((p) => p.type)} onClose={() => setAddOpen(false)} />}
    </div>
  );
}

function PieceEditor({ piece, assets }: { piece: Piece; projectName: string; assets: Asset[] }) {
  const project = useProject();
  const nav = useNavigate();
  const [text, setText] = useState(pieceText(piece));
  const [adjust, setAdjust] = useState('');
  const [rewriteAi, setRewriteAi] = useState('Auto');
  const [regen, setRegen] = useState<{ logs: string[]; live: string } | null>(null);
  const [post, setPost] = useState<null | 'now' | 'schedule'>(null);
  const dirty = text !== pieceText(piece);
  useEffect(() => { setText(pieceText(piece)); }, [piece.current, piece]);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => mutate((d) => { const p = d.pieces.find((x) => x.id === piece.id)!; p.versions[p.current].text = text; }), 600);
    return () => clearTimeout(t);
  }, [text, dirty, piece.id]);

  const approve = () => mutate((d) => {
    const p = d.pieces.find((x) => x.id === piece.id)!; p.versions[p.current].text = text;
    p.status = p.status === 'approved' ? 'draft' : 'approved';
  });
  const rewrite = async (guided: boolean) => {
    const ts = () => new Date().toLocaleTimeString();
    setRegen({ logs: [`[${ts()}] Bắt đầu ${guided ? 'rewrite có hướng dẫn' : 'bản biến thể mới'} bằng ${rewriteAi === 'Auto' ? 'Auto' : AI_CLIS.find((c) => c.id === rewriteAi)?.name}`], live: '' });
    const campaign = getDB().campaigns.find((c) => c.id === piece.campaignId);
    const out = await generatePiece({ project, brief: campaign?.brief ?? text, type: piece.type, language: piece.language, format: piece.format, adjust: guided ? adjust : undefined }).catch((error: unknown) => { toast(String(error), true); setRegen(null); return null; });
    if (out === null) return;
    for (let i = 0; i <= out.length; i += Math.ceil(out.length / 12)) { setRegen((r) => r && { ...r, live: out.slice(0, i) }); await new Promise((r) => setTimeout(r, 40)); }
    setRegen((r) => r && { logs: [...r.logs, `[${ts()}] ✓ Xong — lưu thành phiên bản mới`], live: out });
    mutate((d) => { const p = d.pieces.find((x) => x.id === piece.id)!; p.versions.push({ text: out, at: now(), note: guided ? adjust : 'Fresh variation', ai: rewriteAi }); p.current = p.versions.length - 1; if (p.status === 'approved') p.status = 'draft'; });
    setAdjust('');
  };
  const renderVideo = () => toast('Chưa có tích hợp render video', true);
  const media = assets.filter((a) => piece.mediaIds.includes(a.id));
  const video = media.find((m) => m.kind === 'video');
  return (
    <div className="col" style={{ gap: 14 }}>
      <Card title={<span className="row">{PIECE_LABEL[piece.type]} <StatusBadge s={piece.status} /></span>} actions={<>
        <Select value={String(piece.current)} onChange={(e) => mutate((d) => { d.pieces.find((x) => x.id === piece.id)!.current = Number(e.target.value); })} options={piece.versions.map((v, i) => ({ value: String(i), label: i === 0 ? 'Original' : i === piece.versions.length - 1 ? `Latest (v${i + 1}) · ${v.note.slice(0, 20)}` : `v${i + 1} · ${v.note.slice(0, 20)}` }))} style={{ width: 230 }} />
        <button className="btn sm icon" title="Sao chép" onClick={() => copy(text)}><Copy /></button>
      </>}>
        <TextArea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 280, fontFamily: piece.format === 'Plain text' ? undefined : 'ui-monospace, monospace', fontSize: 13 }} />
        <div className="row between" style={{ marginTop: 10 }}>
          <div className="row small muted">{text.split(/\s+/).filter(Boolean).length} từ · {text.length} ký tự · {piece.language} ·
            <Select value={piece.format} onChange={(e) => mutate((d) => { d.pieces.find((x) => x.id === piece.id)!.format = e.target.value as OutputFormat; })} options={['Plain text', 'Markdown', 'HTML']} style={{ width: 120, height: 28, padding: '2px 8px' }} />
            {dirty && <Badge>Đang lưu…</Badge>}
          </div>
          <div className="row">
            <button className={`btn ${piece.status === 'approved' ? '' : 'primary'}`} onClick={approve}><Check />{piece.status === 'approved' ? 'Approved' : 'Approve'}</button>
            {piece.type === 'reddit' ? <button className="btn" onClick={() => { copy(text); window.open('https://www.reddit.com/submit', '_blank'); }}>Copy & mở Reddit</button> : <>
              <button className="btn" onClick={() => setPost('schedule')}><CalendarPlus />Lên lịch</button>
              <button className="btn" onClick={() => setPost('now')}><Send />Đăng ngay</button>
            </>}
          </div>
        </div>
      </Card>
      <Card title="Viết lại" actions={<Select value={rewriteAi} onChange={(e) => setRewriteAi(e.target.value)} options={[{ value: 'Auto', label: 'AI: Auto' }, ...AI_CLIS.map((c) => ({ value: c.id, label: c.name }))]} style={{ width: 170 }} />}>
        <div className="row nowrap">
          <input className="input" placeholder='Hướng dẫn, ví dụ: "ngắn hơn, bỏ ví dụ thứ hai"' value={adjust} onChange={(e) => setAdjust(e.target.value)} />
          <button className="btn" disabled={!adjust || !!regen && !regen.logs.at(-1)?.includes('✓')} onClick={() => rewrite(true)}>Viết lại</button>
          <button className="btn" onClick={() => rewrite(false)}><RefreshCw />Tạo lại</button>
        </div>
        {regen && <div className="grid g2" style={{ marginTop: 10 }}><div className="log">{regen.logs.map((l, i) => <div key={i}>{l}</div>)}</div><pre style={{ maxHeight: 220 }}>{regen.live || '…'}</pre></div>}
        <p className="small muted" style={{ marginTop: 8 }}>Mỗi lần viết lại được lưu cạnh bản gốc — không mất gì.</p>
      </Card>
      <Card title="Media">
        <div className="row">
          {media.map((m) => <Badge key={m.id}>{m.kind === 'video' ? '🎬' : '🖼'} {m.name}</Badge>)}
          {!media.length && <span className="small muted">Chưa có media</span>}
          {VIDEO_TYPES.includes(piece.type) && !video && <button className="btn sm" onClick={renderVideo}><Video />Render MP4</button>}
          {video && <button className="btn sm" onClick={() => toast('Tệp video chưa có sẵn', true)}><Download />Tải xuống</button>}
          <button className="btn sm" onClick={() => nav('/app/content/new', { state: { repurposeText: text, from: pieceToChannel(piece.type) } })}><Recycle />Tái sử dụng</button>
        </div>
      </Card>
      {post && <PostComposer mode={post} onClose={() => setPost(null)} text={text} pieceId={piece.id} mediaIds={piece.mediaIds} preselect={[pieceToChannel(piece.type)]} />}
    </div>
  );
}

function AddChannelModal({ campaignId, brief, existing, onClose }: { campaignId: string; brief: string; existing: string[]; onClose: () => void }) {
  const project = useProject();
  const [type, setType] = useState(CAMPAIGN_CHANNELS.find((t) => !existing.includes(t)) ?? CAMPAIGN_CHANNELS[0]);
  const [lang, setLang] = useState('English');
  const [format, setFormat] = useState<OutputFormat>('Plain text');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const text = await generatePiece({ project, brief, type, language: lang, format }).catch((error: unknown) => { toast(String(error), true); setBusy(false); return null; });
    if (text === null) return;
    mutate((d) => { d.pieces.push({ id: uid('pc'), campaignId, projectId: project.id, type, language: lang, format, status: 'draft', versions: [{ text, at: now(), note: 'Original', ai: 'Auto' }], current: 0, mediaIds: [], createdAt: now() }); });
    toast('Đã thêm kênh'); onClose();
  };
  return (
    <Modal title="Thêm kênh vào campaign" onClose={onClose} footer={<button className="btn primary" disabled={busy} onClick={add}>{busy ? 'Đang viết…' : 'Generate'}</button>}>
      <Field label="Kênh"><Select value={type} onChange={(e) => setType(e.target.value)} options={CAMPAIGN_CHANNELS.map((v) => ({ value: v, label: `${PIECE_LABEL[v]}${existing.includes(v) ? ' (đã có)' : ''}` }))} /></Field>
      <div className="grid g2"><Field label="Ngôn ngữ"><Select value={lang} onChange={(e) => setLang(e.target.value)} options={LANGUAGES} /></Field><Field label="Định dạng đầu ra"><Select value={format} onChange={(e) => setFormat(e.target.value as OutputFormat)} options={['Plain text', 'Markdown', 'HTML']} /></Field></div>
    </Modal>
  );
}
