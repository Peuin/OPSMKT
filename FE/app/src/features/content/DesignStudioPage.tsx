import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Globe, Save } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, PageHeader, Select, SwitchRow, Tabs, TextArea, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { hasSupabase } from '../../services/supabase';
import { BriefStudio } from './BriefStudio';
import { VideoStudio } from './VideoStudio';
import { useSearchParams } from 'react-router-dom';

const SIZES: Record<string, [number, number]> = { 'OG card 1200×630': [1200, 630], 'Square 1080×1080': [1080, 1080], 'Story 1080×1920': [1080, 1920], 'Banner 1500×500': [1500, 500], 'Feature 1600×900': [1600, 900] };
const TEMPLATES = ['Launch', 'Feature highlight', 'Quote', 'Changelog', 'Stat'];

// Bắt lỗi render trong studio — trang không sập trắng, hiện message thay vì màn trống.
class ErrorBoundary extends Component<{ children: ReactNode }, { err: string }> {
  state = { err: '' };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  render() {
    if (this.state.err) return <Card><Empty>Studio gặp lỗi: {this.state.err}</Empty></Card>;
    return this.props.children;
  }
}

export function DesignStudioPage() {
  const [params, setParams] = useSearchParams();
  const tab: 'image' | 'video' = params.get('tab') === 'video' ? 'video' : 'image';
  const setTab = (t: 'image' | 'video') => setParams((p) => { const n = new URLSearchParams(p); if (t === 'video') n.set('tab', 'video'); else n.delete('tab'); return n; }, { replace: true });
  const project = useProject();
  const dbIds = useDB((d) => d.dbProjectIds);
  const isDb = hasSupabase && (dbIds ?? []).includes(project.id);
  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Thiết kế" />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'image', label: 'Tạo ảnh' }, { id: 'video', label: 'Tạo video' }]} />
      {isDb ? <ErrorBoundary key={`${project.id}-${tab}`}>{tab === 'video' ? <VideoStudio projectId={project.id} /> : <BriefStudio projectId={project.id} />}</ErrorBoundary>
        : <Card><Empty>Dự án này chưa đồng bộ Supabase — chọn một dự án trên DB để tạo nội dung thật.</Empty></Card>}
    </div>
  );
}

