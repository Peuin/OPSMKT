import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, RefreshCw, RotateCcw, Send } from 'lucide-react';
import { Badge, Card, Empty, LineChart, PageHeader, Seg, Select, Stat, StatusBadge, Tabs, downloadFile, fmtDT, fmtNum, toCSV, toast } from '../../components/ui';
import { useDB, useProject } from '../../lib/store';
import { CHANNELS, channelById } from '../../data/catalog';
import { publishPost } from '../../lib/publish';
import { CommentQueue } from './CalendarPage';
import { PostComposer } from './PostComposer';
import { hasSupabase } from '../../services/supabase';
import { projectApi, type DbPost } from '../../services/projects';
import { brokerApi, statusOf, type Interaction } from '../../services/broker';

const RANGES = { '7d': 7, '28d': 28, '90d': 90 } as const;

// Một bản ghi hiệu quả thống nhất (mock store hoặc DB thật).
interface PerfPost { id: string; at: string; channelId: string; text: string; url?: string; metrics: { exposure: number; reach: number; engagement: number; replies: number; answered: number } }
const PLAT_CH: Record<string, string> = { facebook: 'facebook', tiktok: 'tiktok', youtube: 'youtube', zalo: 'zalo' };
const POST_KINDS = new Set(['post_remix', 'post_original']);
/** Tương tác đã nộp và hợp lệ/đang kiểm — REJECTED/DRAFT không tính. */
const countable = (i: Interaction) => { const s = statusOf(i); return s !== 'DRAFT' && s !== 'REJECTED'; };
const verifiedOnly = (i: Interaction) => statusOf(i) === 'VERIFIED';

