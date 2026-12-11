import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useOrgMe, useSession } from '../auth/session';
import { AlertTriangle, Check, Copy, Download, FileImage, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import { Badge, Card, Empty, toast } from '../../components/ui';
import { supabase } from '../../services/supabase';
import { useResearchHistory } from '../research/researchHistory';
import { saveDesignBrief } from '../research/designBrief';
import { genBriefFields, genImage } from '../../services/serp';
import {
  briefApi, OUTPUT_KIND_LABEL, OUTPUT_STATUS_LABEL, VERSION_STATUS_LABEL,
  type Brief, type BriefFields, type BriefVersion, type Output, type OutputKind,
} from '../../services/briefs';

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const svgText = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join(' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// Từ khoá dễ thành "thông tin chưa xác nhận" nếu brief không có.
const RISKY = ['ưu đãi', 'chiết khấu', 'giảm giá', 'giảm', 'quà tặng', 'tặng', 'lãi suất', 'cam kết', 'bảo đảm', 'đảm bảo', 'hoàn tiền',
  'trả góp', 'giá', 'triệu', 'tỷ', '%', 'pháp lý', 'sổ hồng', 'sổ đỏ', 'bàn giao', 'hotline', 'miễn phí', 'độc quyền', 'duy nhất', 'cuối cùng'];

type Check = { ok: boolean; label: string; hard?: boolean };

/** Kiểm tra thông tin một output so với version brief của nó. */
function checkOutput(o: Output, f: BriefFields | undefined, ver: BriefVersion | undefined, activeId: string | null): Check[] {
  const c: Check[] = [];
  c.push({ ok: !!ver && ver.status !== 'draft', label: ver ? `Brief ${ver.version} — ${VERSION_STATUS_LABEL[ver.status]}` : 'Không tìm thấy version brief', hard: true });
  c.push({ ok: o.version_id === activeId, label: o.version_id === activeId ? 'Thuộc version đang dùng' : 'Không thuộc version đang dùng (bản cũ)', hard: true });
  if (!f) return c;
  // Output dạng ảnh (poster/ad_image AI): kiểm tra có file + đúng version, không soi nội dung chữ
  if ((o.payload as { format?: string })?.format === 'image' || o.kind === 'ad_image') {
    const path = (o.payload as { path?: string }).path ?? o.content;
    c.push({ ok: !!path, label: path ? 'Ảnh đã sinh và lưu trong Tài nguyên' : 'Chưa có ảnh — AI chưa trả file', hard: true });
    return c;
  }
  const text = o.kind === 'poster' ? svgText(o.content) : o.content;
  const t = norm(text);
  if (o.kind === 'facebook') { const n = words(text); c.push({ ok: n >= 100 && n <= 180, label: `${n} từ (yêu cầu 100–180)`, hard: true }); }
  if (o.kind === 'zalo') { const n = words(text); c.push({ ok: n <= 80, label: `${n} từ (tối đa 80)`, hard: true }); }
  const need: [string, string][] = [['schedule', 'Lịch'], ['location', 'Địa điểm'], ['cta', 'CTA']];
  for (const [k, label] of need) {
    const v = String((f as unknown as Record<string, unknown>)[k] ?? '').trim();
    if (!v) { c.push({ ok: false, label: `Brief thiếu ${label}`, hard: true }); continue; }
    c.push({ ok: t.includes(norm(v)), label: `${label} đúng nguyên văn: “${v}”`, hard: true });
  }
  if (o.kind === 'facebook' || o.kind === 'zalo') {
    c.push({ ok: t.includes(norm(f.message).replace(/\.$/, '')), label: 'Thông điệp chính đúng nguyên văn', hard: true });
  }
  const briefText = norm(Object.values(f).flat().join(' '));
  const extra = RISKY.filter((w) => t.includes(w) && !briefText.includes(w));
  const nums = [...new Set((text.match(/\d[\d.,:/]*/g) ?? []).filter((n) => !briefText.includes(n.replace(/[.,]$/, ''))))];
  c.push({ ok: !extra.length && !nums.length, label: extra.length || nums.length ? `Có thông tin ngoài brief: ${[...extra, ...nums].slice(0, 6).join(', ')}` : 'Không thêm chính sách / số liệu ngoài brief', hard: true });
  return c;
}

// ------------------------------------------------------------- ảnh được cấp --
/** Nguồn ảnh: link http, file trong bucket 'asset', hoặc file người dùng chọn tại chỗ. */
export async function resolveUrl(raw: string): Promise<string | null> {
  if (!raw) return null;
  if (/^(https?:|data:|blob:)/.test(raw)) return raw;
  if (!supabase) return null;
  const { data } = await supabase.storage.from('asset').createSignedUrl(raw.replace(/^\/+/, ''), 3600);
  if (!data?.signedUrl) return null;
  try { const r = await fetch(data.signedUrl, { method: 'HEAD' }); return r.ok ? data.signedUrl : null; } catch { return null; }
}
async function toDataUrl(url: string): Promise<string> {
  const b = await (await fetch(url)).blob();
  return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });
}
export const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Không tải được ảnh')); i.src = src; });

