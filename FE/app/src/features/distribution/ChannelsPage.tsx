import { useState } from 'react';
import { ChevronDown, ChevronRight, Copy, ExternalLink, Link2, Plug, Send, ShieldCheck, Unplug } from 'lucide-react';
import { Badge, Card, Field, Input, PageHeader, Select, StatusBadge, copy, toast } from '../../components/ui';
import { mutate, uid, useDB, useProject } from '../../lib/store';
import { CHANNELS, type ChannelDef } from '../../data/catalog';
import type { ChannelConn } from '../../lib/types';

export function ChannelsPage() {
  const project = useProject();
  const conns = useDB((d) => d.channels.filter((c) => c.projectId === project.id));
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'connected' | 'token' | 'oauth'>('all');
  const list = CHANNELS.filter((c) => c.auth !== 'manual').filter((c) => filter === 'all' || (filter === 'connected' ? conns.some((x) => x.channelId === c.id && x.status === 'connected') : c.auth === filter));
  return (
    <div className="page">
      <PageHeader crumb="Phân phối" title="Kênh" sub="Đăng trực tiếp lên Facebook, TikTok, YouTube và Zalo OA. Token lưu trong keychain hệ điều hành — đừng dán token vào prompt."
        actions={<div className="seg">{(['all', 'connected', 'token', 'oauth'] as const).map((f) => <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{{ all: 'Tất cả', connected: 'Đã kết nối', token: 'Webhook/Token', oauth: 'OAuth app' }[f]}</button>)}</div>} />
      <Card>
        {list.map((c) => {
          const conn = conns.find((x) => x.channelId === c.id);
          const status = conn?.status ?? 'not-connected';
          const exp = open === c.id;
          return (
            <div key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="row between" style={{ padding: '12px 4px', cursor: 'pointer' }} onClick={() => setOpen(exp ? null : c.id)}>
                <div className="row nowrap">{exp ? <ChevronDown size={16} /> : <ChevronRight size={16} />}<span className="logo-dot" style={{ background: c.color }}>{c.name[0]}</span><div><div className="strong">{c.name}</div><div className="small muted">{c.auth === 'oauth' ? 'BYO OAuth app · Connect with…' : 'Webhook / static token'}{conn?.account ? ` · ${conn.account}` : ''}</div></div></div>
                <div className="row">{c.followUp && <Badge>Bình luận tiếp</Badge>}{c.analytics && <Badge>Phân tích</Badge>}<Badge>{c.media === 'none' ? 'Text' : c.media === 'video-required' ? 'Cần video' : c.media === 'image-required' ? 'Cần ảnh/video' : c.media === 'media-required' ? 'Cần media' : 'Text + media'}</Badge><StatusBadge s={status} /></div>
              </div>
              {exp && <ChannelForm def={c} conn={conn} projectId={project.id} />}
            </div>
          );
        })}
      </Card>
    </div>
  );
}

function ChannelForm({ def, conn, projectId }: { def: ChannelDef; conn?: ChannelConn; projectId: string }) {
  const [values, setValues] = useState<Record<string, string>>(conn?.values ?? {});
  const upsert = (patch: Partial<ChannelConn>) => mutate((d) => {
    const i = d.channels.findIndex((x) => x.projectId === projectId && x.channelId === def.id);
    if (i >= 0) d.channels[i] = { ...d.channels[i], ...patch };
    else d.channels.push({ id: uid('cc'), projectId, channelId: def.id, values: {}, status: 'saved', ...patch });
  });
  const save = () => { upsert({ values, status: conn?.status === 'connected' ? 'connected' : 'saved' }); toast('Đã lưu cấu hình'); };
  const connect = () => toast('Chưa có tích hợp xác thực kênh', true);
  const test = () => toast('Chưa có tích hợp kiểm tra kênh', true);
  return (
    <div className="grid g2" style={{ padding: '4px 4px 18px 34px' }}>
      <div className="col" style={{ gap: 10 }}>
        {def.redirect && <Field label="Redirect URI (dán vào app của bạn)"><div className="row nowrap"><Input readOnly value={def.redirect} /><button className="btn icon" onClick={() => copy(def.redirect!)}><Copy /></button></div></Field>}
        {def.fields.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.type === 'select' ? <Select value={values[f.key] ?? f.options![0]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} options={f.options!} />
              : f.key === 'headers' || f.key === 'body' ? <textarea className="textarea mono" value={values[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} style={{ minHeight: 60 }} />
              : <Input type={f.secret ? 'password' : 'text'} value={values[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} autoComplete="off" />}
          </Field>
        ))}
        <div className="row">
          <button className="btn" onClick={save}>Lưu</button>
          {def.auth === 'oauth' && <button className="btn primary" onClick={connect}><Link2 />{ `Connect with ${def.name.split(' ')[0]}` }</button>}
          {def.auth === 'token' && def.id === 'x' && <button className="btn primary" onClick={connect}><Link2 />Kết nối</button>}
          <button className="btn" onClick={() => test()}><Plug />Kiểm tra kết nối</button>
          <button className="btn" onClick={() => test()}><Send />Gửi bài thử</button>
          {conn && <button className="btn danger" onClick={() => mutate((d) => { d.channels = d.channels.filter((x) => x.id !== conn.id); })}><Unplug />Ngắt kết nối</button>}
        </div>
        {conn?.status === 'connected' && <div className="small" style={{ color: 'var(--success)' }}><ShieldCheck size={13} /> Connected as {conn.account}{def.auth === 'oauth' ? ' · hiệu lực ~60 ngày' : ''}</div>}
        {conn?.error && <div className="small" style={{ color: 'var(--danger)' }}>{conn.error}</div>}
      </div>
      <div className="card flat col" style={{ background: 'var(--surface-2)', border: 0 }}>
        <div className="strong">Hướng dẫn nhanh — {def.name}</div>
        <ul className="small secondary" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>{def.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <div className="small muted">Giới hạn ký tự: {def.maxChars.toLocaleString()}</div>
        <a className="small" href="#" onClick={(e) => { e.preventDefault(); toast('Mở tài liệu setup chi tiết'); }}><ExternalLink size={12} /> Hướng dẫn kết nối kênh</a>
      </div>
    </div>
  );
}