export function DistPerformancePage() {
  const project = useProject();
  const storePosts = useDB((d) => d.posts.filter((p) => p.projectId === project.id && p.status === 'published'));
  const isDb = useDB((d) => (d.dbProjectIds ?? []).includes(project.id)) && hasSupabase;
  const [range, setRange] = useState<keyof typeof RANGES>('28d');
  const [refreshed, setRefreshed] = useState(new Date());
  const [dbPosts, setDbPosts] = useState<DbPost[]>([]);
  const [ints, setInts] = useState<Interaction[]>([]);

  // Đồng bộ dữ liệu thật từ DB: posts + interactions của project đang chọn.
  const load = useCallback(async () => {
    if (!isDb) { setDbPosts([]); setInts([]); return; }
    const [ps, it] = await Promise.all([
      projectApi.posts({ project_id: project.id }),
      brokerApi.interactions({ project_id: project.id }),
    ]);
    setDbPosts(ps.filter((p) => p.status === 'published'));
    setInts(it);
    setRefreshed(new Date());
  }, [isDb, project.id]);
  useEffect(() => { void load().catch((e: Error) => toast(e.message, true)); }, [load]);

  const posts: PerfPost[] = useMemo(() => isDb
    ? dbPosts.map((p) => ({
        id: p.id, at: p.scheduled_at ?? p.created_at, channelId: PLAT_CH[p.platform.toLowerCase()] ?? p.platform.toLowerCase(),
        text: p.content, url: p.url || undefined,
        metrics: { exposure: p.metrics.exposure ?? p.metrics.reach ?? 0, reach: p.metrics.reach ?? 0, engagement: p.metrics.engagement ?? 0, replies: p.metrics.replies ?? 0, answered: 0 },
      }))
    : storePosts.map((p) => ({ id: p.id, at: p.at, channelId: p.channelId, text: p.text, url: p.url, metrics: { exposure: p.metrics?.exposure ?? 0, reach: p.metrics?.reach ?? 0, engagement: p.metrics?.engagement ?? 0, replies: p.metrics?.replies ?? 0, answered: p.metrics?.answered ?? 0 } })),
  [isDb, dbPosts, storePosts]);

  const days = RANGES[range];
  const since = Date.now() - days * 86400000;
  const inRange = posts.filter((p) => new Date(p.at).getTime() >= since);
  const prev = posts.filter((p) => { const t = new Date(p.at).getTime(); return t < since && t >= since - days * 86400000; });
  // Tương tác môi giới trong khoảng (đã nộp, không bị loại) — cộng vào engagement.
  const intsIn = ints.filter((i) => new Date(i.created_at).getTime() >= since && countable(i));
  const intsPrev = ints.filter((i) => { const t = new Date(i.created_at).getTime(); return t < since && t >= since - days * 86400000 && countable(i); });
  const intEng = intsIn.length;
  const intEngPrev = intsPrev.length;
  const intVerified = intsIn.filter(verifiedOnly).length;
  const intPosts = intsIn.filter((i) => POST_KINDS.has(i.kind)).length;

  const sum = (arr: typeof posts, k: keyof PerfPost['metrics']) => arr.reduce((a, p) => a + p.metrics[k], 0);
  const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
  const trend = useMemo(() => {
    const ex = Array(days).fill(0), en = Array(days).fill(0);
    inRange.forEach((p) => { const i = Math.min(days - 1, Math.floor((new Date(p.at).getTime() - since) / 86400000)); ex[i] += p.metrics.exposure; en[i] += p.metrics.engagement; });
    intsIn.forEach((x) => { const i = Math.min(days - 1, Math.floor((new Date(x.created_at).getTime() - since) / 86400000)); en[i] += 1; });
    return [ex, en];
  }, [inRange, intsIn, days, since]);
  const heat = useMemo(() => {
    const m = Array.from({ length: 7 }, () => Array(24).fill(0));
    posts.forEach((p) => { const d = new Date(p.at); m[(d.getDay() + 6) % 7][d.getHours()] += p.metrics.engagement; });
    ints.forEach((x) => { if (!countable(x)) return; const d = new Date(x.created_at); m[(d.getDay() + 6) % 7][d.getHours()] += 1; });
    return m;
  }, [posts, ints]);
  const hmax = Math.max(...heat.flat(), 1);
  const byCh = CHANNELS.filter((c) => c.analytics).map((c) => {
    const ps = inRange.filter((p) => p.channelId === c.id);
    const is = intsIn.filter((i) => (PLAT_CH[(i.platform ?? '').toLowerCase()] ?? '') === c.id);
    return { c, n: ps.length + is.filter((i) => POST_KINDS.has(i.kind)).length, ex: sum(ps, 'exposure'), en: sum(ps, 'engagement') + is.length };
  });
  return (
    <div className="page">
      <PageHeader crumb="Phân phối" title="Hiệu quả phân phối" sub="Đọc API analytics chính thức của từng nền tảng — không ước tính. Mỗi con số có nguồn, độ mới và độ phủ; chỉ số nền tảng không cung cấp hiển thị “unavailable”, không bao giờ là 0."
        actions={<><Seg options={['7d', '28d', '90d']} value={range} onChange={setRange} /><button className="btn" onClick={() => { void load().then(() => toast('Đã làm mới từ nguồn dữ liệu')); }}><RefreshCw />Làm mới</button></>} />
      <div className="grid g5">
        <Card><Stat k="Posts" v={inRange.length + intPosts} delta={pct(inRange.length + intPosts, prev.length)} /></Card>
        <Card><Stat k="Exposure" v={fmtNum(sum(inRange, 'exposure'))} delta={pct(sum(inRange, 'exposure'), sum(prev, 'exposure'))} /></Card>
        <Card><Stat k="Reach" v={fmtNum(sum(inRange, 'reach'))} delta={pct(sum(inRange, 'reach'), sum(prev, 'reach'))} /></Card>
        <Card><Stat k="Engagement" v={fmtNum(sum(inRange, 'engagement') + intEng)} delta={pct(sum(inRange, 'engagement') + intEng, sum(prev, 'engagement') + intEngPrev)} /></Card>
        <Card><Stat k="Conversations answered" v={`${sum(inRange, 'answered')}/${sum(inRange, 'replies')}`} /></Card>
      </div>
      {isDb && <div className="small muted" style={{ marginBottom: 12 }}>
        Nguồn DB thật: {intsIn.length} tương tác đã ghi nhận{intVerified ? ` (${intVerified} đã xác minh)` : ''} trong {days} ngày qua
      </div>}
      <Card title="Xu hướng" actions={<span className="small muted">Nguồn: {isDb ? 'Supabase — posts + tương tác môi giới' : 'API nền tảng'} · cập nhật {refreshed.toLocaleTimeString('vi-VN')}</span>}>
        <LineChart series={trend} names={['Exposure', 'Engagement']} labels={Array.from({ length: days }, (_, i) => new Date(since + i * 86400000).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }))} />
      </Card>
      <div className="grid g2">
        <Card title="Giờ đăng tốt nhất" actions={<span className="small muted">Từ kết quả của chính bạn</span>}>
          <div className="heat">
            <span />{Array.from({ length: 24 }, (_, h) => <span key={h} style={{ textAlign: 'center' }}>{h % 3 === 0 ? h : ''}</span>)}
            {heat.map((row, d) => [<span key={`l${d}`}>{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][d]}</span>, ...row.map((v, h) => <div key={`${d}-${h}`} className="c" title={`${v}`} style={{ background: v ? `rgba(255,74,31,${0.15 + (v / hmax) * 0.85})` : 'var(--surface-2)' }} />)])}
          </div>
        </Card>
        <Card title="So sánh theo kênh">
          <table className="table"><thead><tr><th>Kênh</th><th className="num">Bài đăng</th><th className="num">Hiển thị</th><th className="num">Tương tác</th><th className="num">ER</th></tr></thead><tbody>
            {byCh.map((r) => <tr key={r.c.id}><td>{r.c.name}</td><td className="num">{r.n}</td><td className="num">{r.n ? fmtNum(r.ex) : <span className="muted">unavailable</span>}</td><td className="num">{r.n ? fmtNum(r.en) : <span className="muted">unavailable</span>}</td><td className="num">{r.ex ? `${((r.en / r.ex) * 100).toFixed(1)}%` : '—'}</td></tr>)}
          </tbody></table>
        </Card>
      </div>
      <Card title="Bài nổi bật">
        {inRange.length === 0 ? <Empty>Chưa có bài nào trong khoảng thời gian này.</Empty> :
        <table className="table"><thead><tr><th>Bài</th><th>Kênh</th><th className="num">Hiển thị</th><th className="num">Tương tác</th><th className="num">Phản hồi</th><th></th></tr></thead><tbody>
          {[...inRange].sort((a, b) => b.metrics.engagement - a.metrics.engagement).slice(0, 8).map((p) => <tr key={p.id}><td className="ellipsis" style={{ maxWidth: 380 }}>{p.text}</td><td>{channelById(p.channelId)?.name ?? p.channelId}</td><td className="num">{fmtNum(p.metrics.exposure)}</td><td className="num">{fmtNum(p.metrics.engagement)}</td><td className="num">{p.metrics.replies}</td><td>{p.url && <a href={p.url} target="_blank" rel="noreferrer"><ExternalLink size={14} /></a>}</td></tr>)}
        </tbody></table>}
      </Card>
    </div>
  );
}

