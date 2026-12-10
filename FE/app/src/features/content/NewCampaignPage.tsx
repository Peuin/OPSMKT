import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Link2, LoaderCircle, Palette, Paperclip, Sparkles, Trash2 } from 'lucide-react';
import { Badge, Card, Field, Input, Modal, PageHeader, Select, Switch, TextArea, ago, toast } from '../../components/ui';
import { log, mutate, now, uid, useDB, useProject } from '../../lib/store';
import { AI_CLIS, CAMPAIGN_CHANNELS, CHANNELS, LANGUAGES, PIECE_LABEL, pieceToChannel } from '../../data/catalog';
import { generatePiece } from '../../lib/ai';
import { hasSupabase, supabase } from '../../services/supabase';
import { projectApi } from '../../services/projects';
import { mutateProject } from '../../lib/projectContent';
import { useSession } from '../auth/session';
import { useResearchHistory, type SerpResearch } from '../research/researchHistory';
import { saveDesignBrief } from '../research/designBrief';
import { briefApi } from '../../services/briefs';
import type { OutputFormat, Piece } from '../../lib/types';

const SOCIAL = CAMPAIGN_CHANNELS;
const LONG: string[] = [];
const defaultFormat = (t: string): OutputFormat => (['blog', 'wordpress', 'ghost'].includes(t) ? 'HTML' : ['reddit', 'discord', 'devto', 'hashnode'].includes(t) ? 'Markdown' : 'Plain text');
const SOURCE_KINDS = ['Brief', 'Keyword', 'URL', 'Release note', 'Merged PR', 'Custom prompt'];

export interface ChannelOpt { type: string; languages: string[]; format: OutputFormat; postType: string; image: 'none' | 'generate' | 'studio' | 'asset' }

