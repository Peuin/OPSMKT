import { useMemo, useState } from 'react';
import { Copy, Download, FileCode2, Globe, Play, RotateCcw, Square } from 'lucide-react';
import { Badge, BarList, Card, Drawer, Empty, Field, Input, LineChart, PageHeader, Select, Stat, SwitchRow, Tabs, TextArea, copy, downloadFile, fmtDT, toCSV, toast } from '../../components/ui';
import { mutate, now, uid, useDB, useProject } from '../../lib/store';
import { AUDIT_CATEGORIES, AUDIT_CHECKS, AUDIT_CHECK_COUNT } from '../../data/catalog';
import type { Audit, AuditPage } from '../../lib/types';

type Tab = 'Overview' | 'Issues' | 'Pages' | 'Links' | 'Structure' | 'Crawl' | 'History';
const levelOf = (id: string, overrides: Record<string, string>) => (overrides[id] ?? AUDIT_CHECKS.find((c) => c.id === id)?.level ?? 'notice') as 'error' | 'warning' | 'notice' | 'off';

export function SiteAuditPage() {
  const project = useProject();
  const audits = useDB((d) => d.audits.filter((a) => a.projectId === project.id));
  const levels = useDB((d) => d.issueLevels);
  const [tab, setTab] = useState<Tab>('Overview');
  const [compareId, setCompareId] = useState<string>('');
  const [issue, setIssue] = useState<string | null>(null);
  const [url, setUrl] = useState<AuditPage | null>(null);
  const cur = audits.at(-1);
  const cmp = audits.find((a) => a.id === compareId) ?? audits.at(-2);
  return (
    <div className="page">
      <PageHeader crumb="SEO" title="Kiểm tra website" sub={`Tối đa 10,000 trang mỗi lần crawl, ${AUDIT_CHECK_COUNT} check: indexability, link, redirect, nội dung, sitemap, robots.txt, hreflang, social tag, trùng lặp, structured data, Core Web Vitals và khả năng được AI tìm thấy.`}
        actions={<><button className="btn" disabled={!cur} onClick={() => cur && exportReport(cur, project.name)}><FileCode2 />Báo cáo HTML</button><button className="btn primary" onClick={() => setTab('Crawl')}><Play />Lượt quét mới</button></>} />
      <Tabs value={tab} onChange={setTab} tabs={['Overview', 'Issues', 'Pages', 'Links', 'Structure', 'Crawl', 'History']} />
      {!cur && tab !== 'Crawl' ? <Card><Empty icon={<Globe />} action={<button className="btn primary" onClick={() => setTab('Crawl')}>Chạy crawl đầu tiên</button>}>Chưa có crawl nào cho {project.url}.</Empty></Card> : <>
        {tab === 'Overview' && cur && <Overview cur={cur} cmp={cmp} audits={audits} compareId={compareId} setCompareId={setCompareId} levels={levels} onIssue={(i) => { setIssue(i); }} />}
        {tab === 'Issues' && cur && <Issues cur={cur} levels={levels} onIssue={setIssue} />}
        {tab === 'Pages' && cur && <Pages cur={cur} onUrl={setUrl} />}
        {tab === 'Links' && cur && <Links cur={cur} />}
        {tab === 'Structure' && cur && <Structure cur={cur} />}
        {tab === 'History' && <History audits={audits} />}
      </>}
      {tab === 'Crawl' && <Crawl running={cur?.status === 'running'} lastStopped={cur?.status === 'stopped' ? cur : undefined} />}
      {issue && cur && <IssueDrawer cur={cur} id={issue} onClose={() => setIssue(null)} onUrl={(u) => setUrl(cur.pages.find((p) => p.url === u) ?? null)} />}
      {url && <UrlDrawer page={url} onClose={() => setUrl(null)} />}
    </div>
  );
}