export function CreativeBuilder() {
  const project = useProject();
  const style = useDB((d) => d.styles[project.id]);
  const [d, setD] = useState({ template: 'Launch', headline: project.tagline || project.name, sub: project.short.slice(0, 90), bg: '#1d1d1f', fg: '#ffffff', accent: '#ff4a1f', size: 'OG card 1200×630', websiteStyle: false, logo: true });
  const canvas = useRef<HTMLCanvasElement>(null);
  const [w, h] = SIZES[d.size];
  const bg = d.websiteStyle && style ? style.bg : d.bg;
  const fg = d.websiteStyle && style ? style.fg : d.fg;
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const ctx = c.getContext('2d')!; c.width = w; c.height = h;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = d.accent; ctx.beginPath(); ctx.arc(w * 0.88, h * 0.18, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.fill();
    const pad = w * 0.07;
    ctx.fillStyle = fg; ctx.font = `600 ${Math.round(w * 0.022)}px "Be Vietnam Pro", sans-serif`;
    ctx.fillText(`${d.template.toUpperCase()}  ·  ${project.name}`, pad, pad + w * 0.02);
    ctx.font = `800 ${Math.round(w * (h > w ? 0.085 : 0.06))}px "Be Vietnam Pro", sans-serif`;
    wrap(ctx, d.headline, pad, h * (h > w ? 0.4 : 0.45), w - pad * 2, w * (h > w ? 0.1 : 0.07));
    ctx.globalAlpha = 0.75; ctx.font = `400 ${Math.round(w * 0.026)}px "Be Vietnam Pro", sans-serif`;
    wrap(ctx, d.sub, pad, h * 0.8, w - pad * 2, w * 0.034); ctx.globalAlpha = 1;
    if (d.logo) { ctx.fillStyle = d.accent; ctx.fillRect(pad, h - pad - w * 0.01, w * 0.04, w * 0.008); }
  }, [d, w, h, bg, fg, project.name]);
  const save = () => {
    const url = canvas.current!.toDataURL('image/png');
    mutate((x) => { x.assets.unshift({ id: uid('as'), projectId: project.id, name: `${d.template.toLowerCase().replace(/\s/g, '-')}-${w}x${h}.png`, kind: 'image', color: bg, collection: '', sizeKb: Math.round(url.length / 1366), createdAt: now(), source: 'Creative Builder', dims: `${w}×${h}` }); });
    toast('Đã lưu vào Assets');
  };
  return (
    <div className="split">
      <Card title="Bố cục">
        <div className="col" style={{ gap: 12 }}>
          <Field label="Mẫu"><div className="row">{TEMPLATES.map((t) => <button key={t} className={`chip ${d.template === t ? 'on' : ''}`} onClick={() => setD({ ...d, template: t })}>{t}</button>)}</div></Field>
          <Field label="Kích thước"><Select value={d.size} onChange={(e) => setD({ ...d, size: e.target.value })} options={Object.keys(SIZES)} /></Field>
          <Field label="Tiêu đề"><TextArea value={d.headline} onChange={(e) => setD({ ...d, headline: e.target.value })} style={{ minHeight: 60 }} /></Field>
          <Field label="Sub"><TextArea value={d.sub} onChange={(e) => setD({ ...d, sub: e.target.value })} style={{ minHeight: 60 }} /></Field>
          <div className="grid g3">
            <Field label="Nền"><Input type="color" value={d.bg} onChange={(e) => setD({ ...d, bg: e.target.value })} style={{ padding: 2 }} /></Field>
            <Field label="Chữ"><Input type="color" value={d.fg} onChange={(e) => setD({ ...d, fg: e.target.value })} style={{ padding: 2 }} /></Field>
            <Field label="Nhấn"><Input type="color" value={d.accent} onChange={(e) => setD({ ...d, accent: e.target.value })} style={{ padding: 2 }} /></Field>
          </div>
          <SwitchRow label="Phong cách website" hint={style ? 'Dùng màu/font lấy từ website' : 'Chưa capture — xem tab Website style'} on={d.websiteStyle} disabled={!style} onChange={(v) => setD({ ...d, websiteStyle: v })} />
          <SwitchRow label="Nhận diện thương hiệu" on={d.logo} onChange={(v) => setD({ ...d, logo: v })} />
        </div>
      </Card>
      <Card title="Xem trước" actions={<><button className="btn" onClick={() => { const a = document.createElement('a'); a.href = canvas.current!.toDataURL(); a.download = 'design.png'; a.click(); }}><Download />Tải xuống</button><button className="btn primary" onClick={save}><Save />Lưu vào Assets</button></>}>
        <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: 16, display: 'grid', placeItems: 'center' }}>
          <canvas ref={canvas} style={{ maxWidth: '100%', maxHeight: 520, borderRadius: 8, boxShadow: 'var(--shadow-card)' }} />
        </div>
        <p className="small muted" style={{ marginTop: 8 }}>Kiểm tra độ chính xác, chính tả, độ khớp thương hiệu và bố cục trước khi dùng.</p>
      </Card>
    </div>
  );
}
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' '); let line = ''; let yy = y;
  for (const w of words) { const t = line + w + ' '; if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, yy); line = w + ' '; yy += lh; } else line = t; }
  ctx.fillText(line, x, yy);
}

export function WebsiteStyle() {
  const project = useProject();
  const styles = useDB((d) => d.styles);
  const [url, setUrl] = useState(project.url);
  const s = styles[project.id];
  const capture = () => toast('Chưa có tích hợp đọc giao diện website', true);
  return (
    <div className="split">
      <Card title="Lấy phong cách website">
        <div className="col" style={{ gap: 12 }}>
          <Field label="URL" hint="Trang được đọc trong cửa sổ sandbox để lấy màu, font, bo góc"><Input value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
          <button className="btn primary" onClick={capture}><Globe />Đọc giao diện</button>
        </div>
      </Card>
      <Card title="Hệ thống thiết kế">
        {!s ? <Empty>Chưa capture.</Empty> : (
          <div className="col" style={{ gap: 12 }}>
            <div className="row">{[s.bg, s.fg, s.accent].map((c) => <div key={c} className="col" style={{ alignItems: 'center', gap: 4 }}><div style={{ width: 64, height: 64, borderRadius: 14, background: c, border: '1px solid var(--border)' }} /><code>{c}</code></div>)}</div>
            <div className="row"><Badge>Font: {s.font}</Badge><Badge>Radius: {s.radius}</Badge><Badge>Nguồn: {s.url}</Badge></div>
            <p className="small muted">Bật “Website style” trong Creative Builder để áp dụng.</p>
          </div>
        )}
      </Card>
    </div>
  );
}
