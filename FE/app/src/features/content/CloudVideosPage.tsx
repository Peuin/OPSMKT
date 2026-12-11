import { useEffect, useState } from 'react';
import { Play, RefreshCw, Video } from 'lucide-react';
import { Card, Empty, Modal, PageHeader, fmtDate } from '../../components/ui';
import { supabase } from '../../services/supabase';
import { useOrgMe } from '../auth/session';

type StoredVideo = { name: string; path: string; created: string | null };

export function CloudVideosPage({ projectId }: { projectId: string }) {
  const { me } = useOrgMe();
  const [videos, setVideos] = useState<StoredVideo[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<StoredVideo | null>(null);
  const canBrowseRoot = me?.role === 'admin';

  useEffect(() => {
    let active = true;
    const bucket = supabase!.storage.from('video');
    async function listFolder(folder: string) {
      const items: StoredVideo[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await bucket.list(folder, { offset, limit: 100, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw error;
        for (const entry of data) {
          if (!entry.id || !(/\.(mp4|webm|mov|m4v|ogv)$/i.test(entry.name) ||
            String(entry.metadata?.mimetype ?? '').startsWith('video/'))) continue;
          items.push({ name: entry.name, path: folder ? `${folder}/${entry.name}` : entry.name, created: entry.created_at });
        }
        if (data.length < 100) return items;
      }
    }
    async function load() {
      setLoading(true);
      setError('');
      try {
        const folders = [projectId, `${projectId}/thiet-ke`];
        if (canBrowseRoot) folders.push('');
        const rows = (await Promise.all(folders.map(listFolder))).flat();
        if (active) setVideos(rows);
      } catch (error) {
        if (active) {
          setVideos([]);
          setError((error as Error).message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [projectId, canBrowseRoot, revision]);

  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Video ngắn"
        actions={<button className="btn" disabled={loading} onClick={() => setRevision((value) => value + 1)}><RefreshCw />Tải lại</button>} />
      <Card title="Video trong kho">
        {loading ? <p role="status" className="muted small">Đang tải video…</p> :
          error ? <p role="alert">Không đọc được bucket video. {error}</p> :
          !videos.length ? <Empty icon={<Video />}>Chưa có video trong kho của dự án.</Empty> :
          <div className="asset-grid">
            {videos.map((video) => (
              <button key={video.path} className="btn" style={{ justifyContent: 'flex-start', minWidth: 0 }}
                title={video.name} onClick={() => setSelected(video)}>
                <Play /><span className="ellipsis grow" style={{ textAlign: 'left' }}>{video.name}</span>
                {video.created && <span className="muted small">{fmtDate(video.created)}</span>}
              </button>
            ))}
          </div>}
      </Card>
      {selected && <StoragePlayer key={selected.path} video={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function StoragePlayer({ video, onClose }: { video: StoredVideo; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setUrl('');
    setError('');
    void supabase!.storage.from('video').createSignedUrl(video.path, 3600)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.signedUrl) setError('Không lấy được quyền xem video. Hãy thử lại.');
        else setUrl(data.signedUrl);
      }).catch(() => { if (active) setError('Không kết nối được kho video.'); });
    return () => { active = false; };
  }, [video.path, revision]);

  return (
    <Modal lg title={video.name} onClose={onClose}>
      {error && <div role="alert"><p>{error}</p><button className="btn" onClick={() => setRevision((value) => value + 1)}>Thử lại</button></div>}
      {url ? <video controls playsInline preload="metadata" src={url} aria-label={video.name}
        onError={() => setError('Trình duyệt không phát được video này. Có thể do định dạng hoặc liên kết đã hết hạn.')}
        style={{ display: 'block', width: '100%', maxHeight: '65vh', background: '#111', borderRadius: 8 }} /> :
        !error && <p role="status">Đang mở video…</p>}
    </Modal>
  );
}
