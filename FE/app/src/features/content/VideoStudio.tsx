import { useEffect, useRef, useState } from 'react';
import { Download, Play, Sparkles, Upload } from 'lucide-react';
import { Card, Empty, toast } from '../../components/ui';
import { briefApi, type Brief } from '../../services/briefs';
import { genVideo } from '../../services/serp';
import { supabase } from '../../services/supabase';
import { loadImg, saveBlob, uploadAsset } from './BriefStudio';

type BriefImage = { name: string; path: string };
type VideoResult = { blob: Blob; url: string; name: string };
type SavedVideo = { name: string; path: string };
type Playing = { name: string; url: string };

async function prepareImage(src: string) {
  const img = await loadImg(src);
  // Chuẩn hoá ảnh đầu vào sang JPEG dọc để Wan giữ khung 9:16.
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không chuẩn bị được ảnh đầu vào.');
  const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
  const width = img.naturalWidth * scale;
  const height = img.naturalHeight * scale;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

export function VideoStudio({ projectId }: { projectId: string }) {
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [briefId, setBriefId] = useState('');
  const [versionId, setVersionId] = useState<string | null>(null);
  const [images, setImages] = useState<BriefImage[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingImages, setLoadingImages] = useState(false);
  const [sourceMessage, setSourceMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const uploadedAttachment = useRef<{ file: File; path: string } | null>(null);
  const [duration, setDuration] = useState('10');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<VideoResult | null>(null);
  const [videos, setVideos] = useState<SavedVideo[]>([]);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const imageCount = picked.length + Number(!!attachment);
  const maxDuration = imageCount > 1 ? 10 : 15;
  const seconds = Number(duration);
  const validDuration = Number.isInteger(seconds) && seconds >= 2 && seconds <= maxDuration;

  useEffect(() => {
    let active = true;
    void briefApi.list(projectId).then((rows) => {
      if (active) setBriefs(rows);
    }).catch((error: Error) => {
      if (active) setSourceMessage(error.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; activeRequest.current?.abort(); };
  }, [projectId]);

  // Video đã lưu cho brief này — liệt kê lại khi chọn lại brief.
  const loadVideos = async (id: string) => {
    const { data, error } = await supabase!.storage.from('video').list(`${projectId}/${id}`, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw error;
    setVideos((data ?? []).filter((f) => f.name.endsWith('.mp4')).map((f) => ({ name: f.name, path: `${projectId}/${id}/${f.name}` })));
  };

  useEffect(() => {
    if (!briefId) return;
    let active = true;
    const loadImages = async () => {
      const brief = await briefApi.get(briefId);
      const version = brief.brief_versions.find((version) => version.id === brief.active_version_id);
      if (!active) return;
      if (!version) {
        setSourceMessage('Brief chưa có phiên bản đang dùng. Hãy chọn phiên bản đã duyệt ở tab Tạo ảnh.');
        return;
      }
      const outputs = await briefApi.outputs({ brief_id: briefId, version_id: version.id });
      const byPath = new Map<string, BriefImage>();
      for (const output of outputs) {
        if (output.version_id !== version.id || ['rejected', 'superseded'].includes(output.status)) continue;
        if (!['poster', 'ad_image'].includes(output.kind) || output.payload?.format !== 'image') continue;
        const path = output.payload.path;
        if (typeof path === 'string' && path.startsWith(`${projectId}/`)) {
          byPath.set(path, { name: output.title, path });
        }
      }
      const assetIds = version.fields.image_asset_ids ?? [];
      if (assetIds.length) {
        const { data, error } = await supabase!.from('assets').select('name,url')
          .eq('project_id', projectId).eq('kind', 'image').in('id', assetIds);
        if (error) throw error;
        for (const asset of data ?? []) {
          if (asset.url?.startsWith(`${projectId}/`) && !byPath.has(asset.url)) {
            byPath.set(asset.url, { name: asset.name, path: asset.url });
          }
        }
      }
      if (!active) return;
      const rows = [...byPath.values()];
      setVersionId(version.id);
      setImages(rows);
      setPicked(rows.slice(0, 4).map((row) => row.path));
      if (!rows.length) setSourceMessage('Bộ nội dung chưa có ảnh. Bạn có thể đính kèm ảnh.');
      else setSourceMessage(`Phiên bản ${version.version}`);
      void loadVideos(briefId).catch(() => undefined);
    };
    void loadImages().catch((error: Error) => {
      if (active) setSourceMessage(error.message);
    }).finally(() => {
      if (active) setLoadingImages(false);
    });
    return () => { active = false; };
  }, [briefId, projectId]);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const generate = async () => {
    if (!briefId || !versionId || loadingImages || !imageCount || imageCount > 5 || !validDuration || activeRequest.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    activeRequest.current = controller;
    setBusy(true);
    setError('');
    setResult(null);
    setSaved(false);
    let imageUrl = '';
    try {
      const paths = [...picked];
      if (attachment) {
        if (uploadedAttachment.current?.file !== attachment) {
          imageUrl = URL.createObjectURL(attachment);
          const jpeg = await prepareImage(imageUrl);
          const blob = await (await fetch(jpeg)).blob();
          signal.throwIfAborted();
          const path = `${projectId}/video-inputs/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase!.storage.from('asset').upload(path, blob, { contentType: 'image/jpeg' });
          if (error) throw new Error(`Không tải được ảnh đính kèm. ${error.message}`);
          uploadedAttachment.current = { file: attachment, path };
        }
        paths.push(uploadedAttachment.current.path);
      }
      const response = await genVideo({ paths, project_id: projectId, brief_id: briefId, version_id: versionId, duration: seconds }, signal);
      signal.throwIfAborted();
      const blob = response.slice(0, response.size, 'video/mp4');
      const name = `video-ai-${seconds}s-${crypto.randomUUID()}.mp4`;
      setResult({ blob, url: URL.createObjectURL(blob), name });
      // Tự lưu vào kho video ngay khi AI trả xong — hiện ở Video ngắn và khi chọn lại brief.
      try {
        await uploadAsset(projectId, name, blob, 'video', briefId);
        signal.throwIfAborted();
        setSaved(true);
        toast('Đã lưu video vào kho — xem ở mục Video ngắn');
        void loadVideos(briefId).catch(() => undefined);
      } catch (e) {
        toast(`Video tạo xong nhưng chưa lưu kho: ${(e as Error).message}`, true);
      }
    } catch (error) {
      if (!signal.aborted) setError((error as Error).message);
    } finally {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      activeRequest.current = null;
      if (!signal.aborted) setBusy(false);
    }
  };

  const save = async () => {
    if (!result || saving || saved) return;
    setSaving(true);
    try {
      await uploadAsset(projectId, result.name, result.blob, 'video', briefId);
      setSaved(true);
      toast('Đã lưu vào Video ngắn');
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="vs-grid">
      <Card title="Tạo video bằng AI">
        <div className="col" style={{ gap: 12 }}>
          <label className="col" style={{ gap: 4 }}>
            <span>Brief nội dung</span>
            <select className="select" value={briefId} disabled={busy || loading}
              onChange={(event) => {
                const id = event.target.value;
                setBriefId(id); setVersionId(null); setImages([]); setPicked([]); setAttachment(null);
                setSourceMessage(''); setError(''); setLoadingImages(!!id); setResult(null); setVideos([]); setPlaying(null);
              }}>
              <option value="">{loading ? 'Đang tải brief…' : briefs.length ? 'Chọn brief' : 'Dự án chưa có brief'}</option>
              {briefs.map((brief) => <option key={brief.id} value={brief.id}>{brief.code} · {brief.title}</option>)}
            </select>
          </label>
          {(loadingImages || sourceMessage) && <span role="status" className="small muted">{loadingImages ? 'Đang lấy ảnh từ brief…' : sourceMessage}</span>}
          {images.length > 0 && <fieldset disabled={busy}>
            <legend>Ảnh từ bộ nội dung ({picked.length}/{images.length})</legend>
            <div className="col" style={{ gap: 6 }}>
              {images.map((image) => <label className="row" key={image.path}>
                <input type="checkbox" checked={picked.includes(image.path)}
                  disabled={!picked.includes(image.path) && imageCount >= 5}
                  onChange={(event) => {
                    const next = event.target.checked ? [...picked, image.path] : picked.filter((path) => path !== image.path);
                    setPicked(next);
                    if (next.length + Number(!!attachment) > 1 && seconds > 10) setDuration('10');
                  }} />
                {image.name}
              </label>)}
            </div>
          </fieldset>}
          <label className="col" style={{ gap: 4 }}>
            <span>Đính kèm thêm ảnh (tuỳ chọn)</span>
            <input type="file" accept="image/*" disabled={busy || !briefId || loadingImages || picked.length >= 5} onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) { setAttachment(file); setError(''); if (picked.length && seconds > 10) setDuration('10'); }
              event.target.value = '';
            }} />
          </label>
          {attachment && <div className="row">
            <span className="small ellipsis">{attachment.name}</span>
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setAttachment(null)}>Bỏ ảnh</button>
          </div>}
          <label className="col" style={{ gap: 4 }}>
            <span>Thời lượng video (2–{maxDuration} giây)</span>
            <input className="input" type="number" min={2} max={maxDuration} step={1} value={duration}
              disabled={busy} onChange={(event) => setDuration(event.target.value)} />
          </label>
          {error && <div className="note small" role="alert">{error}</div>}
          <div>
            <button className="btn primary" disabled={busy || saving || !briefId || !versionId || loadingImages || !imageCount || imageCount > 5 || !validDuration}
              onClick={() => void generate()}><Sparkles size={14} />{busy ? 'AI đang tạo video…' : 'Tạo video'}</button>
          </div>
        </div>
      </Card>

      <Card className="vs-result" title="Kết quả">
        {result ? <>
          <div className="bs-video"><video src={result.url} controls playsInline /></div>
          <div className="bs-export">
            <button className="btn" onClick={() => saveBlob(result.blob, result.name)}><Download size={14} />Tải MP4</button>
            <button className="btn" disabled={saving || saved} onClick={() => void save()}>
              <Upload size={14} />{saving ? 'Đang lưu…' : saved ? 'Đã lưu vào Video ngắn' : 'Lưu vào Video ngắn'}
            </button>
          </div>
        </> : playing ? (
          <div className="bs-video"><video key={playing.url} src={playing.url} controls playsInline autoPlay /></div>
        ) : <Empty><span role="status">{busy ? 'Đang chờ AI trả video.' : videos.length ? 'Chọn video đã lưu bên dưới để xem.' : 'Chưa có video.'}</span></Empty>}
        {videos.length > 0 && (
          <div className="col" style={{ gap: 6, marginTop: 10 }}>
            <div className="small muted">Video đã lưu cho brief này ({videos.length})</div>
            {videos.map((v) => (
              <button key={v.path} type="button" className="btn" style={{ justifyContent: 'flex-start', minWidth: 0 }}
                onClick={async () => {
                  const { data, error } = await supabase!.storage.from('video').createSignedUrl(v.path, 3600);
                  if (error || !data?.signedUrl) return toast('Không lấy được link xem video.', true);
                  setPlaying({ name: v.name, url: data.signedUrl });
                  setResult(null);
                }}>
                <Play size={13} /><span className="ellipsis grow" style={{ textAlign: 'left' }}>{v.name}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
