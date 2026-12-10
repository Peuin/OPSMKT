import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Upload } from 'lucide-react';
import { Badge, Card, Empty, Modal, PageHeader, toast } from '../../components/ui';
import { supabase } from '../../services/supabase';

const evidence = import.meta.glob<string>('./evidence/*.{png,jpg}', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});

interface StoredAsset {
  name: string;
  size?: number;
  source?: boolean;
  fallbackUrl?: string;
  mime: string;
  url?: string;
}

export function CloudAssetsPage({ projectId }: { projectId: string }) {
  const bucket = supabase!.storage.from('asset');
  const [assets, setAssets] = useState<StoredAsset[]>([]);
  const [status, setStatus] = useState('Đang tải…');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<StoredAsset>();
  const uploadedNames = new Set(assets.map((asset) => asset.name));
  const pendingEvidence: StoredAsset[] = Object.entries(evidence).flatMap(([path, url]) => {
    const name = path.split('/').pop()!;
    return uploadedNames.has(name) ? [] : [{
      name,
      url: bucket.getPublicUrl(name).data.publicUrl,
      fallbackUrl: url,
      mime: 'image/',
      source: true,
    }];
  });
  const picker = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const storage = supabase!.storage.from('asset');
    const objects: { name: string; metadata: { mimetype?: string; size?: number } | null }[] = [];
    // Đệ quy vào thư mục con (ai/, thiet-ke/…) — item.name lưu đường dẫn tương đối.
    async function walk(prefix: string, depth: number) {
      if (depth > 4) return;
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await storage.list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw error;
        for (const item of data) {
          const rel = prefix === projectId ? item.name : `${prefix.slice(projectId.length + 1)}/${item.name}`;
          if (item.id) objects.push({ ...item, name: rel });
          else await walk(`${prefix}/${item.name}`, depth + 1);
        }
        if (data.length < 100) break;
      }
    }
    await walk(projectId, 0);
    const paths = objects.map((item) => `${projectId}/${item.name}`);
    const links = new Map<string, string>();
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { data, error } = await storage.createSignedUrls(paths.slice(offset, offset + 100), 3600);
      if (error) throw error;
      for (const entry of data) {
        if (entry.path && entry.signedUrl) links.set(entry.path, entry.signedUrl);
      }
    }
    setAssets(objects.map((item) => ({
      name: item.name,
      mime: item.metadata?.mimetype ?? '',
      size: item.metadata?.size ?? 0,
      url: links.get(`${projectId}/${item.name}`),
    })));
    setStatus('');
  }, [projectId]);

  const refresh = useCallback(() => load().catch((error: Error) => {
    setStatus(`Không đọc được bucket asset. ${error.message}`);
  }), [load]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 50 * 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function upload(sources: { name: string; file: () => Promise<Blob> }[]) {
    if (busy || !sources.length) return;
    setBusy(true);
    const failed: string[] = [];
    let uploaded = 0;
    let denied = false;
    for (const { name, file } of sources) {
      try {
        const blob = await file();
        const safeName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, (char) => char === 'đ' ? 'd' : 'D').replace(/[^\w. -]/g, '_');
        const { error } = await bucket.upload(`${projectId}/${safeName}`, blob, { upsert: false, contentType: blob.type || 'application/octet-stream' });
        if (error) throw error;
        uploaded++;
      } catch (error) {
        const message = (error as Error).message;
        if (/row.level security/i.test(message)) denied = true;
        failed.push(name);
      }
    }
    await refresh();
    setBusy(false);
    toast(`Đã tải ${uploaded} tệp.${failed.length ? ` Lỗi: ${failed.join(', ')}` : ''}${denied ? '. Supabase từ chối quyền tải lên cho dự án này. Kiểm tra vai trò và policy của bucket asset.' : ''}`, failed.length > 0);
  }

  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Tài nguyên" sub="Tệp của dự án trong bucket asset trên Supabase Storage."
        actions={<>
          <button className="btn primary" disabled={busy} onClick={() => picker.current?.click()}><Upload />{busy ? 'Đang tải lên…' : 'Tải lên'}</button>
          <input ref={picker} type="file" multiple hidden onChange={(event) => {
            void upload(Array.from(event.target.files ?? [], (file) => ({ name: file.name, file: async () => file })));
            event.target.value = '';
          }} />
        </>} />
      {status && <Card><Empty>{status}</Empty><button className="btn" onClick={() => void refresh()}>Tải lại</button></Card>}
        <div className="asset-grid">
          {[...assets, ...pendingEvidence].map((asset) => (
            <Card key={asset.name}>
              {asset.mime.startsWith('image/') && asset.url ?
                <button className="thumb" type="button" aria-label={`Xem ${asset.name}`} onClick={() => setPreview(asset)} style={{ width: '100%', padding: 0, overflow: 'hidden' }}>
                  <img src={asset.url} alt={asset.name} loading="lazy" onError={(event) => {
                    if (asset.fallbackUrl && event.currentTarget.getAttribute('src') !== asset.fallbackUrl) {
                      event.currentTarget.src = asset.fallbackUrl;
                    }
                  }} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </button> : <div className="thumb"><FileText /></div>}
              <div className="strong small ellipsis">{asset.name}</div>
              <div className="row between">
                <Badge>{asset.source ? 'Minh chứng có sẵn' : `${Math.ceil((asset.size ?? 0) / 1024)} KB`}</Badge>
                {asset.url && <a className="btn sm icon" href={asset.url} target="_blank" rel="noreferrer" aria-label={`Mở tệp ${asset.name}`}><Download /></a>}
              </div>
            </Card>
          ))}
        </div>
      {preview && <Modal lg title={preview.name} onClose={() => setPreview(undefined)}>
        <img src={preview.url} alt={preview.name} onError={(event) => {
          if (preview.fallbackUrl && event.currentTarget.getAttribute('src') !== preview.fallbackUrl) {
            event.currentTarget.src = preview.fallbackUrl;
          }
        }} style={{ display: 'block', maxWidth: '100%', margin: 'auto' }} />
      </Modal>}
    </div>
  );
}
