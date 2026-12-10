import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';
import { Badge, Field, Input, Modal, Seg, Select, TextArea, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { channelById, CHANNELS } from '../../data/catalog';
import { makePost, publishPost, validateFor } from '../../lib/publish';
import type { FollowComment } from '../../lib/types';

const DELAYS = [{ v: 0, l: 'Cùng lúc với bài' }, { v: 30, l: '30 giây sau' }, { v: 300, l: '5 phút sau' }, { v: 3600, l: '1 giờ sau' }, { v: 86400, l: '1 ngày sau' }];

export function PostComposer({ onClose, text: initText = '', pieceId, mediaIds: initMedia = [], preselect = [], mode: initMode = 'now', at: initAt }: { onClose: () => void; text?: string; pieceId?: string; mediaIds?: string[]; preselect?: string[]; mode?: 'now' | 'schedule'; at?: string }) {
  const project = useProject();
  const { conns, assets, saved } = useDB((d) => ({ conns: d.channels.filter((c) => c.projectId === project.id), assets: d.assets.filter((a) => a.projectId === project.id), saved: d.savedComments }));
  const connected = conns.filter((c) => c.status === 'connected' && channelById(c.channelId));
  const [mode, setMode] = useState<'now' | 'schedule'>(initMode);
  const [sel, setSel] = useState<string[]>(preselect.filter((p) => connected.some((c) => c.channelId === p)));
  const [text, setText] = useState(initText);
  const [over, setOver] = useState<Record<string, string>>({});
  const [media, setMedia] = useState<string[]>(initMedia);
  const [at, setAt] = useState(initAt ?? new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [showAccounts, setShowAccounts] = useState(false);
  const [comments, setComments] = useState<FollowComment[]>(() => saved.filter((s) => s.autoChannels.some((c) => preselect.includes(c))).map((s) => ({ id: uid('fc'), text: s.text, delaySec: 0, status: 'waiting' })));
  const mediaAssets = assets.filter((a) => media.includes(a.id));
  const checks = useMemo(() => Object.fromEntries(sel.map((c) => [c, validateFor(c, over[c] ?? text, mediaAssets)])), [sel, over, text, mediaAssets]);
  const fuChannels = sel.filter((c) => channelById(c)?.followUp);
  const strictest = Math.min(...fuChannels.map((c) => channelById(c)!.maxChars), 100000);
  const valid = sel.filter((c) => checks[c]?.ok);

  const submit = () => {
    if (!valid.length) return toast('Không có kênh hợp lệ', true);
    const when = mode === 'now' ? now() : new Date(at).toISOString();
    const ids: string[] = [];
    mutate((d) => {
      valid.forEach((c) => {
        const p = makePost({ projectId: project.id, pieceId, channelId: c, text: over[c] ?? text, at: when, mediaIds: media, source: 'manual', comments: channelById(c)?.followUp ? comments.map((x) => ({ ...x, id: uid('fc') })) : [] });
        d.posts.push(p); ids.push(p.id);
      });
      if (pieceId && mode === 'schedule') { const pc = d.pieces.find((x) => x.id === pieceId); if (pc) pc.status = 'scheduled'; }
    });
    if (mode === 'now') ids.forEach((id) => void publishPost(id));
    toast(mode === 'now' ? `Đang đăng lên ${valid.length} kênh` : `Đã lên lịch ${valid.length} bài`);
    if (sel.length > valid.length) toast(`${sel.length - valid.length} kênh bị bỏ qua do không hợp lệ`, true);
    onClose();
  };
  const saveDraft = () => {
    mutate((d) => { d.drafts.unshift({ id: uid('dr'), projectId: project.id, kind: 'schedule', title: text.slice(0, 50) || '(trống)', data: { text, sel, media, at, comments }, updatedAt: now() }); });
    toast('Đã lưu nháp'); onClose();
  };

  return (
    <Modal lg title={mode === 'now' ? 'Post Now' : 'Schedule'} onClose={onClose} footer={<><button className="btn" onClick={saveDraft}>Lưu nháp</button><button className="btn primary" onClick={submit} disabled={!valid.length}>{mode === 'now' ? `Đăng ngay (${valid.length})` : `Lên lịch (${valid.length})`}</button></>}>
      <div className="row between"><Seg options={[{ id: 'now', label: 'Đăng ngay' }, { id: 'schedule', label: 'Lên lịch' }]} value={mode} onChange={setMode} />
        {mode === 'schedule' && <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} style={{ width: 230 }} />}
        <label className="check"><input type="checkbox" checked={showAccounts} onChange={(e) => setShowAccounts(e.target.checked)} />Hiện tài khoản</label>
      </div>
      <Field label="Kênh">
        {connected.length === 0 ? <p className="small muted">Chưa có kênh nào kết nối. <Link to="/app/distribution/channels">Mở Channels</Link></p> : (
          <div className="row">{connected.map((c) => { const def = channelById(c.channelId)!; const on = sel.includes(c.channelId); return (
            <button key={c.id} className={`chip ${on ? 'on' : ''}`} onClick={() => setSel(on ? sel.filter((x) => x !== c.channelId) : [...sel, c.channelId])}>{def.name}{showAccounts && <span className="small" style={{ opacity: 0.7 }}>· {c.account}</span>}</button>
          ); })}</div>
        )}
      </Field>
      <Field label="Nội dung" hint={`${text.length} ký tự`}><TextArea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 130 }} /></Field>
      <Field label="Media">
        <div className="row">
          {assets.filter((a) => a.kind !== 'document').map((a) => <button key={a.id} className={`chip ${media.includes(a.id) ? 'on' : ''}`} onClick={() => setMedia(media.includes(a.id) ? media.filter((x) => x !== a.id) : [...media, a.id])}>{a.kind === 'video' ? '🎬' : '🖼'} {a.name}</button>)}
          {!assets.length && <span className="small muted">Chưa có asset</span>}
        </div>
      </Field>
      {sel.length > 0 && (
        <div className="col">
          <div className="label">Kiểm tra trước khi đăng & override theo kênh</div>
          {sel.map((c) => { const ck = checks[c]; const def = channelById(c)!; return (
            <details key={c} className="card flat" style={{ padding: 10 }}>
              <summary className="row between" style={{ cursor: 'pointer' }}>
                <span className="strong">{def.name}</span>
                <span className="row">{ck?.shortened && <Badge tone="warning">Sẽ rút gọn</Badge>}{ck?.ok ? <Badge tone="success">Hợp lệ</Badge> : <Badge tone="danger">{ck?.problems.join(' · ')}</Badge>}<span className="small muted">{(over[c] ?? text).length}/{def.maxChars}</span></span>
              </summary>
              <TextArea style={{ marginTop: 8 }} placeholder="Override nội dung cho kênh này (để trống = dùng nội dung chung)" value={over[c] ?? ''} onChange={(e) => setOver({ ...over, [c]: e.target.value })} />
            </details>
          ); })}
        </div>
      )}
      <div className="col">
        <div className="row between"><div className="label">Bình luận tiếp theo</div>
          <div className="row">
            <Select value="" onChange={(e) => { const s = saved.find((x) => x.id === e.target.value); if (s) setComments([...comments, { id: uid('fc'), text: s.text, delaySec: 0, status: 'waiting' }]); }} options={[{ value: '', label: 'Chèn từ thư viện…' }, ...saved.map((s) => ({ value: s.id, label: s.name }))]} style={{ width: 200 }} />
            <button className="btn sm" onClick={() => setComments([...comments, { id: uid('fc'), text: '', delaySec: 0, status: 'waiting' }])}><Plus />Thêm</button>
          </div>
        </div>
        {fuChannels.length < sel.length && sel.length > 0 && <p className="small muted">Không hỗ trợ follow-up: {sel.filter((c) => !fuChannels.includes(c)).map((c) => channelById(c)?.name).join(', ')}</p>}
        {sel.includes('x') && comments.some((c) => /https?:\/\//.test(c.text)) && <p className="small" style={{ color: 'var(--warning-text)' }}><AlertTriangle size={13} /> X tính phí cao hơn cho bài có link.</p>}
        {comments.map((c, i) => (
          <div key={c.id} className="row nowrap">
            <Input value={c.text} onChange={(e) => setComments(comments.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))} placeholder={`Comment ${i + 1}`} />
            <Select value={String(c.delaySec)} onChange={(e) => setComments(comments.map((x) => (x.id === c.id ? { ...x, delaySec: Number(e.target.value) } : x)))} options={DELAYS.map((d) => ({ value: String(d.v), label: i === 0 ? d.l : d.l.replace('Cùng lúc với bài', 'Ngay sau comment trước') }))} style={{ width: 200 }} />
            <span className={`small ${c.text.length > strictest ? '' : 'muted'}`} style={{ color: c.text.length > strictest ? 'var(--danger)' : undefined }}>{c.text.length}/{strictest}</span>
            <button className="btn sm icon ghost" onClick={() => setComments(comments.filter((x) => x.id !== c.id))}><Trash2 /></button>
          </div>
        ))}
      </div>
      <p className="small muted">Lịch đăng là best-effort, local-first: app phải đang mở và có mạng tại thời điểm hẹn. {CHANNELS.length} kênh hỗ trợ đăng trực tiếp.</p>
    </Modal>
  );
}