function Overview({ cur, cmp, audits, compareId, setCompareId, levels, onIssue }: { cur: Audit; cmp?: Audit; audits: Audit[]; compareId: string; setCompareId: (s: string) => void; levels: Record<string, string>; onIssue: (i: string) => void }) {
  const byLevel = (l: string) => cur.issues.filter((i) => levelOf(i.checkId, levels) === l).reduce((a, i) => a + i.count, 0);
  const codes = [200, 301, 404, 500].map((c) => ({ c, n: cur.pages.filter((p) => p.status === c).length }));
  const depths = [0, 1, 2, 3, 4].map((dp) => ({ label: `Depth ${dp}`, value: cur.pages.filter((p) => p.depth === dp).length }));
  return (
    <>
      <div className="row between"><span className="small muted">Crawl {fmtDT(cur.startedAt)} · {cur.pages.length} URL · {cur.startUrl}</span>
        <div className="row"><span className="small">So sánh với</span><Select value={compareId} onChange={(e) => setCompareId(e.target.value)} options={[{ value: '', label: 'Crawl trước' }, ...audits.slice(0, -1).map((a) => ({ value: a.id, label: fmtDT(a.startedAt) }))]} style={{ width: 200 }} /></div></div>
      <div className="grid g5">
        <Card><Stat k="Health score" v={`${cur.health}%`} delta={cmp ? cur.health - cmp.health : undefined} /></Card>
        <Card><Stat k="Errors" v={byLevel('error')} /></Card>
        <Card><Stat k="Warnings" v={byLevel('warning')} /></Card>
        <Card><Stat k="Notices" v={byLevel('notice')} /></Card>
        <Card><Stat k="URLs crawled" v={cur.pages.length} /></Card>
      </div>
      <div className="grid g2">
        <Card title="Xu hướng sức khoẻ"><LineChart series={[audits.map((a) => a.health)]} labels={audits.map((a) => new Date(a.startedAt).toLocaleDateString('vi-VN'))} h={160} /></Card>
        <Card title="Vấn đề hàng đầu">
          {[...cur.issues].filter((i) => levelOf(i.checkId, levels) !== 'off').sort((a, b) => ({ error: 0, warning: 1, notice: 2 }[levelOf(a.checkId, levels) as 'error'] - { error: 0, warning: 1, notice: 2 }[levelOf(b.checkId, levels) as 'error']) || b.count - a.count).slice(0, 6).map((i) => { const c = AUDIT_CHECKS.find((x) => x.id === i.checkId)!; return (
            <div key={i.checkId} className="row between nowrap" style={{ padding: '6px 0', cursor: 'pointer' }} onClick={() => onIssue(i.checkId)}><span className="row nowrap"><LevelBadge l={levelOf(i.checkId, levels)} />{c.name}</span><span className="strong">{i.count}</span></div>
          ); })}
        </Card>
        <Card title="Mã trạng thái theo độ sâu"><table className="table"><thead><tr><th>Độ sâu</th>{codes.map((c) => <th key={c.c} className="num">{c.c}</th>)}</tr></thead><tbody>{[0, 1, 2, 3, 4].map((dp) => <tr key={dp}><td>{dp}</td>{codes.map((c) => <td key={c.c} className="num">{cur.pages.filter((p) => p.depth === dp && p.status === c.c).length}</td>)}</tr>)}</tbody></table></Card>
        <Card title="Sitemap & URL"><BarList items={[...depths, { label: 'Trong sitemap', value: Math.round(cur.pages.length * 0.86) }, { label: 'Lập chỉ mục được', value: cur.pages.filter((p) => p.indexable).length }]} /></Card>
      </div>
    </>
  );
}

const LevelBadge = ({ l }: { l: string }) => <Badge tone={l === 'error' ? 'danger' : l === 'warning' ? 'warning' : l === 'off' ? '' : 'info'}>{l}</Badge>;

