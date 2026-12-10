import { useRef, useState } from 'react';
import { Download, FileText, FolderPlus, Trash2, Upload, Video } from 'lucide-react';
import { Badge, Card, Empty, PageHeader, Select, fmtDate, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { PIECE_LABEL } from '../../data/catalog';

import { hasSupabase } from '../../services/supabase';
import { CloudVideosPage } from './CloudVideosPage';
import { CloudAssetsPage } from './CloudAssetsPage';

export function AssetsPage() {
  const project = useProject();
  return hasSupabase ? <CloudAssetsPage key={project.id} projectId={project.id} /> : <LocalAssetsPage />;
}

function LocalAssetsPage() {
  const project = useProject();
  const { assets, collections } = useDB((d) => ({ assets: d.assets.filter((a) => a.projectId === project.id), collections: d.collections }));
  const [kind, setKind] = useState('');
  const [col, setCol] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const list = assets.filter((a) => (!kind || a.kind === kind) && (!col || a.collection === col));
  const onFiles = (files: FileList | null) => {
    if (!files) return;
    mutate((d) => { [...files].forEach((f) => d.assets.unshift({ id: uid('as'), projectId: project.id, name: f.name, kind: f.type.startsWith('image') ? 'image' : f.type.startsWith('video') ? 'video' : 'document', color: '#6e6e73', collection: col, sizeKb: Math.round(f.size / 1024), createdAt: now(), source: 'Upload' })); });
    toast(`Đã thêm ${files.length} file`);
  };
  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Tài nguyên" sub="Thư viện cục bộ cho ảnh, video, tài liệu và file sáng tạo được sinh ra — theo project. Đặt tên mô tả; tách asset đã duyệt khỏi bản thử."
        actions={<><button className="btn" onClick={() => { const n = prompt('Tên collection'); if (n) mutate((d) => { if (!d.collections.includes(n)) d.collections.push(n); }); }}><FolderPlus />Bộ sưu tập</button><button className="btn primary" onClick={() => file.current?.click()}><Upload />Tải lên</button><input ref={file} type="file" multiple hidden onChange={(e) => onFiles(e.target.files)} /></>} />
      <Card>
        <div className="row between">
          <div className="row">
            <Select value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: '', label: 'Mọi loại' }, 'image', 'video', 'document']} style={{ width: 150 }} />
            <div className="row">{['', ...collections].map((c) => <button key={c} className={`chip ${col === c ? 'on' : ''}`} onClick={() => setCol(c)}>{c || 'Tất cả'}</button>)}</div>
          </div>
          {sel.length > 0 && <div className="row">
            <Select value="" onChange={(e) => { mutate((d) => d.assets.forEach((a) => { if (sel.includes(a.id)) a.collection = e.target.value; })); setSel([]); }} options={[{ value: '', label: 'Chuyển vào collection…' }, ...collections]} style={{ width: 200 }} />
            <button className="btn danger" onClick={() => { if (confirm(`Xoá ${sel.length} asset?`)) { mutate((d) => { d.assets = d.assets.filter((a) => !sel.includes(a.id)); }); setSel([]); } }}><Trash2 />Xoá</button>
          </div>}
        </div>
      </Card>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
        {list.length === 0 ? <Card><Empty>Kéo thả file vào đây hoặc bấm Upload.</Empty></Card> : (
          <div className="asset-grid">
            {list.map((a) => (
              <div key={a.id} className="card" style={{ padding: 10, outline: sel.includes(a.id) ? '2px solid var(--action)' : undefined }} onClick={() => setSel(sel.includes(a.id) ? sel.filter((x) => x !== a.id) : [...sel, a.id])}>
                <div className="thumb" style={{ background: a.kind === 'document' ? 'var(--surface-2)' : `linear-gradient(135deg, ${a.color}, #1d1d1f)`, color: a.kind === 'document' ? 'var(--text-muted)' : '#fff' }}>
                  {a.kind === 'video' ? <Video /> : a.kind === 'document' ? <FileText /> : a.dims ?? 'IMG'}
                </div>
                <div className="strong small ellipsis" style={{ marginTop: 8 }}>{a.name}</div>
                <div className="row between small muted"><span>{a.sizeKb > 1024 ? `${(a.sizeKb / 1024).toFixed(1)} MB` : `${a.sizeKb} KB`} · {fmtDate(a.createdAt)}</span>
                  <button className="btn sm icon ghost" title="Tải xuống" onClick={(e) => { e.stopPropagation(); toast('Tệp chưa có sẵn', true); }}><Download /></button></div>
                <div className="row" style={{ gap: 4 }}><Badge>{a.source}</Badge>{a.collection && <Badge tone="info">{a.collection}</Badge>}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ShortVideosPage() {
  const project = useProject();
  return hasSupabase ? <CloudVideosPage key={project.id} projectId={project.id} /> : <LocalShortVideosPage />;
}

function LocalShortVideosPage() {
  const project = useProject();
  const { pieces, assets } = useDB((d) => ({ pieces: d.pieces.filter((p) => p.projectId === project.id && ['youtube-short', 'tiktok', 'instagram'].includes(p.type)), assets: d.assets }));
  const render = () => toast('Chưa có tích hợp render video', true);
  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Video ngắn" sub="Render piece YouTube Shorts, TikTok và Instagram Reel thành MP4 hoàn chỉnh ngay trên máy (ffmpeg), đính kèm vào campaign và lưu trong Assets. Render lỗi không bao giờ được đính kèm như bản có thể đăng." />
      <Card title="Video nội dung">
        {pieces.length === 0 ? <Empty icon={<Video />}>Tạo campaign có kênh YouTube Short, TikTok hoặc Instagram để render.</Empty> : (
          <table className="table"><thead><tr><th>Nội dung</th><th>Kênh</th><th>Video</th><th></th></tr></thead><tbody>
            {pieces.map((p) => { const v = assets.find((a) => p.mediaIds.includes(a.id) && a.kind === 'video'); return (
              <tr key={p.id}><td className="ellipsis" style={{ maxWidth: 380 }}>{p.versions[p.current].text.split('\n')[0]}</td><td>{PIECE_LABEL[p.type]}</td>
                <td>{v ? <Badge tone="success">{v.name}</Badge> : <Badge>Chưa render</Badge>}</td>
                <td><div className="row nowrap"><button className="btn sm" onClick={render}>Render MP4</button>{v && <button className="btn sm" onClick={() => toast('Tệp video chưa có sẵn', true)}><Download />Tải xuống</button>}</div></td></tr>
            ); })}
          </tbody></table>
        )}
      </Card>
    </div>
  );
}
