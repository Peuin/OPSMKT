import { Link } from 'react-router-dom';
import { ArrowRight, PenSquare } from 'lucide-react';
import { Badge, Card, PageHeader, Stat, StatusBadge, ago } from '../../components/ui';
import { pieceTitle, useDB, useProject } from '../../lib/store';
import { channelById } from '../../data/catalog';
import { hasSupabase } from '../../services/supabase';
import { OpsDashboard } from './OpsDashboard';

export function DashboardPage() {
  const project = useProject();
  const d = useDB((x) => x);
  const isDbProject = hasSupabase && (d.dbProjectIds ?? []).includes(project.id);
  const pieces = d.pieces.filter((p) => p.projectId === project.id);
  const posts = d.posts.filter((p) => p.projectId === project.id);
  const signals = d.signals.filter((s) => s.projectId === project.id && s.status === 'open');
  const audit = d.audits.filter((a) => a.projectId === project.id).at(-1);
  const upcoming = posts.filter((p) => p.status === 'scheduled').sort((a, b) => a.at.localeCompare(b.at)).slice(0, 5);
  const steps = [
    { done: d.channels.some((c) => c.projectId === project.id && c.status === 'connected'), label: 'Kết nối ít nhất một kênh', to: '/app/distribution/channels' },
    { done: pieces.length > 0, label: 'Tạo campaign đầu tiên', to: '/app/content/new' },
    { done: !!audit, label: 'Chạy Site Audit', to: '/app/seo/audit' },
  ];
  return (
    <div className="page">
      <PageHeader title={project.name} actions={<Link className="btn brand" to="/app/content/new"><PenSquare />Chiến dịch mới</Link>} />
      {isDbProject && <OpsDashboard projectId={project.id} projectName={project.name} />}
      {isDbProject && <h2 className="ops-h" style={{ margin: '8px 0 12px' }}>Marketing</h2>}
      <div className="grid g2">
        <Card><Stat k="Site health" v={audit ? `${audit.health}%` : '—'} /></Card>
        <Card><Stat k="Signals đang mở" v={signals.length} /></Card>
      </div>
      <div className="grid g3">
        <Card title="Bắt đầu" className="">
          <div className="col">
            {steps.map((s) => <Link key={s.label} to={s.to} className="row between nowrap" style={{ color: 'inherit', padding: '6px 0' }}><span className="row nowrap"><span className={`dot ${s.done ? 'success' : ''}`} />{s.label}</span><ArrowRight size={14} /></Link>)}
          </div>
        </Card>
        <Card title="Sắp đăng" actions={<Link to="/app/distribution/calendar" className="small">Calendar →</Link>}>
          {upcoming.length === 0 ? <p className="muted small">Chưa có bài nào được lên lịch.</p> : upcoming.map((p) => (
            <div key={p.id} className="row between nowrap" style={{ padding: '6px 0' }}><span className="ellipsis grow">{channelById(p.channelId)?.name} · {p.text.slice(0, 40)}</span><span className="small muted">{new Date(p.at).toLocaleString('vi-VN', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
          ))}
        </Card>
        <Card title="Signals nóng" actions={<Link to="/app/community/signalify" className="small">Inbox →</Link>}>
          {signals.sort((a, b) => b.score - a.score).slice(0, 4).map((s) => (
            <div key={s.id} className="row nowrap" style={{ padding: '6px 0' }}><span className={`score ${s.score >= 80 ? 'hot' : s.score >= 60 ? 'warm' : ''}`} style={{ width: 32, height: 32, fontSize: 12 }}>{s.score}</span><span className="grow ellipsis small">{s.community} · {s.title}</span></div>
          ))}
        </Card>
      </div>
      <Card title="Nội dung gần đây" actions={<Link to="/app/content/library" className="small">Content Library →</Link>}>
        <table className="table"><tbody>
          {pieces.slice(-6).reverse().map((p) => <tr key={p.id}><td className="ellipsis" style={{ maxWidth: 420 }}>{pieceTitle(p)}</td><td><Badge>{p.type}</Badge></td><td><StatusBadge s={p.status} /></td><td className="small muted">{ago(p.createdAt)}</td></tr>)}
        </tbody></table>
      </Card>
    </div>
  );
}