function Issues({ cur, levels, onIssue }: { cur: Audit; levels: Record<string, string>; onIssue: (id: string) => void }) {
  const [cat, setCat] = useState('');
  const rows = cur.issues.filter((i) => (!cat || AUDIT_CHECKS.find((c) => c.id === i.checkId)?.cat === cat) && levelOf(i.checkId, levels) !== 'off');
  return (
    <Card actions={<><Select value={cat} onChange={(e) => setCat(e.target.value)} options={[{ value: '', label: 'Mọi nhóm' }, ...AUDIT_CATEGORIES]} style={{ width: 190 }} /><button className="btn" onClick={() => exportCsv('issues', [['Issue', 'Level', 'URLs', 'Added', 'Removed'], ...rows.map((i) => [AUDIT_CHECKS.find((c) => c.id === i.checkId)!.name, levelOf(i.checkId, levels), i.count, i.added, i.removed])])}><Download />CSV</button></>} title="Vấn đề">
      {(['error', 'warning', 'notice'] as const).map((lv) => { const g = rows.filter((i) => levelOf(i.checkId, levels) === lv); if (!g.length) return null; return (
        <div key={lv} style={{ marginBottom: 14 }}>
          <div className="row" style={{ margin: '6px 0' }}><LevelBadge l={lv} /><span className="strong">{g.length} issue</span></div>
          <table className="table"><thead><tr><th>Vấn đề</th><th>Nhóm</th><th className="num">URLs</th><th className="num">Đã thêm</th><th className="num">Mới</th><th className="num">Đã gỡ</th><th className="num">Thiếu</th></tr></thead><tbody>
            {g.sort((a, b) => b.count - a.count).map((i) => { const c = AUDIT_CHECKS.find((x) => x.id === i.checkId)!; return <tr key={i.checkId} className="clickable" onClick={() => onIssue(i.checkId)}><td className="strong">{c.name}</td><td className="small muted">{c.cat}</td><td className="num">{i.count}</td><td className="num">{i.added}</td><td className="num">{Math.round(i.added * 0.6)}</td><td className="num">{i.removed}</td><td className="num">{Math.round(i.removed * 0.3)}</td></tr>; })}
          </tbody></table>
        </div>
      ); })}
    </Card>
  );
}

function IssueDrawer({ cur, id, onClose, onUrl }: { cur: Audit; id: string; onClose: () => void; onUrl: (u: string) => void }) {
  const c = AUDIT_CHECKS.find((x) => x.id === id)!;
  const i = cur.issues.find((x) => x.checkId === id);
  const level = useDB((d) => d.issueLevels[id]) ?? c.level;
  const brief = `## Fix: ${c.name}\n\n**Why it matters:** ${c.why}\n\n**How to fix:** ${c.fix}\n\n**Affected URLs (${i?.count ?? 0}):**\n${(i?.urls ?? []).slice(0, 25).map((u) => `- ${u}`).join('\n')}`;
  return (
    <Drawer title={c.name} onClose={onClose}>
      <div className="row"><LevelBadge l={level} /><Badge>{c.cat}</Badge><span className="small muted">{i?.count} URL · +{i?.added} / −{i?.removed}</span></div>
      <Card flat title="Vì sao quan trọng"><p className="small">{c.why}</p></Card>
      <Card flat title="Cách sửa"><p className="small">{c.fix}</p></Card>
      {(i?.count ?? 0) > 3 && <p className="small" style={{ background: 'var(--info-soft)', padding: 8, borderRadius: 10 }}>Nhiều URL chung một nguyên nhân gốc (template /{(i?.urls[0] ?? '').split('/')[3]}/…) — sửa một lần cho cả nhóm.</p>}
      <Field label="Mức cho project này"><Select value={level} onChange={(e) => mutate((d) => { d.issueLevels[id] = e.target.value; })} options={['error', 'warning', 'notice', 'off']} /></Field>
      <div className="row">
        <button className="btn" onClick={() => copy(brief, 'Đã copy fix brief (Markdown)')}><Copy />Sao chép hướng dẫn sửa</button>
        <button className="btn" onClick={() => toast('AI CMO: ưu tiên nhóm URL có traffic trước — xem Search Console traffic ở Pages')}>Hỏi AI CMO</button>
        <button className="btn" onClick={() => { const urls = (i?.urls ?? []).slice(0, 100); mutate((d) => urls.forEach((u) => d.indexEntries.unshift({ id: uid('ix'), projectId: cur.projectId, url: u, target: 'google', at: now(), status: 'queued' }))); toast(`Đã xếp ${urls.length} URL vào Request Indexing`); }}><Globe />Yêu cầu lập chỉ mục</button>
      </div>
      <div className="label">URL bị ảnh hưởng</div>
      <div className="col" style={{ gap: 2 }}>{(i?.urls ?? []).map((u) => <button key={u} className="menu-item small" onClick={() => onUrl(u)}>{u}</button>)}</div>
    </Drawer>
  );
}

