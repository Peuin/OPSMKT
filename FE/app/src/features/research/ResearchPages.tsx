import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, FileText, ExternalLink, Image, LoaderCircle, Palette, Search, Sparkles } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, TextArea, copy, fmtDT, toast } from '../../components/ui';
import { useProject } from '../../lib/store';
import { type BriefFields } from '../../services/briefs';
import { hasSupabase } from '../../services/supabase';
import { COUNTRIES } from '../../data/catalog';
import { searchCompetitors, genContentBrief, genBriefFields } from '../../services/serp';

import { useSession } from '../auth/session';
import { useResearchHistory, type SerpResearch } from './researchHistory';
import { saveDesignBrief } from './designBrief';

function HistoryList({ title, children }: { title: string; children: ReactNode }) {
  return <Card title={title}><div className="col" style={{ gap: 6, maxHeight: 260, overflowY: 'auto' }}>{children}</div></Card>;
}

function useHistoryScope() {
  const project = useProject();
  const { user } = useSession();
  return `${user?.id ?? 'local'}.${project.id}`;
}

export function SerpPage() {
  const scope = useHistoryScope();
  return <SerpResearchPage key={scope} scope={scope} />;
}

function SerpResearchPage({ scope }: { scope: string }) {
  const [params] = useSearchParams();
  const [keyword, setKeyword] = useState(params.get('kw') ?? '');
  const [market, setMarket] = useState('Vietnam');
  const [result, setResult] = useState<SerpResearch>();
  const history = useResearchHistory<SerpResearch>(scope, 'serp');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const examples = ['Sản xuất video bất động sản', 'Dịch vụ quản lý nội dung TikTok', 'Chụp ảnh và dựng video dự án'];

  async function run() {
    const query = keyword.trim();
    if (!query || busy) return;
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const research = { keyword: query, market, report: await searchCompetitors(query, market) };
      setResult(research);
      try { history.save(research); } catch { toast('Không lưu được lịch sử SERP trên trình duyệt.', true); }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page serp-dashboard">
      <PageHeader crumb="Nghiên cứu đối thủ" title="Tìm đối thủ bằng AI"
        sub="Tìm các công ty đang bán dịch vụ sản xuất nội dung theo từ khóa và thị trường." />
      <Card className="serp-search">
        <form className="serp-form" onSubmit={(event) => { event.preventDefault(); void run(); }}>
          <Field label="Từ khóa"><Input value={keyword} maxLength={160} required placeholder="Ví dụ: sản xuất video TikTok bất động sản" onChange={(e) => setKeyword(e.target.value)} /></Field>
          <Field label="Thị trường"><Select value={market} onChange={(e) => setMarket(e.target.value)}
            options={[{ value: 'Vietnam', label: 'Việt Nam' }, { value: 'Global', label: 'Toàn cầu' }, ...COUNTRIES.filter((country) => !['Vietnam', 'Global'].includes(country))]} /></Field>
          <button className="btn primary" disabled={busy || !keyword.trim()}>{busy ? <LoaderCircle className="serp-spinner" aria-hidden="true" /> : <Sparkles />}{busy ? 'Đang tìm…' : 'Tìm đối thủ'}</button>
        </form>
      </Card>
      {error && <Card className="serp-feedback"><div role="alert"><strong>Chưa thể hoàn tất tìm kiếm</strong><p>{error}</p></div>
        <button className="btn" disabled={!keyword.trim()} onClick={() => void run()}>Thử lại</button>
      </Card>}
      {busy && <section className="serp-report" aria-busy="true">
        <Card className="serp-feedback">
          <div className="row" role="status">
            <LoaderCircle className="serp-spinner" aria-hidden="true" />
            <div><strong>Đang nghiên cứu thị trường</strong><p>Qwen đang tìm công ty và đối chiếu các trang dịch vụ.</p></div>
          </div>
        </Card>
        <div className="serp-company-grid" aria-hidden="true">
          {[0, 1, 2].map((card) => <Card key={card} className="serp-company serp-skeleton">
            <div /><div /><div />
          </Card>)}
        </div>
      </section>}
      {!result && !error && !busy && <Card className="serp-start" title="Từ khóa gợi ý">
        <div className="row">{examples.map((example) => <button type="button" className="btn sm" key={example} onClick={() => setKeyword(example)}><Search />{example}</button>)}</div>
      </Card>}
      {history.entries.length > 0 && <HistoryList title="Lịch sử SERP">
        {history.entries.map((entry) => <button className="btn ghost small" key={entry.id} disabled={busy}
          onClick={() => { setKeyword(entry.keyword); setMarket(entry.market); setResult(entry); setError(''); }}>
          <span className="grow ellipsis">{entry.keyword}</span><span className="muted">{fmtDT(entry.savedAt)}</span>
        </button>)}
      </HistoryList>}
      {result && <section className="serp-report">
        <Card title={result.keyword} actions={<>
          <Badge tone="info">{result.report.companies.length} công ty có nguồn</Badge>
          <Link className="btn sm primary" to={`/app/research/brief?${new URLSearchParams({ kw: result.keyword })}`} state={result}><FileText />Tạo brief nội dung</Link>
        </>}>
          <p className="small muted">{result.market === 'Vietnam' ? 'Việt Nam' : result.market === 'Global' ? 'Toàn cầu' : result.market}</p>
          {result.report.summary && <p>{result.report.summary}</p>}
          {!result.report.companies.length && <Empty>Chưa tìm được trang dịch vụ phù hợp. Thử từ khóa hoặc thị trường khác.</Empty>}
        </Card>
        <div className="serp-company-grid">
          {result.report.companies.map((company) => <Card key={company.sourceUrl} className="serp-company">
            {company.imageUrl && <img className="serp-company-image" src={company.imageUrl} alt={`Minh họa dịch vụ của ${company.name}`} loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}
            <h3>{company.name}</h3>
            <p>{company.service}</p>
            <p className="small muted">{company.match}</p>
            <div className="row">
              <a className="btn sm" href={company.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink />Trang dịch vụ</a>
              {company.imageUrl && <a className="btn sm" href={company.imageUrl} target="_blank" rel="noreferrer"><Image />Link ảnh</a>}
            </div>
          </Card>)}
        </div>
      </section>}
    </div>
  );
}

export function BriefPage() {
  const scope = useHistoryScope();
  const location = useLocation();
  return <BriefEditorPage key={`${scope}.${location.key}`} scope={scope} />;
}

function BriefEditorPage({ scope }: { scope: string }) {
  const project = useProject(); 
  const navigate = useNavigate();
  const [designFields, setDesignFields] = useState<BriefFields | null>(null);
  const [sending, setSending] = useState(false);
  async function sendToDesign() {
    if (!designFields || !designFields.message.trim() || sending) return;
    const id = savedId ?? crypto.randomUUID();
    setSavedId(id);
    setSending(true);
    try {
      history.save({ keyword: briefKeyword, brief, research }, id);
      const { record, version } = await saveDesignBrief(project.id, id, briefKeyword, brief, async () => designFields);
      navigate(`/app/content/design?${new URLSearchParams({ brief: record.id, version: version.id })}`);
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setSending(false);
    }
  }

  const [params] = useSearchParams();
  const { state } = useLocation();
  const [research, setResearch] = useState(state as SerpResearch | null);
  const [kw, setKw] = useState(params.get('kw') ?? project.seedKeywords[0] ?? '');
  const [brief, setBrief] = useState('');
  const [savedId, setSavedId] = useState<string>();
  const [briefKeyword, setBriefKeyword] = useState('');
  const history = useResearchHistory<{ keyword: string; brief: string; research: SerpResearch | null }>(scope, 'brief');

  function saveBrief(keyword: string, text: string, id?: string) {
    try {
      setSavedId(history.save({ keyword, brief: text, research: research?.keyword === keyword ? research : null }, id));
      return true;
    } catch {
      toast('Không lưu được brief trên trình duyệt.', true);
      return false;
    }
  }
  const [busy, setBusy] = useState(false);

  function localTemplate(keyword: string) {
    const report = research?.keyword === keyword ? research.report : undefined;
    const lines = [
      `# ${keyword}`,
      '',
      '## Mục tiêu bài viết',
      `Giải đáp nhu cầu chính đằng sau từ khóa “${keyword}” bằng ví dụ và thông tin có thể kiểm chứng.`,
      ...(project.targetUser ? ['','## Độc giả', project.targetUser] : []),
      '',
      '## Dàn ý đề xuất',
      '1. Mở bài bằng vấn đề cụ thể của người đọc.',
      '2. Giải thích tiêu chí lựa chọn và các phương án phù hợp.',
      '3. Đưa ví dụ thực tế hoặc checklist để người đọc áp dụng.',
      '4. Kết bài bằng một bước tiếp theo rõ ràng.',
    ];
    if (report?.companies.length) {
      lines.push('', '## Kết quả nghiên cứu');
      if (report.summary) lines.push(report.summary, '');
      lines.push(...report.companies.map((company) => `- ${company.name}: ${company.service} — ${company.sourceUrl}`));
    }
    return lines.join('\n');
  }

  async function createBrief() {
    const keyword = kw.trim();
    if (!keyword || busy) return;
    setBusy(true);
    let text: string;
    try {
      text = await genContentBrief({
        keyword,
        market: research?.keyword === keyword ? research.market : undefined,
        project_id: project.id,
        competitors: research?.keyword === keyword ? research.report.companies : undefined,
      });
    } catch (e) {
      toast(`AI chưa tạo được — dùng mẫu cục bộ. ${(e as Error).message}`, true);
      text = localTemplate(keyword);
    } finally {
      setBusy(false);
    }
    setBrief(text);
    setBriefKeyword(keyword);
    setSavedId(undefined);
    saveBrief(keyword, text);
  }

  async function prepareDesign() {
    if (!brief.trim() || busy) return;
    setBusy(true);
    try {
      const { fields } = await genBriefFields(brief.trim());
      setDesignFields({ ...fields, headline: fields.headline || briefKeyword, message: fields.message || briefKeyword });
    } catch {
      setDesignFields({ headline: briefKeyword, message: briefKeyword, schedule: '', location: '', cta: '' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader crumb="Nghiên cứu đối thủ" title="Brief nội dung" sub="Chuẩn bị dàn ý và nguồn tham khảo trước khi tạo bài viết — AI sinh theo keyword và nghiên cứu đối thủ." />
      <Card>
        <form className="row" style={{ alignItems: 'end', flexWrap: 'wrap' }} onSubmit={(event) => { event.preventDefault(); void createBrief(); }}>
          <div className="grow"><Field label="Từ khóa mục tiêu"><Input value={kw} onChange={(event) => setKw(event.target.value)} required /></Field></div>
          <button className="btn primary" disabled={!kw.trim() || busy}>{busy ? <LoaderCircle className="serp-spinner" aria-hidden="true" /> : <Sparkles />}{busy ? 'Đang tạo…' : 'Tạo brief'}</button>
        </form>
      </Card>
      {history.entries.length > 0 && <HistoryList title="Lịch sử brief">
        {history.entries.map((entry) => <button className="btn ghost small" key={entry.id} disabled={busy}
          onClick={() => { setKw(entry.keyword); setBriefKeyword(entry.keyword); setBrief(entry.brief); setResearch(entry.research); setSavedId(entry.id); }}>
          <span className="grow ellipsis">{entry.keyword}</span><span className="muted">{fmtDT(entry.savedAt)}</span>
        </button>)}
      </HistoryList>}
      {brief ? (
        <Card title="Bản nháp brief" actions={<>
          <button className="btn sm" disabled={busy || !brief.trim()} onClick={() => {
            if (saveBrief(briefKeyword, brief, savedId)) toast('Đã lưu brief');
          }}>Lưu chỉnh sửa</button>
          <button className="btn sm" onClick={() => copy(brief)}><Copy />Sao chép</button>
          {hasSupabase && <button className="btn sm" disabled={busy || !brief.trim()} onClick={() => void prepareDesign()}><Palette />Chuyển sang Thiết kế</button>}
          {brief.trim() && <Link className="btn sm primary" to="/app/content/new" onClick={() => sessionStorage.setItem('opsmkt.brief', brief)}>Tạo bài viết</Link>}
        </>}>
          <TextArea aria-label="Nội dung brief" value={brief} onChange={(event) => setBrief(event.target.value)} style={{ minHeight: 350 }} />
        </Card>
      ) : <Card><Empty icon={<FileText />}>Bấm Tạo brief để soạn dàn ý có thể chỉnh sửa.</Empty></Card>}
      {designFields && <Modal title="Chuyển brief sang Thiết kế" onClose={() => { if (!sending) setDesignFields(null); }}
        footer={<><button className="btn" disabled={sending} onClick={() => setDesignFields(null)}>Hủy</button>
          <button className="btn primary" disabled={sending || !designFields.message.trim()} onClick={() => void sendToDesign()}>{sending ? 'Đang lưu…' : 'Lưu và mở Thiết kế'}</button></>}>
        <p className="small muted">Thiết kế dùng các thông tin dưới đây. Nội dung nghiên cứu được giữ trong ghi chú của phiên bản.</p>
        <div className="col">
          {([['headline', 'Tiêu đề'], ['message', 'Thông điệp'], ['schedule', 'Lịch'], ['location', 'Địa điểm'], ['cta', 'Kêu gọi hành động']] as const)
            .map(([key, label]) => <Field key={key} label={label}><Input value={designFields[key] ?? ''}
              onChange={(event) => setDesignFields({ ...designFields, [key]: event.target.value })} disabled={sending} /></Field>)}
        </div>
      </Modal>}
    </div>
  );
}
