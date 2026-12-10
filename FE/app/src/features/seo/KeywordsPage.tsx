import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, FileText, ListOrdered, Search, Sparkles } from 'lucide-react';
import { Badge, Card, Empty, Field, Modal, PageHeader, Select, Tabs, TextArea, downloadFile, fmtNum, toCSV, toast } from '../../components/ui';
import { getDB, mutate, useDB, useProject } from '../../lib/store';
import { COUNTRIES, LANGUAGES } from '../../data/catalog';
import { clusterKeywords } from '../../lib/sim';
import type { Keyword } from '../../lib/types';

export function confirmPaid(cost: number, what: string): boolean {
  const s = getDB().settings.dfs;
  const key = s.keys.find((k) => k.id === s.activeId) ?? s.keys[0];
  if (!key) return true;
  if (key.balance < cost) { toast(`Số dư DataForSEO không đủ ($${key.balance.toFixed(2)}) — Add credit`, true); return false; }
  const ok = confirm(`${what}\nChi phí ước tính: $${cost.toFixed(3)}\nSố dư (${key.name}): $${key.balance.toFixed(2)}\n\nTiếp tục?`);
  if (ok) mutate((d) => { const k = d.settings.dfs.keys.find((x) => x.id === key.id)!; k.balance = +(k.balance - cost).toFixed(3); });
  return ok;
}