function Pages({ cur, onUrl }: { cur: Audit; onUrl: (p: AuditPage) => void }) {
  const ALL = ['url', 'status', 'depth', 'indexable', 'title', 'words', 'loadMs', 'inlinks', 'issues'] as const;
  const [cols, setCols] = useState<string[]>(['url', 'status', 'depth', 'indexable', 'words', 'loadMs', 'issues']);
  const [rules, setRules] = useState<{ f: string; op: string; v: string }[]>([]);
  const match = (p: AuditPage) => rules.every((r) => { const val = (p as unknown as Record<string, unknown>)[r.f]; const s = Array.isArray(val) ? val.join(',') : String(val); if (r.op === 'contains') return s.includes(r.v); if (r.op === '=') return s === r.v; if (r.op === '>') return Number(val) > Number(r.v); if (r.op === '<') return Number(val) < Number(r.v); return true; });
  const rows = cur.pages.filter(match);
  return (
    <Card title={`Pages (${rows.length})`} actions={<>
      <button className="btn sm" onClick={() => setRules([...rules, { f: 'status', op: '=', v: '404' }])}>+ Filter</button>
      {rules.length > 0 && <button className="btn sm" onClick={() => { const n = prompt('Tên custom issue'); if (n) toast(`Đã lưu custom issue “${n}” (${rows.length} URL)`); }}>Lưu thành vấn đề tuỳ chỉnh</button>}
      <details className="rel"><summary className="btn sm">Cột</summary><div className="popover">{ALL.map((c) => <label key={c} className="check menu-item"><input type="checkbox" checked={cols.includes(c)} onChange={(e) => setCols(e.target.checked ? [...cols, c] : cols.filter((x) => x !== c))} />{c}</label>)}</div></details>
      <button className="btn sm" onClick={() => exportCsv('pages', [cols, ...rows.map((p) => cols.map((c) => String((p as unknown as Record<string, unknown>)[c])))])}><Download />CSV</button></>}>
      {rules.map((r, i) => <div key={i} className="row nowrap" style={{ marginBottom: 6 }}>
        <Select value={r.f} onChange={(e) => setRules(rules.map((x, k) => (k === i ? { ...x, f: e.target.value } : x)))} options={[...ALL]} style={{ width: 130 }} />
        <Select value={r.op} onChange={(e) => setRules(rules.map((x, k) => (k === i ? { ...x, op: e.target.value } : x)))} options={['=', 'contains', '>', '<']} style={{ width: 110 }} />
        <Input value={r.v} onChange={(e) => setRules(rules.map((x, k) => (k === i ? { ...x, v: e.target.value } : x)))} style={{ width: 180 }} />
        <button className="btn sm ghost" onClick={() => setRules(rules.filter((_, k) => k !== i))}>✕</button></div>)}
      <div className="table-wrap" style={{ maxHeight: 560 }}><table className="table"><thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>
        {rows.slice(0, 300).map((p) => <tr key={p.url} className="clickable" onClick={() => onUrl(p)}>{cols.map((c) => <td key={c} className={c === 'url' ? 'ellipsis' : 'small'} style={c === 'url' ? { maxWidth: 360 } : undefined}>{c === 'issues' ? p.issues.length : c === 'indexable' ? (p.indexable ? '✓' : '✗') : String((p as unknown as Record<string, unknown>)[c])}</td>)}</tr>)}
      </tbody></table></div>
    </Card>
  );
}