/* ======================================================================= */

export function BriefStudio({ projectId }: { projectId: string }) {
  const [params] = useSearchParams();
  const initialBrief = params.get('brief') ?? '';
  const initialVersion = params.get('version') ?? '';
  const { me } = useOrgMe();
  const { user } = useSession();
  const history = useResearchHistory<{ keyword: string; brief: string }>(`${user?.id ?? 'local'}.${projectId}`, 'brief');
  const [importing, setImporting] = useState(false);
  const [briefs, setBriefs] = useState<Brief[] | null>(null);
  const [briefId, setBriefId] = useState(initialBrief);
  const [detail, setDetail] = useState<(Brief & { brief_versions: BriefVersion[] }) | null>(null);
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [selVer, setSelVer] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [files, setFiles] = useState<Record<string, string>>({});      // url gốc → objectURL người dùng chọn
  const [resolved, setResolved] = useState<Record<string, string | null>>({});
  const [genBusy, setGenBusy] = useState('');                          // url ảnh đang sinh bằng AI

  useEffect(() => {
    setBriefs(null); setErr('');
    briefApi.list(projectId).then((b) => { setBriefs(b); setBriefId((x) => (b.some((y) => y.id === x) ? x : '')); })
      .catch((e: Error) => { setErr(e.message); setBriefs([]); });
  }, [projectId]);

  const load = useCallback(async () => {
    if (!briefId) { setDetail(null); setOutputs([]); return; }
    const [d, o] = await Promise.all([briefApi.get(briefId), briefApi.outputs({ brief_id: briefId })]);
    setDetail(d); setOutputs(o);
    const want = params.get('version');
    setSelVer((v) => (d.brief_versions.some((x) => x.id === v) ? v
      : (want && d.brief_versions.some((x) => x.id === want) ? want : d.active_version_id ?? d.brief_versions.at(-1)?.id ?? '')));
  }, [briefId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load().catch((e: Error) => setErr(e.message)); }, [load]);

  const versions = useMemo(() => [...(detail?.brief_versions ?? [])].sort((a, b) => a.version.localeCompare(b.version, 'vi', { numeric: true })), [detail]);
  const active = versions.find((v) => v.id === detail?.active_version_id);
  const sel = versions.find((v) => v.id === selVer);
  const verOf = (o: Output) => versions.find((v) => v.id === o.version_id);
  const current = outputs.filter((o) => o.status !== 'superseded' && o.version_id === detail?.active_version_id);
  const byKind = (k: OutputKind) => current.filter((o) => o.kind === k).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  const poster = byKind('poster');
  const posterImgs = useMemo(() => [...new Set([...(poster?.content ?? '').matchAll(/<image[^>]*href="([^"]+)"/g)].map((x) => x[1].replace(/&amp;/g, '&')))]
    .map((url) => ({ url, role: /logo/i.test(url) ? 'Logo' : 'Ảnh' })), [poster]);
  useEffect(() => {
    let off = false;
    (async () => {
      const out: Record<string, string | null> = {};
      for (const n of posterImgs) out[n.url] = await resolveUrl(n.url);
      if (!off) setResolved(out);
    })();
    return () => { off = true; };
  }, [posterImgs]);
  const srcOf = (url: string) => files[url] ?? resolved[url] ?? null;
  const missing = posterImgs.filter((n) => !srcOf(n.url));


  // Ảnh thiếu → tạo ảnh thật bằng AI theo ngữ cảnh brief, lưu Tài nguyên và gán vào chỗ đang thiếu.
  const genFor = async (n: { url: string; role: string }) => {
    if (genBusy) return;
    setGenBusy(n.url);
    try {
      const scene = [active?.fields.location, active?.fields.message, detail?.title].filter(Boolean).join(' — ');
      const { path } = await genImage({
        project_id: projectId,
        prompt: `Ảnh ${n.role === 'Logo' ? 'logo thương hiệu tối giản' : 'chụp thực tế'} cho bài marketing bất động sản: ${scene || n.url}`,
        name: n.url.split('/').pop()?.replace(/\.(jpe?g|png|webp)$/i, '') + '-ai',
        size: '1080x1350',
      });
      const signed = await resolveUrl(path);
      if (!signed) throw new Error('Ảnh đã lưu Tài nguyên nhưng không đọc được link.');
      setFiles((x) => ({ ...x, [n.url]: signed }));
      toast('Đã tạo ảnh AI và lưu vào Tài nguyên');
    } catch (e) { toast((e as Error).message, true); } finally { setGenBusy(''); }
  };

  const switchTo = async (v: BriefVersion) => {
    if (v.status === 'draft') { toast(`Chặn: ${v.version} là bản nháp — cần duyệt trước khi dùng`, true); return; }
    const isActive = v.id === detail?.active_version_id;
    if (!confirm(isActive ? `Tạo lại bộ nội dung từ ${v.version}? Bộ mới sẽ thay bộ hiện tại.`
      : `Chuyển sang ${v.version}? ${active ? `${active.version} và ` : ''}bộ mới sẽ thay bộ hiện tại.`)) return;
    setBusy(true);
    try {
      const r = isActive ? await briefApi.generate(v.id) : await briefApi.activate(v.id);
      toast(`Đã tạo bộ nội dung ${r.version}`);
      await load();
    } catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };

  const review = async (o: Output, status: 'approved' | 'rejected', checks: Check[]) => {
    if (status === 'approved' && checks.some((c) => c.hard && !c.ok)) { toast('Chưa qua kiểm tra thông tin — không thể duyệt', true); return; }
    let note = '';
    if (status === 'rejected') { const v = prompt('Lý do loại:', checks.filter((c) => !c.ok).map((c) => c.label).join('; ')); if (v === null) return; note = v; }
    try { await briefApi.review(o.id, { status, review_note: note }); toast(status === 'approved' ? 'Đã duyệt' : 'Đã loại'); await load(); }
    catch (e) { toast((e as Error).message, true); }
  };

  async function chooseBrief(value: string) {
    if (!value.startsWith('history:')) {
      setBriefId(value);
      return;
    }
    const entry = history.entries.find((entry) => entry.id === value.slice('history:'.length));
    if (!entry || importing) return;
    setImporting(true);
    try {
      const existing = briefs?.find((item) => item.code === `RESEARCH-${entry.id}`);
      const matching = existing ? (await briefApi.get(existing.id)).brief_versions
        .filter((version) => version.status !== 'superseded' && version.fields.notes === entry.brief)
        .sort((a, b) => b.version.localeCompare(a.version, 'vi', { numeric: true }))[0] : undefined;
      const { record, version } = existing && matching ? { record: existing, version: matching }
        : await saveDesignBrief(projectId, entry.id, entry.keyword, entry.brief, async () => {
          try {
            const { fields } = await genBriefFields(entry.brief);
            return { ...fields, message: fields.message || entry.keyword, headline: fields.headline || entry.keyword };
          } catch {
            return { message: entry.keyword, headline: entry.keyword, schedule: '', location: '', cta: '' };
          }
        });
      setBriefs((items) => items?.some((item) => item.id === record.id) ? items : [...(items ?? []), record]);
      setSelVer(version.id);
      if (briefId === record.id) await load();
      else setBriefId(record.id);
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setImporting(false);
    }
  }

  if (briefs === null) return <div className="muted small">Đang tải brief…</div>;
  if (err && !briefs.length) return <div className="note" style={{ color: 'var(--danger)' }}>{err}</div>;
  if (!briefs.length && !history.entries.length) return <Card><Empty>Dự án chưa có brief. Tạo brief và version (V1…) trước, rồi quay lại đây.</Empty></Card>;
  const f = active?.fields;

  return (
    <div className="bs">
      {/* --------------------------------------------------- chọn brief -- */}
      <Card>
        <div className="bs-head">
          <div className="col" style={{ gap: 4, minWidth: 220 }}>
            <span className="small muted">Brief</span>
            <select className="select" aria-label="Brief" value={briefId} disabled={importing} onChange={(e) => void chooseBrief(e.target.value)}>
              <option value="">Chọn brief</option>
              {briefs.length > 0 && <optgroup label="Brief trong Thiết kế">
                {briefs.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.title}</option>)}
              </optgroup>}
              {history.entries.length > 0 && <optgroup label="Lịch sử Brief nội dung">
                {history.entries.map((entry) => <option key={entry.id} value={`history:${entry.id}`}>{entry.keyword}</option>)}
              </optgroup>}
            </select>
            {importing && <span className="small muted" role="status">Đang lấy brief từ lịch sử…</span>}
          </div>
          <div className="col" style={{ gap: 4, flex: 1 }}>
            <span className="small muted">Version</span>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {versions.map((v) => (
                <button key={v.id} className={`bs-ver ${v.id === selVer ? 'on' : ''} ${v.status}`} onClick={() => setSelVer(v.id)}>
                  <b>{v.version}</b>
                  <span>{v.id === detail?.active_version_id ? 'Đang dùng' : VERSION_STATUS_LABEL[v.status]}</span>
                </button>
              ))}
            </div>
          </div>
          <button className="btn sm icon" title="Tải lại" onClick={() => load()}><RefreshCw size={13} /></button>
        </div>

        {sel && (
          <div className="bs-facts">
            <Fact k="Thông điệp" v={sel.fields.message} />
            <Fact k="Lịch" v={sel.fields.schedule} />
            <Fact k="Địa điểm" v={sel.fields.location} />
            <Fact k="CTA" v={sel.fields.cta} />
          </div>
        )}
        {sel && (
          <div className="bs-action">
            {sel.status === 'draft' ? (
              <div className="bs-block"><AlertTriangle size={15} /><span><b>{sel.version} đang là bản nháp.</b> Cần duyệt trước khi tạo nội dung.</span>
                {me?.role === 'admin' && <button className="btn sm primary" disabled={busy} onClick={async () => {
                  setBusy(true);
                  try { await briefApi.updateVersion(sel.id, { status: 'approved' }); await load(); toast('Đã duyệt phiên bản brief.'); }
                  catch (error) { toast((error as Error).message, true); }
                  finally { setBusy(false); }
                }}>Duyệt phiên bản</button>}
              </div>
            ) : sel.status === 'superseded' ? (
              <div className="bs-block muted"><span><b>{sel.version} là bản cũ.</b> Chỉ xem lại; muốn dùng lại cần duyệt lại version.</span></div>
            ) : (
              <>
                <span className="small muted" style={{ flex: 1 }}>
                  {sel.id === detail?.active_version_id ? `Đang dùng ${sel.version}. Chỉ dùng đúng thông điệp, lịch, địa điểm và CTA của brief.` : `${sel.version} đã duyệt nhưng chưa dùng. Bộ mới sẽ thay bộ hiện tại.`}
                </span>
                {<button className="btn primary sm" disabled={busy} onClick={() => switchTo(sel)}>
                  <RefreshCw size={13} />{busy ? 'Đang tạo…' : sel.id === detail?.active_version_id ? 'Tạo lại bộ nội dung' : `Chuyển sang ${sel.version} & tạo lại`}</button>}
              </>
            )}
          </div>
        )}
      </Card>

      {briefId && active && (
        <div className="bs-flow image">
          <FileImage size={16} /><b>Tạo ảnh</b><span>Ảnh cho poster → Poster PNG 1080×1350 → Bài Facebook (100–180 từ) &amp; Zalo (≤ 80 từ)</span>
        </div>
      )}

      {!briefId ? <Card><Empty>Chọn brief trong danh sách hoặc chuyển brief từ trang Brief nội dung.</Empty></Card> : !active ? <Card><Empty>Chưa chọn version nào để dùng. Chọn một version đã duyệt và bấm “Chuyển sang … & tạo lại”.</Empty></Card> : (
        <>
          {posterImgs.length > 0 && (
            <Card title={<StepTitle n={1} done={!missing.length}>{f?.design === 'generic' ? 'Ảnh tham chiếu cho poster' : 'Ảnh cho poster'} <span className="muted">({posterImgs.length - missing.length}/{posterImgs.length})</span></StepTitle>}>
              <div className="small muted" style={{ marginBottom: 8 }}>{f?.design === 'generic'
                ? `Ảnh tham chiếu từ brief ${active.version} — AI dùng làm ngữ cảnh. Thiếu thì tải file tương ứng hoặc để AI tự sinh.`
                : `Ảnh và logo lấy từ brief ${active.version}. Ảnh chưa có trong kho thì chọn file tương ứng — chỉ dùng ảnh được cấp, logo giữ nguyên tỷ lệ.`}</div>
              <div className="bs-imgs">
                {posterImgs.map((n) => {
                  const src = srcOf(n.url);
                  return (
                    <div key={n.url} style={{ position: 'relative' }}>
                      <label className={`bs-img ${src ? 'ok' : ''}`}>
                        <input type="file" accept="image/*" hidden onChange={(e) => { const fl = e.target.files?.[0]; if (fl) setFiles((x) => ({ ...x, [n.url]: URL.createObjectURL(fl) })); }} />
                        {src ? <img src={src} alt="" style={{ objectFit: n.role === 'Logo' ? 'contain' : 'cover' }} /> : <Upload size={18} />}
                        <span className="ellipsis small">{n.role} · {n.url.split('/').pop()}</span>
                      </label>
                      {!src && <button className="btn sm" style={{ marginTop: 4, width: '100%', justifyContent: 'center' }} disabled={!!genBusy}
                        title="Sinh ảnh thật bằng AI theo brief, lưu vào Tài nguyên" onClick={() => void genFor(n)}>
                        <Sparkles size={13} />{genBusy === n.url ? 'Đang tạo…' : 'Tạo ảnh AI'}</button>}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {f?.design === 'generic' ? (
            // Bộ Thiết kế tự do: chỉ hiện kết quả sau khi AI sinh — poster + ảnh quảng cáo + bài đăng chung
            current.length === 0 ? (
              <Card><Empty icon={<Sparkles />}>Chưa có kết quả. Bấm “Tạo lại bộ nội dung” ở trên để AI sinh poster, ảnh quảng cáo và bài đăng.</Empty></Card>
            ) : (
              <div className="bs-grid">
                <div className="col" style={{ gap: 16 }}>
                  {current.filter((o) => o.kind === 'poster' || o.kind === 'ad_image').map((o) => (
                    <ImageOutCard key={o.id} o={o} checks={checkOutput(o, f, verOf(o), detail!.active_version_id)} onReview={review} />
                  ))}
                </div>
                <div className="col" style={{ gap: 16 }}>
                  {current.filter((o) => o.kind === 'post').map((o) => (
                    <TextCard key={o.id} o={o} checks={checkOutput(o, f, verOf(o), detail!.active_version_id)} onReview={review} />
                  ))}
                </div>
              </div>
            )
          ) : (
            <div className="bs-grid">
              {poster ? <PosterCard o={poster} srcOf={srcOf} missing={missing.length} checks={checkOutput(poster, f, verOf(poster), detail!.active_version_id)} onReview={review} projectId={projectId} /> : <Card><Empty>Chưa có poster cho {active.version}.</Empty></Card>}
              <div className="col" style={{ gap: 16 }}>
                {(['facebook', 'zalo'] as OutputKind[]).map((k) => { const o = byKind(k); return o
                  ? <TextCard key={k} o={o} checks={checkOutput(o, f, verOf(o), detail!.active_version_id)} onReview={review} />
                  : <Card key={k}><Empty>Chưa có {OUTPUT_KIND_LABEL[k]}.</Empty></Card>; })}
              </div>
            </div>
          )}
        </>
      )}

    </div>
  );
}

const StepTitle = ({ n, done, children }: { n: number; done?: boolean; children: ReactNode }) =>
  <span className="row nowrap" style={{ gap: 8 }}><span className={`bs-step ${done ? 'done' : ''}`}>{done ? '✓' : n}</span><span>{children}</span></span>;

const Fact = ({ k, v }: { k: string; v: string }) => <div className="bs-fact"><span>{k}</span><b>{v || <i className="muted">— thiếu —</i>}</b></div>;

/* ------------------------------------------- output dạng ảnh AI thật ---- */

function ImageOutCard({ o, checks, onReview }: { o: Output; checks: Check[]; onReview: (o: Output, s: 'approved' | 'rejected', c: Check[]) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const path = (o.payload as { path?: string }).path ?? o.content;
  useEffect(() => {
    let off = false; setErr('');
    void resolveUrl(path ?? '').then((u) => { if (!off) setUrl(u); if (!off && !u) setErr('Không đọc được ảnh trong Tài nguyên.'); })
      .catch((e: Error) => !off && setErr(e.message));
    return () => { off = true; };
  }, [path]);
  const name = `${o.title.split(' — ')[0].toLowerCase().replace(/\s+/g, '-')}.png`;
  return (
    <Card title={<span className="row nowrap" style={{ gap: 6 }}><FileImage size={15} />{o.title}</span>} actions={
      url ? <button className="btn sm" onClick={async () => { const b = await (await fetch(url)).blob(); saveBlob(b, name); }}><Download size={13} />Tải PNG</button> : undefined}>
      {err && <div className="note small" style={{ color: 'var(--danger)', marginBottom: 8 }}>{err}</div>}
      {url ? <img src={url} alt={o.title} style={{ width: '100%', borderRadius: 10, display: 'block' }} />
        : <Empty icon={<FileImage />}>{(o.payload as { error?: string }).error ?? 'Đang tải ảnh…'}</Empty>}
      <div className="small muted" style={{ marginTop: 6 }}>Đã lưu trong Tài nguyên của dự án. Duyệt để đưa vào Thư viện nội dung.</div>
      <ReviewBar o={o} checks={checks} onReview={onReview} />
    </Card>
  );
}



function ReviewBar({ o, checks, onReview }: { o: Output; checks: Check[]; onReview: (o: Output, s: 'approved' | 'rejected', c: Check[]) => void }) {
  const pass = !checks.some((c) => c.hard && !c.ok);
  return (
    <div className="bs-review">
      <Badge tone={o.status === 'approved' ? 'success' : o.status === 'rejected' ? 'danger' : 'info'}>{OUTPUT_STATUS_LABEL[o.status]}</Badge>
      {o.review_note && <span className="small muted ellipsis" style={{ flex: 1 }}>{o.review_note}</span>}
      <span style={{ flex: 1 }} />
      <button className="btn sm" onClick={() => onReview(o, 'rejected', checks)}><X size={13} />Loại</button>
      <button className="btn sm primary" disabled={!pass || o.status === 'approved'} title={pass ? '' : 'Chưa qua kiểm tra thông tin'} onClick={() => onReview(o, 'approved', checks)}><Check size={13} />Duyệt</button>
    </div>
  );
}

export async function uploadAsset(projectId: string, name: string, blob: Blob, bucket = 'asset', folder = 'thiet-ke') {
  if (!supabase) throw new Error('Chưa cấu hình Supabase');
  const path = `${projectId}/${folder}/${name}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { upsert: true, contentType: blob.type });
  if (error) throw new Error(/row-level|policy|403/i.test(error.message) ? 'Chỉ trưởng project / admin được lưu vào kho' : error.message);
  return path;
}
export const saveBlob = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

/* ------------------------------------------------------------- poster PNG -- */

function PosterCard({ o, srcOf, missing, checks, onReview, projectId }: {
  o: Output; srcOf: (u: string) => string | null; missing: number; checks: Check[];
  onReview: (o: Output, s: 'approved' | 'rejected', c: Check[]) => void; projectId: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const key = o.content + JSON.stringify([...o.content.matchAll(/href="([^"]+)"/g)].map((m) => srcOf(m[1].replace(/&amp;/g, '&'))));

  useEffect(() => {
    let off = false; setReady(false); setErr('');
    (async () => {
      // Nhúng ảnh vào SVG dưới dạng data URL để vẽ lên canvas → PNG.
      let svg = o.content;
      for (const m of [...svg.matchAll(/href="([^"]+)"/g)]) {
        const raw = m[1].replace(/&amp;/g, '&'); const src = srcOf(raw);
        svg = svg.replace(m[0], src ? `href="${await toDataUrl(src)}"` : 'href=""');
      }
      const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      const c = canvas.current; if (!c || off) return;
      c.width = 1080; c.height = 1350;
      const g = c.getContext('2d')!; g.clearRect(0, 0, 1080, 1350); g.drawImage(img, 0, 0, 1080, 1350);
      setReady(true);
    })().catch((e: Error) => !off && setErr(e.message));
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const png = () => new Promise<Blob>((res, rej) => canvas.current!.toBlob((b) => (b ? res(b) : rej(new Error('Không xuất được PNG'))), 'image/png'));
  const name = `${o.title.split(' — ')[0].toLowerCase().replace(/\s+/g, '-')}-1080x1350.png`;
  return (
    <Card title={<StepTitle n={2}>Poster PNG 1080×1350</StepTitle>} actions={<>
      <button className="btn sm" disabled={!ready} onClick={async () => saveBlob(await png(), name)}><Download size={13} />Tải PNG</button>
      <button className="btn sm" disabled={!ready} onClick={async () => { try { await uploadAsset(projectId, name, await png()); toast('Đã lưu poster vào Assets'); } catch (e) { toast((e as Error).message, true); } }}><Upload size={13} />Lưu vào Assets</button>
    </>}>
      {missing > 0 && <div className="note small" style={{ marginBottom: 8 }}>Còn {missing} ảnh chưa có — poster sẽ thiếu ảnh/logo tương ứng.</div>}
      {err && <div className="note small" style={{ color: 'var(--danger)', marginBottom: 8 }}>{err}</div>}
      <div className="bs-poster"><canvas ref={canvas} /></div>
      <ReviewBar o={o} checks={checks} onReview={onReview} />
    </Card>
  );
}

/* ------------------------------------------------------- bài FB / Zalo -- */

function TextCard({ o, checks, onReview }: { o: Output; checks: Check[]; onReview: (o: Output, s: 'approved' | 'rejected', c: Check[]) => void }) {
  return (
    <Card title={<StepTitle n={3}>{OUTPUT_KIND_LABEL[o.kind]} <span className="muted">· {words(o.content)} từ</span></StepTitle>} actions={
      <button className="btn sm" onClick={() => { void navigator.clipboard.writeText(o.content); toast('Đã sao chép'); }}><Copy size={13} />Sao chép</button>}>
      <div className="bs-text">{o.content}</div>
      <ReviewBar o={o} checks={checks} onReview={onReview} />
    </Card>
  );
}