export function NewCampaignPage() {
  const project = useProject();
  const loc = useLocation() as { state?: { repurposeText?: string; from?: string; draftId?: string } };
  const nav = useNavigate();
  const { assets, drafts, conns } = useDB((d) => ({ assets: d.assets.filter((a) => a.projectId === project.id), drafts: d.drafts.filter((x) => x.projectId === project.id && x.kind === 'campaign'), conns: d.channels.filter((c) => c.projectId === project.id) }));
  const { user } = useSession();
  const briefHistory = useResearchHistory<{ keyword: string; brief: string; research: SerpResearch | null }>(`${user?.id ?? 'local'}.${project.id}`, 'brief');
  const [draftId] = useState(() => loc.state?.draftId ?? uid('dr'));
  const [repurpose, setRepurpose] = useState(!!loc.state?.repurposeText);
  const [from, setFrom] = useState(loc.state?.from ?? 'facebook');
  const [sourceKind, setSourceKind] = useState('Brief');
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState(() => { const pre = sessionStorage.getItem('opsmkt.brief'); sessionStorage.removeItem('opsmkt.brief'); return loc.state?.repurposeText ?? pre ?? ''; });
  const [media, setMedia] = useState<string[]>([]);
  const [libraryFiles, setLibraryFiles] = useState<string[]>([]);
  const [libraryStatus, setLibraryStatus] = useState('');
  const [langs, setLangs] = useState<string[]>(['Tiếng Việt']);
  const [opts, setOpts] = useState<ChannelOpt[]>(CAMPAIGN_CHANNELS.map((t) => ({ type: t, languages: [], format: defaultFormat(t), postType: 'Post', image: 'none' })));
  const [ai, setAi] = useState('Auto');
  const [showAccounts, setShowAccounts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [logLines, setLog] = useState<string[]>([]);
  const [urlOpen, setUrlOpen] = useState<null | 'brief' | 'repurpose'>(null);
  const [fbOpen, setFbOpen] = useState(false);
  const [design, setDesign] = useState<null | { message: string; schedule: string; location: string; cta: string; ad_image_count: number; video: boolean; video_seconds: number }>(null);

  useEffect(() => {
    const storage = supabase?.storage.from('asset');
    if (!storage) return;
    let active = true;
    setLibraryFiles([]);
    setLibraryStatus('Đang tải tài nguyên…');
    async function load() {
      const names: string[] = [];
      // Liệt kê đệ quy: file nằm trong thư mục con (ai/, thiet-ke/…) cũng hiện.
      async function walk(prefix: string, depth: number) {
        if (depth > 4) return;
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await storage!.list(prefix, { offset, limit: 100, sortBy: { column: 'name', order: 'asc' } });
          if (error) throw error;
          for (const entry of data) {
            const rel = prefix === project.id ? entry.name : `${prefix.slice(project.id.length + 1)}/${entry.name}`;
            if (entry.id) { if (/^(image|video)\//.test(entry.metadata?.mimetype ?? '')) names.push(rel); }
            else await walk(`${prefix}/${entry.name}`, depth + 1);
          }
          if (data.length < 100) break;
        }
      }
      await walk(project.id, 0);
      if (active) { setLibraryFiles(names); setLibraryStatus(''); }
    }
    void load().catch(() => { if (active) setLibraryStatus('Không tải được tài nguyên của dự án.'); });
    return () => { active = false; };
  }, [project.id]);

  // Restore draft
  useEffect(() => {
    const d = drafts.find((x) => x.id === loc.state?.draftId);
    if (d) { const v = d.data as Record<string, never>; setTitle(v.title ?? ''); setBrief(v.brief ?? ''); setOpts(v.opts ?? opts); setLangs(v.langs ?? langs); setRepurpose(!!v.repurpose); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Autosave
  useEffect(() => {
    if (!brief.trim() && !title.trim()) return;
    const t = setTimeout(() => mutate((d) => {
      const ex = d.drafts.find((x) => x.id === draftId);
      const data = { title, brief, opts, langs, repurpose };
      if (ex) { ex.data = data; ex.title = title || brief.slice(0, 50); ex.updatedAt = now(); }
      else d.drafts.unshift({ id: draftId, projectId: project.id, kind: 'campaign', title: title || brief.slice(0, 50), data, updatedAt: now() });
    }), 800);
    return () => clearTimeout(t);
  }, [title, brief, opts, langs, repurpose, draftId, project.id]);

  const toggle = (t: string) => setOpts(opts.some((o) => o.type === t) ? opts.filter((o) => o.type !== t) : [...opts, { type: t, languages: [], format: defaultFormat(t), postType: 'Post', image: 'none' }]);
  const setOpt = (t: string, patch: Partial<ChannelOpt>) => setOpts(opts.map((o) => (o.type === t ? { ...o, ...patch } : o)));
  const targets = repurpose ? opts.filter((o) => pieceToChannel(o.type) !== from) : opts;

  const generate = async () => {
    if (!brief.trim()) return toast('Thêm brief, URL hoặc bài gốc trước', true);
    if (!targets.length) return toast('Chọn ít nhất một kênh', true);
    setBusy(true); setLog([]);
    try {
      if (hasSupabase) {
        const campaignTitle = title.trim() || brief.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 100);
        const outputs = targets.flatMap((target) => (target.languages.length ? target.languages : langs)
          .map((language) => ({ channel: target.type, language, format: target.format })));
        if (outputs.length > 12) throw new Error('Chọn tối đa 12 nội dung cho một lần tạo.');
        const result = await mutateProject(project.id, () => projectApi.generateCampaign({
          project_id: project.id,
          title: campaignTitle,
          brief: repurpose ? `Chuyển thể bài gốc sau, giữ đúng dữ kiện và thông điệp:\n${brief}` : brief,
          targets: outputs,
          asset_names: media.filter((name) => libraryFiles.includes(name)),
        }));
        mutate((d) => { d.drafts = d.drafts.filter((x) => x.id !== draftId); });
        toast(`Đã lưu chiến dịch nháp với ${result.count} bài.`);
        nav('/app/content/library');
        return;
      }
      const campaignId = uid('cp');
      const ctitle = title || (repurpose ? `Repurpose: ${brief.slice(0, 50)}` : brief.split('\n')[0].slice(0, 70));
      const pieces: Piece[] = [];
      const aiName = ai === 'Auto' ? 'Auto' : AI_CLIS.find((c) => c.id === ai)?.name ?? ai;
      for (const o of targets) {
        for (const lang of (o.languages.length ? o.languages : langs)) {
          setLog((l) => [...l, `[${new Date().toLocaleTimeString()}] ${PIECE_LABEL[o.type]} · ${lang} — đang viết…`]);
          const text = await generatePiece({ project, brief: `${sourceKind !== 'Brief' && !repurpose ? sourceKind + ': ' : ''}${brief}`, type: o.type, language: lang, format: o.format, repurpose });
          pieces.push({ id: uid('pc'), campaignId, projectId: project.id, type: o.type, language: lang, format: o.format, status: 'draft', versions: [{ text, at: now(), note: 'Original', ai: aiName }], current: 0, mediaIds: [...media], createdAt: now() });
          setLog((l) => [...l, `[${new Date().toLocaleTimeString()}] ✓ ${PIECE_LABEL[o.type]} · ${lang}`]);
        }
      }
      mutate((d) => {
        d.campaigns.push({ id: campaignId, projectId: project.id, title: ctitle, brief, source: repurpose ? 'repurpose' : sourceKind === 'URL' ? 'url' : 'brief', repurposeFrom: repurpose ? from : undefined, createdAt: now() });
        d.pieces.push(...pieces);
        d.drafts = d.drafts.filter((x) => x.id !== draftId);
      });
      log('Content Machine', `Campaign "${ctitle}" — ${pieces.length} piece`);
      toast(`Đã tạo ${pieces.length} piece — lưu vào Content Library`);
      nav(`/app/content/campaign/${campaignId}`);
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setBusy(false);
    }
  };

  // Tạo thiết kế: modal prompt-engineering buộc đủ trường → lưu brief + version → sang màn Thiết kế.
  function openDesign() {
    const firstLine = brief.split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean) ?? '';
    setDesign({ message: firstLine || title.trim(), schedule: '', location: '', cta: '', ad_image_count: 2, video: false, video_seconds: 18 });
  }

  async function submitDesign() {
    if (!design || busy) return;
    setBusy(true);
    try {
      const campaignTitle = title.trim() || design.message.slice(0, 80);
      const { record, version } = await saveDesignBrief(project.id, draftId, campaignTitle, brief, async () => ({
        design: 'generic', ...design, notes: brief,
      }));
      // Version nháp → cố duyệt ngay (được nếu là lead/admin); member thì Studio báo cần duyệt.
      await briefApi.updateVersion(version.id, { status: 'approved' }).catch(() => undefined);
      nav(`/app/content/design?${new URLSearchParams({ brief: record.id, version: version.id })}`);
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    const campaignTitle = title.trim() || brief.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 100);
    if (!campaignTitle || busy) return;
    setBusy(true);
    try {
      await mutateProject(project.id, () => projectApi.createCampaign({
        project_id: project.id, title: campaignTitle, brief: brief.trim(), status: 'draft',
      }));
      mutate((d) => { d.drafts = d.drafts.filter((x) => x.id !== draftId); });
      toast('Đã lưu chiến dịch nháp.');
      nav('/app/content/library');
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader crumb="Sản xuất nội dung" title="Chiến dịch mới" sub="Tạo bài theo từng kênh từ brief. Chiến dịch được lưu nháp để quản trị viên duyệt."
        actions={<>
          <label className="row nowrap"><Switch on={repurpose} onChange={setRepurpose} /><span className="strong">Tái sử dụng</span></label>
          <button className="btn" onClick={() => setUrlOpen('brief')}><Link2 />Từ URL</button>
        </>} />
      <div className="split wide-left">
        <div className="col" style={{ gap: 14 }}>
          <Card>
            <div className="col" style={{ gap: 12 }}>
              {repurpose ? (
                <div className="row">
                  <Field label="Tái sử dụng từ"><Select value={from} onChange={(e) => setFrom(e.target.value)} options={CHANNELS.filter((c) => c.id !== 'custom').map((c) => ({ value: c.id, label: c.name }))} style={{ width: 200 }} /></Field>
                  {from === 'facebook' && <button className="btn" style={{ marginTop: 20 }} onClick={() => setFbOpen(true)}>Tải bài đăng</button>}
                  <button className="btn" style={{ marginTop: 20 }} onClick={() => setUrlOpen('repurpose')}><Link2 />Từ URL</button>
                </div>
              ) : (
                <>
                  <Field label="Nguồn"><div className="row">{SOURCE_KINDS.map((k) => <button key={k} className={`chip ${sourceKind === k ? 'on' : ''}`} onClick={() => setSourceKind(k)}>{k}</button>)}</div></Field>
                  {sourceKind === 'Brief' && briefHistory.entries.length > 0 && (
                    <Field label="Lịch sử brief">
                      <Select value="" onChange={(e) => { const h = briefHistory.entries.find((x) => x.id === e.target.value); if (h) { setBrief(h.brief); if (!title.trim()) setTitle(h.keyword); } }}
                        options={[{ value: '', label: '— Chọn brief đã lưu để dán nội dung —' }, ...briefHistory.entries.map((h) => ({ value: h.id, label: `${h.keyword} · ${ago(h.savedAt)}` }))]} style={{ width: '100%' }} />
                    </Field>
                  )}
                </>
              )}
              <Field label="Tiêu đề campaign (tuỳ chọn)"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Launch 22L daypack" /></Field>
              <Field label={repurpose ? 'Bài gốc (đã hoàn chỉnh)' : sourceKind === 'Keyword' ? 'Keyword' : sourceKind === 'URL' ? 'URL' : 'Brief'} hint={repurpose ? 'Mỗi kênh nhận bản chuyển thể giữ nguyên câu chuyện, giọng, số liệu, tên và link. Không bịa thêm, không nhắc nguồn.' : 'Ngữ cảnh từ Company Profile (sản phẩm, brand voice, đối thủ) được tự động thêm.'}>
                <TextArea value={brief} onChange={(e) => setBrief(e.target.value)} style={{ minHeight: 180 }} placeholder={repurpose ? 'Dán bài đã đăng…' : 'Ví dụ: Ra mắt túi 22L chống nước, đường hàn kín, roll-top, ngăn laptop 16"…'} />
              </Field>
              <div className="row"><Paperclip size={15} className="muted" /><span className="small strong">Đính kèm từ thư viện</span>
                {hasSupabase && (libraryStatus || !libraryFiles.length) && <span className="small muted">{libraryStatus || 'Chưa có ảnh hoặc video trong Tài nguyên của dự án.'}</span>}
                {(hasSupabase ? libraryFiles.map((name) => ({ id: name, name })) : assets.filter((a) => a.kind !== 'document')).map((a) => <button key={a.id} aria-pressed={media.includes(a.id)} className={`chip ${media.includes(a.id) ? 'on' : ''}`} onClick={() => setMedia(media.includes(a.id) ? media.filter((x) => x !== a.id) : [...media, a.id])}>{a.name}</button>)}
              </div>
            </div>
          </Card>
          <Card title="Bài mạng xã hội" actions={<label className="check"><input type="checkbox" checked={showAccounts} onChange={(e) => setShowAccounts(e.target.checked)} />Hiện tài khoản</label>}>
            <div className="row">{SOCIAL.map((t) => { const disabled = repurpose && pieceToChannel(t) === from; const acc = conns.find((c) => c.channelId === pieceToChannel(t)); return <button key={t} disabled={disabled} className={`chip ${opts.some((o) => o.type === t) && !disabled ? 'on' : ''}`} onClick={() => toggle(t)}>{PIECE_LABEL[t]}{showAccounts && <span className="small" style={{ opacity: 0.7 }}>· {acc?.account ?? (t === 'reddit' ? 'bạn tự đăng' : 'chưa kết nối')}</span>}</button>; })}</div>
            {LONG.length > 0 && <>
              <div className="label" style={{ marginTop: 14, marginBottom: 6 }}>Bài dài</div>
              <div className="row">{LONG.map((t) => <button key={t} className={`chip ${opts.some((o) => o.type === t) ? 'on' : ''}`} onClick={() => toggle(t)}>{PIECE_LABEL[t]}</button>)}</div>
            </>}
          </Card>
          {targets.length > 0 && (
            <Card title="Tuỳ chọn theo kênh">
              <table className="table"><thead><tr><th>Kênh</th><th>Ngôn ngữ</th><th>Định dạng</th><th>Loại bài</th><th>Ảnh</th></tr></thead><tbody>
                {targets.map((o) => (
                  <tr key={o.type}>
                    <td className="strong">{PIECE_LABEL[o.type]}</td>
                    <td><Select value={o.languages[0] ?? ''} onChange={(e) => setOpt(o.type, { languages: e.target.value ? [e.target.value] : [] })} options={[{ value: '', label: `Mặc định (${langs.join(', ')})` }, ...LANGUAGES]} /></td>
                    <td><Select value={o.format} onChange={(e) => setOpt(o.type, { format: e.target.value as OutputFormat })} options={['Plain text', 'Markdown', 'HTML']} /></td>
                    <td><Select value={o.postType} onChange={(e) => setOpt(o.type, { postType: e.target.value })} options={o.type === 'x' ? ['Thread', 'Single post'] : o.type === 'instagram' ? ['Post', 'Carousel', 'Reel'] : o.type === 'facebook' ? ['Post', 'Photo album', 'Video'] : ['Post']} /></td>
                    <td><Select value={o.image} onChange={(e) => setOpt(o.type, { image: e.target.value as ChannelOpt['image'] })} options={[{ value: 'none', label: 'Không' }, { value: 'asset', label: 'Dùng media đính kèm' }, { value: 'generate', label: 'Tạo ảnh' }, { value: 'studio', label: 'Studio thiết kế' }]} /></td>
                  </tr>
                ))}
              </tbody></table>
            </Card>
          )}
        </div>
        <div className="col" style={{ gap: 14, position: 'sticky', top: 0 }}>
          <Card title="Tạo">
            <div className="col" style={{ gap: 12 }}>
              <Field label="Ngôn ngữ mặc định" hint="Có thể chọn nhiều — mỗi ngôn ngữ là một piece riêng">
                <div className="row">{LANGUAGES.slice(0, 8).map((l) => <button key={l} className={`chip ${langs.includes(l) ? 'on' : ''}`} onClick={() => setLangs(langs.includes(l) ? langs.filter((x) => x !== l).length ? langs.filter((x) => x !== l) : langs : [...langs, l])}>{l}</button>)}</div>
              </Field>
              {hasSupabase ? <div className="row"><Badge tone="ai">Qwen4 Max</Badge></div> : <Field label="AI cho chiến dịch"><Select value={ai} onChange={(e) => setAi(e.target.value)} options={[{ value: 'Auto', label: 'Auto (theo AI picker)' }, ...AI_CLIS.map((c) => ({ value: c.id, label: c.name }))]} /></Field>}
              <div className="small muted">{targets.length} kênh × {langs.length} ngôn ngữ ≈ {targets.reduce((a, o) => a + (o.languages.length || langs.length), 0)} piece</div>
              <button className="btn brand" disabled={busy || !brief.trim() || (!hasSupabase && !targets.length)} onClick={hasSupabase ? openDesign : generate}>
                {busy ? <LoaderCircle className="serp-spinner" /> : hasSupabase ? <Palette /> : <Sparkles />}{busy ? 'Đang xử lý…' : hasSupabase ? 'Tạo thiết kế' : 'Tạo chiến dịch'}
              </button>
              {hasSupabase && <button className="btn" disabled={busy || (!title.trim() && !brief.trim())} onClick={saveDraft}>Lưu nháp</button>}
              {logLines.length > 0 && <div className="log">{logLines.map((l, i) => <div key={i}>{l}</div>)}</div>}
            </div>
          </Card>
          <Card title="Bản nháp">
            {drafts.length === 0 ? <p className="small muted">Nội dung đang soạn tự lưu thành nháp và giữ qua lần khởi động lại.</p> : drafts.map((d) => (
              <div key={d.id} className="row between nowrap" style={{ padding: '5px 0' }}>
                <button className="btn ghost sm grow" style={{ justifyContent: 'flex-start' }} onClick={() => { const v = d.data as Record<string, never>; setTitle(v.title ?? ''); setBrief(v.brief ?? ''); if (v.opts) setOpts(v.opts); if (v.langs) setLangs(v.langs); setRepurpose(!!v.repurpose); }}><span className="ellipsis">{d.title || '(trống)'}</span></button>
                <span className="small muted">{ago(d.updatedAt)}</span>
                <button className="btn sm icon ghost" onClick={() => mutate((x) => { x.drafts = x.drafts.filter((y) => y.id !== d.id); })}><Trash2 /></button>
              </div>
            ))}
          </Card>
        </div>
      </div>
      {urlOpen && <FromUrlModal onClose={() => setUrlOpen(null)} onLoad={(t, imgs) => { setBrief(urlOpen === 'brief' && brief ? `${brief}\n\n${t}` : t); if (imgs) toast(`Đã lấy ${imgs} ảnh từ trang`); setUrlOpen(null); }} />}
      {fbOpen && <FacebookPostsModal onClose={() => setFbOpen(false)} onPick={(t) => { setBrief(t); setFbOpen(false); }} />}
      {design && (
        <Modal title="Tạo thiết kế — thông tin bắt buộc" onClose={() => !busy && setDesign(null)}
          footer={<button className="btn primary" disabled={busy || !design.message.trim() || !design.schedule.trim() || !design.location.trim() || !design.cta.trim()} onClick={() => void submitDesign()}>
            {busy ? <LoaderCircle className="serp-spinner" /> : <Palette />}Tạo & mở Thiết kế
          </button>}>
          <Field label="Thông điệp" hint="Thông điệp chính của bộ thiết kế."><TextArea value={design.message} onChange={(e) => setDesign({ ...design, message: e.target.value })} rows={2} /></Field>
          <div className="row" style={{ gap: 12 }}>
            <Field label="Lịch" hint="VD: Thứ Bảy 24/01/2026"><Input value={design.schedule} onChange={(e) => setDesign({ ...design, schedule: e.target.value })} /></Field>
            <Field label="Địa điểm" hint="VD: Sân khấu trung tâm, Setia Edenia"><Input value={design.location} onChange={(e) => setDesign({ ...design, location: e.target.value })} /></Field>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <Field label="CTA" hint="Lời kêu gọi hành động"><Input value={design.cta} onChange={(e) => setDesign({ ...design, cta: e.target.value })} /></Field>
            <Field label="Số ảnh quảng cáo đi kèm" hint="Kèm 1 poster chính">
              <Input type="number" min={0} max={6} value={design.ad_image_count} onChange={(e) => setDesign({ ...design, ad_image_count: Math.max(0, Math.min(6, Number(e.target.value) || 0)) })} />
            </Field>
          </div>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <Field label="Kèm video">
              <label className="row nowrap" style={{ gap: 8 }}>
                <Switch on={design.video} onChange={(v) => setDesign({ ...design, video: v })} />
                <span className="small">MP4 dọc 1080×1920</span>
              </label>
            </Field>
            {design.video && (
              <Field label="Độ dài video" hint="15–20 giây">
                <Select value={String(design.video_seconds)} onChange={(e) => setDesign({ ...design, video_seconds: Number(e.target.value) })}
                  options={[{ value: '15', label: '15 giây' }, { value: '18', label: '18 giây' }, { value: '20', label: '20 giây' }]} />
              </Field>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

function FromUrlModal({ onClose, onLoad }: { onClose: () => void; onLoad: (text: string, images: number) => void }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!/^https?:\/\//.test(url)) return toast('URL không hợp lệ', true);
    setBusy(true);
    try {
      const res = await fetch(url, { mode: 'cors' }).then((r) => r.text());
      const doc = new DOMParser().parseFromString(res, 'text/html');
      const text = [doc.querySelector('title')?.textContent, ...[...doc.querySelectorAll('h1,h2,p')].slice(0, 30).map((e) => e.textContent?.trim())].filter(Boolean).join('\n\n');
      onLoad(text || 'Không trích xuất được nội dung — hãy dán text.', Math.min(4, doc.querySelectorAll('img').length));
    } catch {
      toast('Trang chặn đọc từ trình duyệt (CORS). Khi có BE, URL được đọc phía server — tạm thời hãy dán text.', true);
    } finally { setBusy(false); }
  };
  return (
    <Modal title="Từ URL" onClose={onClose} footer={<button className="btn primary" disabled={busy} onClick={go}>{busy ? 'Đang đọc…' : 'Lấy nội dung'}</button>}>
      <Field label="URL bài viết / trang công khai" hint="Trích text và tối đa 4 ảnh. Trang riêng tư hoặc cần đăng nhập sẽ thất bại."><Input value={url} onChange={(e) => setUrl(e.target.value)} autoFocus placeholder="https://…" /></Field>
    </Modal>
  );
}

function FacebookPostsModal({ onClose, onPick }: { onClose: () => void; onPick: (t: string) => void }) {
  const posts = useDB((d) => d.posts.filter((p) => p.channelId === 'facebook' && p.status === 'published').slice(0, 10));
  const page = useDB((d) => d.channels.find((c) => c.channelId === 'facebook')?.account);
  return (
    <Modal title="Bài Facebook gần đây" onClose={onClose}>
      {!page && <p className="muted">Chưa kết nối Facebook Page.</p>}
      {posts.map((p) => (
        <button key={p.id} className="list-item" style={{ border: '1px solid var(--border)', background: 'none', textAlign: 'left', font: 'inherit' }} onClick={() => onPick(p.text)}>
          <div className="grow"><div className="small muted">{page} · {new Date(p.at).toLocaleDateString('vi-VN')} · {p.mediaIds.length} ảnh</div><div className="ellipsis">{p.text}</div></div>
          <Badge>Chọn</Badge>
        </button>
      ))}
    </Modal>
  );
}