export function KeywordsPage() {
  const project = useProject();
  const saved = useDB((d) => d.keywords.filter((k) => k.projectId === project.id));
  const nav = useNavigate();
  const [view, setView] = useState<'planner' | 'cluster' | 'saved'>('planner');
  const [seeds, setSeeds] = useState(project.seedKeywords.join('\n'));
  const [country, setCountry] = useState('United States');
  const [lang, setLang] = useState('English');
  const [results] = useState<Keyword[]>(saved);
  const [sort, setSort] = useState<keyof Keyword>('volume');
  const [intent, setIntent] = useState('');
  const [paste, setPaste] = useState(false);
  const clusters = useMemo(() => clusterKeywords(results), [results]);
  const isSaved = (k: Keyword) => saved.some((s) => s.keyword === k.keyword && s.saved);
  const toggleSave = (k: Keyword) => mutate((d) => { const ex = d.keywords.find((x) => x.projectId === project.id && x.keyword === k.keyword); if (ex) ex.saved = !ex.saved; else d.keywords.push({ ...k, saved: true }); });
  const discover = () => toast('Chưa có tích hợp DataForSEO', true);
  const rows = results.filter((k) => !intent || k.intent === intent).sort((a, b) => (typeof a[sort] === 'number' ? (b[sort] as number) - (a[sort] as number) : String(a[sort]).localeCompare(String(b[sort]))));
  const table = (list: Keyword[]) => (
    <table className="table"><thead><tr>{(['keyword', 'volume', 'kd', 'cpc', 'intent'] as const).map((k) => <th key={k} className={`sortable ${k !== 'keyword' && k !== 'intent' ? 'num' : ''}`} onClick={() => setSort(k)}>{{ keyword: 'Keyword', volume: 'Volume', kd: 'Difficulty', cpc: 'CPC', intent: 'Intent' }[k]}{sort === k ? ' ▼' : ''}</th>)}<th></th></tr></thead><tbody>
      {list.map((k) => <tr key={k.id}><td className="strong">{k.keyword}</td><td className="num">{fmtNum(k.volume)}</td><td className="num"><span className="row nowrap" style={{ justifyContent: 'flex-end' }}><span className="progress" style={{ width: 40 }}><span style={{ width: `${k.kd}%`, background: k.kd > 60 ? 'var(--danger)' : k.kd > 35 ? 'var(--warning)' : 'var(--success)' }} /></span>{k.kd}</span></td><td className="num">${k.cpc}</td><td><Badge>{k.intent}</Badge></td>
        <td><div className="row nowrap"><button className="btn sm icon ghost" title="SERP" onClick={() => nav(`/app/research/serp?kw=${encodeURIComponent(k.keyword)}`)}><ListOrdered /></button><button className="btn sm icon ghost" title="Brief nội dung" onClick={() => nav(`/app/research/brief?kw=${encodeURIComponent(k.keyword)}`)}><FileText /></button><button className="btn sm icon ghost" title="Lưu" onClick={() => toggleSave(k)}>{isSaved(k) ? <BookmarkCheck /> : <Bookmark />}</button></div></td></tr>)}
    </tbody></table>
  );
  return (
    <div className="page">
      <PageHeader crumb="SEO" title="Khám phá từ khoá" sub="Ý tưởng keyword, volume Google Keyword Planner (qua DataForSEO key của bạn), độ khó, CPC, intent; gom cụm chủ đề bằng AI local. Cụm đã lưu đưa sang Content Machine hoặc Competitor Research." />
      <Tabs value={view} onChange={setView} tabs={[{ id: 'planner', label: 'Kế hoạch từ khoá' }, { id: 'cluster', label: 'Cụm từ khoá' }, { id: 'saved', label: `Saved Keywords (${saved.filter((s) => s.saved).length})` }]} />
      {view !== 'saved' && (
        <Card>
          <div className="grid" style={{ gridTemplateColumns: '1fr 180px 160px auto', alignItems: 'end' }}>
            <Field label="Seed keywords (mỗi dòng một)"><TextArea value={seeds} onChange={(e) => setSeeds(e.target.value)} style={{ minHeight: 60 }} /></Field>
            <Field label="Quốc gia"><Select value={country} onChange={(e) => setCountry(e.target.value)} options={COUNTRIES} /></Field>
            <Field label="Ngôn ngữ"><Select value={lang} onChange={(e) => setLang(e.target.value)} options={LANGUAGES} /></Field>
            <div className="col"><button className="btn primary" onClick={discover}><Search />Tìm từ khóa</button><button className="btn" onClick={() => setPaste(true)}>Dán danh sách</button></div>
          </div>
        </Card>
      )}
      {view === 'planner' && (results.length === 0 ? <Card><Empty>Chạy discovery hoặc dán danh sách keyword.</Empty></Card> : (
        <Card title={`${rows.length} keyword`} actions={<><Select value={intent} onChange={(e) => setIntent(e.target.value)} options={[{ value: '', label: 'Mọi intent' }, 'Informational', 'Commercial', 'Transactional', 'Navigational']} style={{ width: 170 }} /><button className="btn sm" onClick={() => downloadFile('keywords.csv', toCSV([['Keyword', 'Volume', 'KD', 'CPC', 'Intent'], ...rows.map((k) => [k.keyword, k.volume, k.kd, k.cpc, k.intent])]), 'text/csv')}>CSV</button></>}>{table(rows)}</Card>
      ))}
      {view === 'cluster' && (results.length === 0 ? <Card><Empty>Chưa có keyword để gom cụm.</Empty></Card> : (
        <div className="grid g2">
          {Object.entries(clusters).map(([name, ks]) => (
            <Card key={name} title={<span className="row">{name}<Badge>{ks.length}</Badge><Badge tone="ai">{ks[0].intent}</Badge></span>} actions={<>
              <span className="small muted">{fmtNum(ks.reduce((a, k) => a + k.volume, 0))} vol</span>
              <button className="btn sm" onClick={() => { mutate((d) => ks.forEach((k) => { const ex = d.keywords.find((x) => x.projectId === project.id && x.keyword === k.keyword); if (ex) { ex.saved = true; ex.cluster = name; } else d.keywords.push({ ...k, saved: true, cluster: name }); })); toast('Đã lưu cụm'); }}><Bookmark />Lưu cụm</button>
              <Link className="btn sm" to="/app/content/new" state={{ repurposeText: undefined }} onClick={() => sessionStorage.setItem('opsmkt.brief', `Viết bài cho cụm “${name}”: ${ks.map((k) => k.keyword).join(', ')}`)}><Sparkles />Nội dung</Link></>}>
              <div className="row">{ks.sort((a, b) => b.volume - a.volume).map((k) => <span key={k.id} className="badge">{k.keyword} · {fmtNum(k.volume)}</span>)}</div>
            </Card>
          ))}
        </div>
      ))}
      {view === 'saved' && (saved.filter((s) => s.saved).length === 0 ? <Card><Empty>Chưa lưu keyword nào.</Empty></Card> : <Card>{table(saved.filter((s) => s.saved))}</Card>)}
      {paste && <PasteModal onClose={() => setPaste(false)} onDone={(list) => { setSeeds(list.join('\n')); setPaste(false); }} />}
    </div>
  );
}
function PasteModal({ onClose, onDone }: { onClose: () => void; onDone: (l: string[]) => void }) {
  const [t, setT] = useState('');
  return <Modal title="Dán danh sách keyword" onClose={onClose} footer={<button className="btn primary" onClick={() => onDone(t.split('\n').map((x) => x.trim()).filter(Boolean))}>Dùng danh sách</button>}><TextArea value={t} onChange={(e) => setT(e.target.value)} style={{ minHeight: 200 }} placeholder="mỗi dòng một keyword" /></Modal>;
}