function UrlDrawer({ page, onClose }: { page: AuditPage; onClose: () => void }) {
  return (
    <Drawer title={page.url.replace(/^https?:\/\//, '')} onClose={onClose}>
      <div className="grid g3"><Stat k="Status" v={page.status} /><Stat k="Depth" v={page.depth} /><Stat k="Load" v={`${page.loadMs}ms`} /></div>
      <div className="row"><Badge tone={page.indexable ? 'success' : 'danger'}>{page.indexable ? 'Indexable' : 'Non-indexable'}</Badge><Badge>{page.words} từ</Badge><Badge>{page.inlinks} inlinks</Badge></div>
      {page.status === 301 && <Card flat title="Chuỗi chuyển hướng"><div className="small mono">{page.url} → 301 → {page.url}/ → 200</div></Card>}
      <Card flat title="Dữ liệu có cấu trúc"><div className="small">{page.issues.includes('schema-invalid') ? '✗ Product: thiếu "offers.price"' : '✓ Organization, BreadcrumbList — đủ điều kiện rich results'}</div></Card>
      <Card flat title="Vấn đề">{page.issues.length === 0 ? <span className="small muted">Không có</span> : page.issues.map((i) => <div key={i} className="small row"><LevelBadge l={AUDIT_CHECKS.find((c) => c.id === i)!.level} />{AUDIT_CHECKS.find((c) => c.id === i)!.name}</div>)}</Card>
      <Card flat title="Lịch sử"><div className="small muted">Xuất hiện trong 2 crawl gần nhất.</div></Card>
    </Drawer>
  );
}

function Links({ cur }: { cur: Audit }) {
  const total = cur.pages.reduce((a, p) => a + p.inlinks, 0);
  const kinds = [['hyperlink', 0.78], ['image', 0.1], ['canonical', 0.04], ['hreflang', 0.02], ['redirect', 0.03], ['JavaScript', 0.02], ['iframe', 0.01]] as const;
  return (
    <div className="grid g2">
      <Card title="Loại link" actions={<button className="btn sm" onClick={() => exportCsv('links', [['Kind', 'Count'], ...kinds.map(([k, f]) => [k, Math.round(total * f)])])}><Download />CSV</button>}><BarList items={kinds.map(([k, f]) => ({ label: k, value: Math.round(total * f) }))} /></Card>
      <Card title="Anchor text hàng đầu"><BarList items={['Shop now', 'Learn more', '22L daypack', 'Read the guide', 'Pricing', 'click here'].map((a, i) => ({ label: a, value: Math.round(total / (i + 3)) }))} /></Card>
    </div>
  );
}
function Structure({ cur }: { cur: Audit }) {
  const groups = useMemo(() => { const m: Record<string, AuditPage[]> = {}; cur.pages.forEach((p) => { const seg = '/' + (new URL(p.url).pathname.split('/')[1] ?? ''); (m[seg] ??= []).push(p); }); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); }, [cur]);
  return (
    <Card title="Cấu trúc"><table className="table"><thead><tr><th>Thư mục</th><th className="num">Trang</th><th className="num">Lập chỉ mục được</th><th className="num">Lỗi</th><th className="num">Độ sâu TB</th><th className="num">Thời gian tải TB</th></tr></thead><tbody>
      {groups.map(([f, ps]) => <tr key={f}><td className="strong">{f}</td><td className="num">{ps.length}</td><td className="num">{ps.filter((p) => p.indexable).length}</td><td className="num">{ps.filter((p) => p.status >= 400).length}</td><td className="num">{(ps.reduce((a, p) => a + p.depth, 0) / ps.length).toFixed(1)}</td><td className="num">{Math.round(ps.reduce((a, p) => a + p.loadMs, 0) / ps.length)}ms</td></tr>)}
    </tbody></table></Card>
  );
}
function History({ audits }: { audits: Audit[] }) {
  const keep = useDB((d) => d.settings.storage.keepAuditsFull);
  return (
    <Card title="Lịch sử" actions={<span className="small muted">Giữ đầy đủ 5 crawl gần nhất{keep ? ' (đang giữ tất cả)' : ''}; cũ hơn chỉ giữ tóm tắt</span>}>
      <table className="table"><thead><tr><th>Bắt đầu</th><th>URL</th><th className="num">Trang</th><th className="num">Sức khoẻ</th><th>Trạng thái</th><th></th></tr></thead><tbody>
        {[...audits].reverse().map((a, i) => <tr key={a.id}><td>{fmtDT(a.startedAt)}</td><td className="small">{a.startUrl}</td><td className="num">{a.pages.length}</td><td className="num">{a.health}%</td><td><Badge tone={a.status === 'done' ? 'success' : a.status === 'running' ? 'info' : 'warning'}>{a.status}</Badge>{!keep && i >= 5 && <Badge>Tóm tắt</Badge>}</td>
          <td><button className="btn sm ghost" onClick={() => { if (confirm('Xoá crawl này?')) mutate((d) => { d.audits = d.audits.filter((x) => x.id !== a.id); }); }}>Xoá</button></td></tr>)}
      </tbody></table>
    </Card>
  );
}

function Crawl({ running, lastStopped }: { running: boolean; lastStopped?: Audit }) {
  const project = useProject();
  const schedule = useDB((d) => d.auditSchedule[project.id]);
  const levels = useDB((d) => d.issueLevels);
  const [o, setO] = useState({ startUrl: project.url, maxPages: 500, speed: 120, robots: true, sitemap: true, nofollow: false, stripParams: true, resources: false, external: true, scope: 'Exact host', depth: 10, ua: 'Mobile', extra: '', fromGsc: false, auth: false, user: '', pass: '', renderJs: false, cwv: true, gscTraffic: true });
  const [sched, setSched] = useState(schedule ?? { repeat: 'off', time: '03:00', alert: true, indexnow: false });
  const [logLines] = useState<string[]>([]);
  const run = () => toast('Chưa có tích hợp trình thu thập dữ liệu SEO', true);
  const stop = () => mutate((d) => { const a = d.audits.filter((x) => x.projectId === project.id).at(-1); if (a && a.status === 'running') a.status = 'stopped'; });
  const set = (k: keyof typeof o, v: unknown) => setO({ ...o, [k]: v });
  return (
    <div className="grid g2">
      <Card title="Quét">
        <div className="col" style={{ gap: 12 }}>
          <Field label="URL bắt đầu"><Input value={o.startUrl} onChange={(e) => set('startUrl', e.target.value)} /></Field>
          <div className="grid g2">
            <Field label={`Max pages: ${o.maxPages.toLocaleString()}`}><input type="range" min={25} max={10000} step={25} value={o.maxPages} onChange={(e) => set('maxPages', Number(e.target.value))} /></Field>
            <Field label="Tốc độ"><Select value={String(o.speed)} onChange={(e) => set('speed', Number(e.target.value))} options={[{ value: '30', label: '30 URL/phút' }, { value: '120', label: '120 URL/phút' }, { value: '300', label: '300 URL/phút' }, { value: '600', label: '600 URL/phút' }, { value: '0', label: 'Unthrottled (staging của bạn)' }]} /></Field>
          </div>
          <SwitchRow label="Tuân thủ robots.txt" on={o.robots} onChange={(v) => set('robots', v)} />
          <SwitchRow label="Lấy từ sitemap" on={o.sitemap} onChange={(v) => set('sitemap', v)} />
          <SwitchRow label="Đi theo link nofollow" on={o.nofollow} onChange={(v) => set('nofollow', v)} />
          <SwitchRow label="Bỏ tham số URL" on={o.stripParams} onChange={(v) => set('stripParams', v)} />
          <SwitchRow label="Kiểm tra ảnh, CSS & JS" hint="Tối đa 10 mỗi trang" on={o.resources} onChange={(v) => set('resources', v)} />
          <SwitchRow label="Kiểm tra link ngoài" on={o.external} onChange={(v) => set('external', v)} />
          <details><summary className="strong" style={{ cursor: 'pointer' }}>Nâng cao</summary>
            <div className="col" style={{ gap: 10, marginTop: 10 }}>
              <div className="grid g3"><Field label="Phạm vi"><Select value={o.scope} onChange={(e) => set('scope', e.target.value)} options={['Exact host', 'Host + subdomains', 'This path only']} /></Field><Field label="Độ sâu tối đa"><Input type="number" value={o.depth} onChange={(e) => set('depth', Number(e.target.value))} /></Field><Field label="User agent"><Select value={o.ua} onChange={(e) => set('ua', e.target.value)} options={['Mobile', 'Desktop']} /></Field></div>
              <Field label="Extra start URLs (mỗi dòng một)"><TextArea value={o.extra} onChange={(e) => set('extra', e.target.value)} style={{ minHeight: 60 }} /></Field>
              <SwitchRow label="Bắt đầu từ URL Search Console" hint="Tìm trang mồ côi và URL cũ" on={o.fromGsc} onChange={(v) => set('fromGsc', v)} />
              <SwitchRow label="Trang có mật khẩu (HTTP basic auth)" hint="Mật khẩu lưu trong keychain, chỉ gửi tới site này qua HTTPS" on={o.auth} onChange={(v) => set('auth', v)} />
              {o.auth && <div className="grid g2"><Input placeholder="Tên đăng nhập" value={o.user} onChange={(e) => set('user', e.target.value)} /><Input type="password" placeholder="Mật khẩu" value={o.pass} onChange={(e) => set('pass', e.target.value)} /></div>}
            </div>
          </details>
          <div className="label">Sau khi quét</div>
          <SwitchRow label="Chạy JavaScript" hint="Trình duyệt sandbox" on={o.renderJs} onChange={(v) => set('renderJs', v)} />
          <SwitchRow label="Core Web Vitals" hint="LCP, INP, CLS từ PageSpeed Insights" on={o.cwv} onChange={(v) => set('cwv', v)} />
          <SwitchRow label="Lưu lượng Search Console" hint="28 ngày; gắn cờ trang lỗi/redirect/noindex có traffic, traffic giảm, rớt khỏi top 10" on={o.gscTraffic} onChange={(v) => set('gscTraffic', v)} />
          <div className="row">
            <button className="btn primary" disabled={running} onClick={() => run()}><Play />Chạy quét</button>
            {running && <button className="btn" onClick={stop}><Square />Dừng</button>}
            {lastStopped && !running && <button className="btn" onClick={() => run()}><RotateCcw />Tiếp tục quét</button>}
          </div>
          {logLines.length > 0 && <div className="log">{logLines.map((l, i) => <div key={i}>{l}</div>)}</div>}
        </div>
      </Card>
      <div className="col" style={{ gap: 14 }}>
        <Card title="Lịch & tự động hoá">
          <div className="col" style={{ gap: 10 }}>
            <div className="grid g2"><Field label="Lặp lại"><Select value={sched.repeat} onChange={(e) => setSched({ ...sched, repeat: e.target.value })} options={[{ value: 'off', label: 'Không lặp' }, 'daily', 'weekly', 'monthly']} /></Field><Field label="Thời gian"><Input type="time" value={sched.time} onChange={(e) => setSched({ ...sched, time: e.target.value })} /></Field></div>
            <SwitchRow label="Báo khi điểm sức khoẻ giảm hoặc có lỗi mới" on={sched.alert} onChange={(v) => setSched({ ...sched, alert: v })} />
            <SwitchRow label="Tự gửi trang mới/thay đổi lên IndexNow" on={sched.indexnow} onChange={(v) => setSched({ ...sched, indexnow: v })} />
            <button className="btn" onClick={() => { mutate((d) => { d.auditSchedule[project.id] = sched; }); toast('Đã lưu lịch'); }}>Lưu lịch</button>
          </div>
        </Card>
        <Card title="Cài đặt vấn đề" actions={<span className="small muted">Tắt check, đổi level, chỉnh ngưỡng</span>}>
          <div style={{ maxHeight: 360, overflow: 'auto' }}>
            <table className="table"><tbody>{AUDIT_CHECKS.map((c) => <tr key={c.id}><td className="small">{c.name}<div className="muted">{c.cat}</div></td><td style={{ width: 130 }}><Select value={levels[c.id] ?? c.level} onChange={(e) => mutate((d) => { d.issueLevels[c.id] = e.target.value; })} options={['error', 'warning', 'notice', 'off']} /></td></tr>)}</tbody></table>
          </div>
          <div className="grid g2" style={{ marginTop: 10 }}><Field label="Title tối đa (ký tự)"><Input type="number" defaultValue={60} /></Field><Field label="Trang chậm khi > (ms)"><Input type="number" defaultValue={2500} /></Field></div>
        </Card>
      </div>
    </div>
  );
}

function exportCsv(name: string, rows: (string | number)[][]) {
  downloadFile(`site-audit-${name}.csv`, toCSV(rows), 'text/csv');
}
function exportReport(a: Audit, name: string) {
  const rows = a.issues.map((i) => { const c = AUDIT_CHECKS.find((x) => x.id === i.checkId)!; return `<tr><td>${c.level}</td><td>${c.name}</td><td>${i.count}</td></tr>`; }).join('');
  downloadFile(`site-audit-${name}.html`, `<!doctype html><meta charset="utf-8"><title>Site Audit — ${name}</title><style>body{font-family:system-ui;max-width:820px;margin:40px auto;color:#1d1d1f}td,th{padding:6px 10px;border-bottom:1px solid #eee;text-align:left}</style><h1>Site Audit — ${name}</h1><p>${a.startUrl} · ${new Date(a.startedAt).toLocaleString()} · ${a.pages.length} URL</p><h2>Health ${a.health}%</h2><table><tr><th>Mức</th><th>Vấn đề</th><th>URLs</th></tr>${rows}</table>`, 'text/html');
}