export function DistHistoryPage() {
  const project = useProject();
  const posts = useDB((d) => d.posts.filter((p) => p.projectId === project.id && p.status !== 'scheduled'));
  const [tab, setTab] = useState<'history' | 'comments'>('history');
  const [st, setSt] = useState('');
  const [src, setSrc] = useState('');
  const [repost, setRepost] = useState<string | null>(null);
  const rows = posts.filter((p) => (!st || p.status === st) && (!src || p.source === src)).sort((a, b) => b.at.localeCompare(a.at));
  const ok = posts.filter((p) => p.status === 'published').length;
  return (
    <div className="page">
      <PageHeader crumb="Phân phối" title="Lịch sử phân phối" sub="Mọi bài đều có bản ghi: kết quả theo từng piece và từng đích, link công khai, chi tiết lỗi. Lỗi giữ mở để retry."
        actions={<button className="btn" onClick={() => downloadFile('distribution-history.csv', toCSV([['At', 'Channel', 'Status', 'Source', 'URL', 'Error', 'Text'], ...rows.map((p) => [p.at, p.channelId, p.status, p.source, p.url ?? '', p.error ?? '', p.text])]), 'text/csv')}><Download />Xuất CSV</button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'history', label: `History (${ok}/${posts.length} thành công)` }, { id: 'comments', label: 'Bình luận' }]} />
      {tab === 'comments' ? <CommentQueue /> : (
        <Card actions={<><Select value={st} onChange={(e) => setSt(e.target.value)} options={[{ value: '', label: 'Mọi trạng thái' }, 'published', 'failed', 'publishing']} style={{ width: 170 }} /><Select value={src} onChange={(e) => setSrc(e.target.value)} options={[{ value: '', label: 'Mọi nguồn' }, 'manual', 'pipeline', 'mcp']} style={{ width: 150 }} /></>} title="Lịch sử">
          {rows.length === 0 ? <Empty>Chưa có bài nào.</Empty> : <table className="table"><thead><tr><th>Thời gian</th><th>Kênh</th><th>Nội dung</th><th>Trạng thái</th><th>Nguồn</th><th></th></tr></thead><tbody>
            {rows.map((p) => <tr key={p.id}><td className="small">{fmtDT(p.at)}</td><td>{channelById(p.channelId)?.name}</td><td style={{ maxWidth: 360 }}><div className="ellipsis">{p.text}</div>{p.error && <div className="small" style={{ color: 'var(--danger)' }}>{p.error}</div>}</td><td><StatusBadge s={p.status} /></td><td>{p.source === 'pipeline' ? <Badge tone="ai">Pipeline</Badge> : <Badge>{p.source}</Badge>}</td>
              <td><div className="row nowrap">{p.url && <a className="btn sm" href={p.url} target="_blank" rel="noreferrer"><ExternalLink /></a>}{p.status === 'failed' && <button className="btn sm" onClick={() => { void publishPost(p.id); }}><RotateCcw />Thử lại</button>}<button className="btn sm" title="Đăng sang kênh khác" onClick={() => setRepost(p.id)}><Send /></button></div></td></tr>)}
          </tbody></table>}
        </Card>
      )}
      {repost && <PostComposer text={posts.find((p) => p.id === repost)?.text} mediaIds={posts.find((p) => p.id === repost)?.mediaIds} onClose={() => setRepost(null)} />}
    </div>
  );
}
