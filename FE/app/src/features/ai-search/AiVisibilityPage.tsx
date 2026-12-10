import { useState } from 'react';
import { AlertTriangle, FileCode2, Play, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { Badge, BarList, Card, Empty, Field, Input, LineChart, Modal, PageHeader, Select, Seg, Stat, Tabs, TextArea, downloadFile, fmtDT, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { AI_ENGINES, COUNTRIES, ENGINE_ROUTES } from '../../data/catalog';
import type { Tracker } from '../../lib/types';

function routeFor(engine: string): string {
  return ENGINE_ROUTES[engine]?.[0] ?? 'Local CLI';
}

export function AiVisibilityPage() {
  const project = useProject();
  const trackers = useDB((d) => d.trackers.filter((t) => t.projectId === project.id));
  const [top, setTop] = useState<'trackers' | 'mentions'>('trackers');
  const [sel, setSel] = useState<string | null>(trackers[0]?.id ?? null);
  const [creating, setCreating] = useState<Partial<Tracker> | null>(null);
  const cur = trackers.find((t) => t.id === sel);
  return (
    <div className="page">
      <PageHeader crumb="Tìm kiếm AI" title="Hiện diện trên AI" sub="Được tìm thấy bởi câu trả lời AI, không chỉ link xanh. Theo dõi 7 engine — Google AI Overview, AI Mode, ChatGPT, Perplexity, Gemini, Claude, Grok — share of voice so với đối thủ."
        actions={<button className="btn primary" onClick={() => setCreating({})}><Plus />Bộ theo dõi mới</button>} />
      <Tabs value={top} onChange={setTop} tabs={[{ id: 'trackers', label: 'Bộ theo dõi' }, { id: 'mentions', label: 'Lượt nhắc' }]} />
      {top === 'mentions' ? <Mentions /> : trackers.length === 0 ? <Card><Empty icon={<Sparkles />} action={<button className="btn primary" onClick={() => setCreating({})}>Tạo tracker</button>}>Chạy một danh sách câu hỏi theo lịch trên các engine AI.</Empty></Card> : (
        <>
          <div className="row">{trackers.map((t) => <button key={t.id} className={`chip ${sel === t.id ? 'on' : ''}`} onClick={() => setSel(t.id)}>{t.name}</button>)}</div>
          {cur && <TrackerDetail t={cur} />}
        </>
      )}
      {creating && <NewTracker seed={creating} onClose={() => setCreating(null)} onCreated={(id) => { setSel(id); setTop('trackers'); }} />}
    </div>
  );
}

function NewTracker({ seed, onClose, onCreated }: { seed: Partial<Tracker>; onClose: () => void; onCreated: (id: string) => void }) {
  const project = useProject();
  const [t, setT] = useState({ name: 'Tracker mới', domain: new URL(project.url).hostname, brands: project.name, terms: (seed.terms ?? project.seedKeywords.map((k) => `best ${k}`)).join('\n'), location: 'Global', engines: ['Google AI Overview', 'ChatGPT', 'Perplexity', 'Claude'], samples: 3 as 1 | 3 | 5, schedule: 'Weekly', competitors: project.competitors.join('\n') });
  const terms = t.terms.split('\n').map((x) => x.trim()).filter(Boolean);
  const create = () => {
    if (terms.length > 100) return toast('Tối đa 100 term', true);
    if (!terms.length) return toast('Thêm ít nhất 1 term', true);
    const tr: Tracker = { id: uid('tr'), projectId: project.id, name: t.name, domain: t.domain, brands: t.brands.split(',').map((x) => x.trim()), terms, location: t.location, engines: t.engines.filter((e) => routeFor(e)), samples: t.samples, schedule: t.schedule, competitors: t.competitors.split('\n').map((x) => x.trim()).filter(Boolean), runs: [], createdAt: now() };
    mutate((d) => { d.trackers.push(tr); });
    onCreated(tr.id); onClose(); toast('Đã tạo tracker');
  };
  return (
    <Modal lg title="Bộ theo dõi mới" onClose={onClose} footer={<button className="btn primary" onClick={create}><Play />Tạo tracker</button>}>
      <div className="grid g2">
        <Field label="Tên"><Input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
        <Field label="Tên miền"><Input value={t.domain} onChange={(e) => setT({ ...t, domain: e.target.value })} /></Field>
        <Field label="Brand variants (phân tách dấu phẩy)"><Input value={t.brands} onChange={(e) => setT({ ...t, brands: e.target.value })} /></Field>
        <Field label="Vị trí"><Select value={t.location} onChange={(e) => setT({ ...t, location: e.target.value })} options={COUNTRIES} /></Field>
      </div>
      <Field label={`Prompt / keyword set (${terms.length}/100)`}><TextArea value={t.terms} onChange={(e) => setT({ ...t, terms: e.target.value })} /></Field>
      <Field label="Competitors (mỗi dòng một)"><TextArea value={t.competitors} onChange={(e) => setT({ ...t, competitors: e.target.value })} style={{ minHeight: 60 }} /></Field>
      <Field label="Engines">
        <div className="col" style={{ gap: 6 }}>{AI_ENGINES.map((e) => { const r = routeFor(e); const on = t.engines.includes(e); return (
          <label key={e} className="row between card flat" style={{ padding: '8px 12px' }}>
            <span className="check"><input type="checkbox" checked={on} disabled={!r} onChange={(x) => setT({ ...t, engines: x.target.checked ? [...t.engines, e] : t.engines.filter((y) => y !== e) })} />{e}</span>
            {r ? <Badge tone={r === 'DataForSEO' ? 'warning' : r === 'Your key' ? 'info' : r === 'Local CLI' ? 'ai' : 'success'}>{r}{r === 'Local CLI' ? ' · model memory' : r === 'Browser scrape' ? ' · free' : r === 'DataForSEO' ? ' · paid' : ''}</Badge> : <Badge tone="danger">Thêm {ENGINE_ROUTES[e].join(' hoặc ')}</Badge>}
          </label>
        ); })}</div>
      </Field>
      <div className="grid g2">
        <Field label="Số mẫu mỗi term" hint={t.samples === 1 ? '⚠ 1 sample: kết quả kém chính xác' : 'Hiển thị khoảng tin cậy 95% theo engine'}><Seg options={[{ id: '1', label: '1' }, { id: '3', label: '3' }, { id: '5', label: '5' }]} value={String(t.samples) as '1'} onChange={(v) => setT({ ...t, samples: Number(v) as 1 })} /></Field>
        <Field label="Lịch chạy"><Select value={t.schedule} onChange={(e) => setT({ ...t, schedule: e.target.value })} options={['Daily', 'Weekly', 'Monthly', 'Manual']} /></Field>
      </div>
    </Modal>
  );
}

function TrackerDetail({ t }: { t: Tracker }) {
  const project = useProject();
  const [tab, setTab] = useState('AI Overviews');
  const last = t.runs.at(-1);
  if (!last) return <Card title={t.name}><Empty>Chưa có kết quả đo độ hiện diện AI.</Empty><button className="btn" onClick={() => { if (confirm('Xoá tracker?')) mutate((d) => { d.trackers = d.trackers.filter((x) => x.id !== t.id); }); }}>Xoá tracker</button></Card>;
  const prev = t.runs.at(-2);
  const avg = (r: Tracker['runs'][number]) => Math.round(Object.values(r.byEngine).reduce((a, b) => a + b.vis, 0) / Math.max(Object.keys(r.byEngine).length, 1));
  const run = () => toast('Chưa có tích hợp đo độ hiện diện AI', true);
  const report = () => {
    const rows = Object.entries(last.byEngine).map(([e, v]) => `<tr><td>${e}</td><td>${v.vis}%</td><td>${v.lo}–${v.hi}%</td></tr>`).join('');
    downloadFile(`ai-visibility-${t.name}.html`, `<!doctype html><meta charset="utf-8"><title>AI Visibility — ${t.name}</title><style>body{font-family:system-ui;max-width:820px;margin:40px auto}td,th{padding:6px 10px;border-bottom:1px solid #eee;text-align:left}</style><h1>AI Visibility — ${t.name}</h1><p>${t.domain} · ${t.terms.length} terms · ${new Date(last.at).toLocaleString()}</p><h2>Theo engine</h2><table><tr><th>Engine</th><th>Hiện diện</th><th>95% range</th></tr>${rows}</table><h2>Term</h2><ul>${t.terms.map((x) => `<li>${x}</li>`).join('')}</ul><h2>Đối thủ</h2><ul>${Object.entries(last.competitors).map(([c, v]) => `<li>${c}: ${v}%</li>`).join('')}</ul>`, 'text/html');
  };
  const TABS = ['AI Overviews', 'Trends and terms', 'Engines', 'Competitors', 'Citations', 'Sentiment', 'Evidence', 'Responses'];
  return (
    <>
      <div className="grid g4">
        <Card><Stat k="Visibility trung bình" v={`${avg(last)}%`} delta={prev ? avg(last) - avg(prev) : undefined} spark={t.runs.map(avg)} /></Card>
        <Card><Stat k="Share of voice" v={`${Math.round((last.competitors[project.name] / Object.values(last.competitors).reduce((a, b) => a + b, 0)) * 100)}%`} /></Card>
        <Card><Stat k="Citations" v={Object.values(last.byEngine).reduce((a, b) => a + b.citations, 0)} /></Card>
        <Card><div className="col"><span className="small muted">{t.terms.length} term · {t.samples} sample · {t.schedule}</span><span className="small muted">Lần chạy: {fmtDT(last.at)}</span><div className="row"><button className="btn sm primary" onClick={run}><Play />Chạy ngay</button><button className="btn sm" onClick={report}><FileCode2 />Báo cáo</button><button className="btn sm icon danger" onClick={() => { if (confirm('Xoá tracker?')) mutate((d) => { d.trackers = d.trackers.filter((x) => x.id !== t.id); }); }}><Trash2 /></button></div></div></Card>
      </div>
      {t.samples === 1 && <div className="small" style={{ color: 'var(--warning-text)' }}><AlertTriangle size={13} /> Tracker 1 sample/term: kết quả kém chính xác.</div>}
      <Tabs value={tab} onChange={setTab} tabs={TABS} />
      {tab === 'AI Overviews' && <Card title="Google AI Overview"><Empty>Chưa có dữ liệu tổng quan.</Empty></Card>}
      {tab === 'Trends and terms' && <><Card title="Visibility theo thời gian"><LineChart series={t.engines.map((e) => t.runs.map((r) => r.byEngine[e]?.vis ?? 0))} names={t.engines} labels={t.runs.map((r) => new Date(r.at).toLocaleDateString('vi-VN'))} /></Card>
        <Card title="Theo term"><table className="table"><thead><tr><th>Term</th>{t.engines.map((e) => <th key={e} className="num">{e}</th>)}</tr></thead><tbody>{t.terms.slice(0, 6).map((term) => <tr key={term}><td>{term}</td>{t.engines.map((e) => { const rs = last.responses.filter((x) => x.term === term && x.engine === e); const m = rs.filter((x) => x.mentioned).length; return <td key={e} className="num">{rs.length ? `${m}/${rs.length}` : '—'}</td>; })}</tr>)}</tbody></table></Card></>}
      {tab === 'Engines' && <Card title="By engine (khoảng 95%)"><table className="table"><thead><tr><th>Engine</th><th>Định tuyến</th><th className="num">Hiện diện</th><th>95% range</th><th className="num">Cảm xúc</th></tr></thead><tbody>{Object.entries(last.byEngine).map(([e, v]) => <tr key={e}><td className="strong">{e}</td><td><Badge>{ENGINE_ROUTES[e]?.[0]}</Badge></td><td className="num">{v.vis}%</td><td><div className="row nowrap"><div style={{ position: 'relative', width: 160, height: 8, background: 'var(--surface-2)', borderRadius: 4 }}><div style={{ position: 'absolute', left: `${v.lo}%`, width: `${v.hi - v.lo}%`, top: 0, bottom: 0, background: 'var(--primary-soft-strong)', borderRadius: 4 }} /><div style={{ position: 'absolute', left: `${v.vis}%`, top: -2, width: 3, height: 12, background: 'var(--text-strong)' }} /></div><span className="small muted">{v.lo}–{v.hi}%</span></div></td><td className="num">{v.sentiment}</td></tr>)}</tbody></table></Card>}
      {tab === 'Competitors' && <Card title="Thị phần thảo luận"><BarList items={Object.entries(last.competitors).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: c === project.name ? <b>{c} (bạn)</b> : c, value: v, suffix: '%' }))} /></Card>}
      {tab === 'Citations' && <Card title="Trang được trích dẫn"><Empty>Chưa có dữ liệu trích dẫn theo trang.</Empty></Card>}
      {tab === 'Sentiment' && <Card title="Cảm xúc theo engine"><BarList max={1} items={Object.entries(last.byEngine).map(([e, v]) => ({ label: e, value: Math.max(0, v.sentiment) }))} /></Card>}
      {tab === 'Evidence' && <Card title="Mọi câu trả lời đã lưu"><table className="table"><thead><tr><th>Engine</th><th>Định tuyến</th><th>Model</th><th>Term</th><th className="num">Mẫu</th><th>Nhắc tới</th></tr></thead><tbody>{last.responses.slice(0, 60).map((r, i) => <tr key={i}><td>{r.engine}</td><td className="small">{r.route}</td><td className="small mono">{r.model}</td><td className="small">{r.term}</td><td className="num">{r.sample}</td><td>{r.mentioned ? <Badge tone="success">Có</Badge> : <Badge>Không</Badge>}</td></tr>)}</tbody></table></Card>}
      {tab === 'Responses' && <div className="col">{last.responses.filter((r) => r.sample === 1).slice(0, 12).map((r, i) => <Card key={i}><div className="row between"><span className="strong">{r.engine}</span><span className="small muted">{r.term}</span></div><p className="small secondary" style={{ marginTop: 6 }}>{r.text}</p>{r.route === 'Local CLI' && <Badge tone="ai">Model memory, không phải trích dẫn live</Badge>}</Card>)}</div>}
    </>
  );
}

function Mentions() {
  const project = useProject();
  const [domain, setDomain] = useState(new URL(project.url).hostname);
  return (
    <Card title="Tra cứu lượt nhắc đến">
      <div className="row">
        <Input value={domain} onChange={(e) => setDomain(e.target.value)} />
        <button className="btn" onClick={() => toast('Chưa có tích hợp tra cứu lượt nhắc đến', true)}><Search />Tra cứu</button>
      </div>
      <Empty>Chưa có dữ liệu lượt nhắc đến.</Empty>
    </Card>
  );
}
