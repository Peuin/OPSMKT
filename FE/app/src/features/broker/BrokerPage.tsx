import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Clock, Download, Plus, RefreshCw, Send, Sparkles, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { Badge, Card, Empty, Field, Input, Modal, PageHeader, Select, TextArea, copy, fmtDate, toast } from '../../components/ui';
import { useOrgMe } from '../auth/session';
import { ACCT_STATUS_LABEL } from '../../services/org';
import { projectApi, MEMBER_ROLE_LABEL, type CampaignTask, type DbMember, type DbProject } from '../../services/projects';
import { effectiveRules, rulesApi, type EngagementRule } from '../../services/rules';
import {
  brokerApi, inWindow, kindOf, statusOf, templateCsv, toTemplateRows, verifyScenarioCsv, vnDay, vnTime, vnTodayStartIso, KIND_LABEL, STATUS_INFO,
  type ImportResult, type Interaction, type ReviewItem, type ReviewStatus, type SubmissionStatus, type TemplateRow,
} from '../../services/broker';

const StatusBadge = ({ s }: { s: SubmissionStatus }) => <span title={STATUS_INFO[s].hint}><Badge tone={STATUS_INFO[s].tone}>{STATUS_INFO[s].label}</Badge></span>;
const daysAgoIso = (n: number) => new Date(new Date(vnTodayStartIso()).getTime() - n * 86_400_000).toISOString();
const fmtDay = (iso: string) => vnDay(iso).split('-').reverse().slice(0, 2).join('/');

const fmtWindow = (r: EngagementRule) => (r.window_start && r.window_end ? `${r.window_start.slice(0, 5)}–${r.window_end.slice(0, 5)}` : null);

export function BrokerPage() {
  const { me, loading: meLoading } = useOrgMe();
  const [memberships, setMemberships] = useState<DbMember[] | null>(null);
  const [projects, setProjects] = useState<DbProject[]>([]);
  const [rules, setRules] = useState<EngagementRule[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);   // member_id đang chọn
  const [logs, setLogs] = useState<Interaction[]>([]);
  const [err, setErr] = useState('');
  const [logFor, setLogFor] = useState<EngagementRule | null>(null);
  const [recent, setRecent] = useState<Interaction[]>([]);  // 30 ngày gần nhất (gồm bản nháp)
  const [histView, setHistView] = useState<'today' | 'draft' | 'all'>('today');
  const [importing, setImporting] = useState<null | 'manual' | 'verify'>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{ type: 'submit' } | { type: 'delete'; log: Interaction } | null>(null);

  const emp = me?.employee ?? null;

  // memberships + tên project (RLS-scoped) + chỉ tiêu đang áp dụng cho mình
  const loadBase = useCallback(async () => {
    if (!emp) { setMemberships(null); return; }
    const [ms, ps, rl] = await Promise.all([
      brokerApi.myMemberships(emp.id),
      projectApi.list(),
      rulesApi.list(emp.id),
    ]);
    setMemberships(ms);
    setProjects(ps);
    setRules(effectiveRules(rl.defaults, rl.overrides).map((r) => r.rule).filter((r) => r.active));
    setSel((s) => s && ms.some((m) => m.id === s) ? s : ms.find((m) => m.status === 'active')?.id ?? ms[0]?.id ?? null);
  }, [emp?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // nhật ký hôm nay của membership đang chọn
  const loadWork = useCallback(async () => {
    if (!sel) { setLogs([]); setRecent([]); return; }
    const all = await brokerApi.interactions({ member_id: sel, from: daysAgoIso(30) });
    const start = vnTodayStartIso();
    setRecent(all);
    setLogs(all.filter((l) => l.created_at >= start));
  }, [sel]);

  const reload = useCallback(() => { setErr(''); loadBase().then(loadWork).catch((e: Error) => setErr(e.message)); }, [loadBase, loadWork]);
  useEffect(() => { void reload(); }, [reload]);

  const projOf = (m: DbMember) => projects.find((p) => p.id === m.project_id);
  const selMember = memberships?.find((m) => m.id === sel) ?? null;

  const doneToday = useMemo(() => {
    const c: Record<string, number> = {};
    // Bản bị loại không tính; chờ duyệt / không xác minh được vẫn tính (không phải vi phạm).
    for (const l of logs) if (statusOf(l) !== 'REJECTED') c[l.kind] = (c[l.kind] ?? 0) + 1;
    return c;
  }, [logs]);

  // Bảng chỉ tiêu: dòng cha + các nhóm con (parent_code), đúng layout spec.
  const table = useMemo(() => {
    const all = rules ?? [];
    const top = all.filter((r) => !r.parent_code);
    return top.map((r) => ({ rule: r, children: all.filter((c) => c.parent_code === r.code) }));
  }, [rules]);

  const drafts = recent.filter((l) => statusOf(l) === 'DRAFT');
  const submitAll = async () => {
    if (!sel || !drafts.length) return;
    setSubmitting(true);
    try { const r = await brokerApi.submit(sel); toast(`Đã nộp ${r.submitted} bản ghi — trạng thái Chờ duyệt`); await loadWork(); }
    catch (e) { toast((e as Error).message, true); } finally { setSubmitting(false); }
  };
  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + templateCsv(emp?.employee_code ?? 'NV000')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'template-ghi-nhan-tuong-tac.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const delLog = async (l: Interaction) => {
    try { await brokerApi.removeInteraction(l.id); toast('Đã xóa'); await loadWork(); } catch (e) { toast((e as Error).message, true); }
  };

  if (meLoading) return <div className="page"><PageHeader title="Công việc của tôi" /><div className="muted">Đang tải…</div></div>;
  if (!emp) return <div className="page"><PageHeader title="Công việc của tôi" /><Card><Empty>Tài khoản chưa gắn hồ sơ nhân sự.</Empty></Card></div>;

  if (memberships === null) return <div className="page">
    <PageHeader title="Công việc của tôi" />
    <Card>{err ? <><p role="alert">{err}</p><button className="btn" onClick={reload}>Thử lại</button></> : <p role="status">Đang tải dự án…</p>}</Card>
  </div>;

  // Tiến độ hôm nay: chỉ tiêu lá (không có nhóm con) mới ghi nhận trực tiếp.
  const leaves = table.flatMap(({ rule, children }) => (children.length ? children : [rule]));
  const doneOf = (r: EngagementRule) => { const k = kindOf(r); return k ? (doneToday[k] ?? 0) : 0; };
  const needAll = leaves.reduce((n, r) => n + r.min_per_day, 0);
  const doneAll = leaves.reduce((n, r) => n + Math.min(doneOf(r), r.min_per_day), 0);
  const completed = leaves.filter((r) => doneOf(r) >= r.min_per_day).length;
  const pct = needAll ? Math.round((doneAll / needAll) * 100) : 0;
  const now = vnTime(new Date().toISOString());
  const nextWindow = leaves
    .filter((r) => r.window_start && r.window_end && doneOf(r) < r.min_per_day && now <= r.window_end.slice(0, 5))
    .sort((x, y) => x.window_start!.localeCompare(y.window_start!))[0];
  const hour = Number(now.slice(0, 2));
  const hello = hour < 5 ? 'Xin chào' : hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  return (
    <div className="page bk">
      <PageHeader crumb="Cá nhân" title="Công việc của tôi"
        sub={`${hello}, ${emp.display_name} · ${emp.employee_code} · ${vnDay().split('-').reverse().join('/')}`}
        actions={<button className="btn icon" title="Tải lại" onClick={reload}><RefreshCw /></button>} />
      {err && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{err}</div>}

      {memberships.length === 0 ? <Card><Empty>Bạn chưa được thêm vào dự án nào. Nhờ admin hoặc trưởng dự án thêm bạn.</Empty></Card> : (<>
        {/* ------------------------------------------------ chọn dự án -- */}
        <div className="bk-projects" role="group" aria-label="Dự án đang tham gia">
          {memberships.map((m) => {
            const p = projOf(m);
            return (
              <button key={m.id} aria-pressed={m.id === sel} className={`bk-project ${m.id === sel ? 'on' : ''}`} onClick={() => setSel(m.id)}>
                <span className="logo-dot" style={{ width: 26, height: 26 }}>{(p?.name ?? '?')[0]}</span>
                <span className="col" style={{ gap: 1, alignItems: 'flex-start', minWidth: 0 }}>
                  <span className="strong ellipsis">{p?.name ?? m.project_id.slice(0, 8)}</span>
                  <span className="small muted ellipsis">{MEMBER_ROLE_LABEL[m.project_role]}{m.title ? ` · ${m.title}` : ''}{m.status !== 'active' ? ' · tạm dừng' : ''}</span>
                </span>
              </button>
            );
          })}
        </div>

        {selMember?.project_role === 'lead' ? (
          <ReviewPanel key={selMember.id} projectId={selMember.project_id} projectName={projOf(selMember)?.name ?? ''} myEmployeeId={emp.id} />
        ) : (<>
        {/* ------------------------------------------- tiến độ hôm nay -- */}
        <div className="card bk-hero">
          <div className="bk-ring" style={{ ['--p' as string]: `${pct}` }}><b>{pct}%</b></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="small muted">Tiến độ hôm nay · {selMember ? projOf(selMember)?.name ?? '' : ''}</div>
            <div className="bk-hero-title">{completed === leaves.length && leaves.length ? 'Đã hoàn thành mọi chỉ tiêu' : `${completed}/${leaves.length} chỉ tiêu đạt · ${doneAll}/${needAll} lượt`}</div>
            {nextWindow
              ? <div className="small row" style={{ gap: 6 }}><Clock size={13} />{now >= nextWindow.window_start!.slice(0, 5) ? 'Đang trong khung giờ' : 'Khung giờ tiếp theo'}: <b>{nextWindow.label || nextWindow.code}</b> {fmtWindow(nextWindow)}</div>
              : <div className="small muted">Không còn chỉ tiêu nào bị giới hạn khung giờ hôm nay.</div>}
          </div>
          <div className="bk-hero-stats">
            <div><b>{logs.length}</b><span>bản ghi hôm nay</span></div>
            <div><b>{Math.max(0, needAll - doneAll)}</b><span>lượt còn thiếu</span></div>
          </div>
        </div>

        {selMember?.project_role === 'member' && selMember.status === 'active' &&
          <CampaignTasks key={selMember.id} memberId={selMember.id} />}
        <div className="bk-submitbar">
          <div className="bk-submit-copy">
            <strong>{drafts.length ? `${drafts.length} bản ghi chưa nộp` : 'Chưa có bản ghi cần nộp'}</strong>
          </div>
          <div className="bk-submit-actions">
            <button className="btn sm" onClick={downloadTemplate}><Download size={14} />Tải mẫu CSV</button>
            <button className="btn sm" onClick={() => setImporting('manual')}><Upload size={14} />Nhập từ tệp</button>
            <button className="btn sm" onClick={() => setImporting('verify')} title="Nạp kịch bản dữ liệu xác thực (đủ các ca kiểm tra) rồi nộp"><ShieldCheck size={14} />Import xác thực</button>
            <button className="btn sm primary" disabled={!drafts.length || submitting} onClick={() => setConfirmation({ type: 'submit' })}><Send size={14} />{submitting ? 'Đang nộp…' : 'Nộp duyệt'}</button>
          </div>
        </div>

        <div className="bk-grid">
          {/* ------------------------------------------ nhiệm vụ hôm nay -- */}
          <Card title="Nhiệm vụ tương tác hôm nay">
            {table.length === 0 ? <Empty>Chưa có chỉ tiêu nào — xem mục Quy định tương tác.</Empty> : (
              <div className="bk-tasks">
                {table.map(({ rule: r, children }) => (
                  <div key={r.id ?? r.code} className="bk-task-group">
                    <TaskRow r={r} done={children.length ? children.reduce((n, c) => n + doneOf(c), 0) : doneOf(r)} now={now}
                      onLog={children.length ? undefined : () => setLogFor(r)} />
                    {children.length > 0 && (
                      <div className="bk-task-kids">
                        {children.map((c) => <TaskRow key={c.id ?? c.code} r={c} done={doneOf(c)} now={now} child onLog={() => setLogFor(c)} />)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="bk-side">
            {/* ------------------------------------------ lịch sử ghi nhận -- */}
            <Card title="Lịch sử ghi nhận" actions={
              <Select className="select sm" value={histView} onChange={(e) => setHistView(e.target.value as typeof histView)}
                options={[{ value: 'today', label: `Hôm nay (${logs.length})` }, { value: 'draft', label: `Chưa nộp (${drafts.length})` }, { value: 'all', label: `30 ngày (${recent.length})` }]} />
            }>
              {(() => {
                const list = histView === 'today' ? logs : histView === 'draft' ? drafts : recent;
                if (!list.length) return <div className="small muted">{histView === 'draft' ? 'Không có bản ghi nào chưa nộp.' : 'Chưa có bản ghi nào. Bấm “Ghi nhận” ở nhiệm vụ hoặc import lịch sử.'}</div>;
                return (
                  <div className="bk-timeline">
                    {list.map((l) => {
                      const rule = rules?.find((r) => kindOf(r) === l.kind);
                      const inW = rule ? inWindow(l.created_at, rule.window_start, rule.window_end) : true;
                      const st = statusOf(l);
                      return (
                        <div key={l.id} className="bk-log">
                          <span className="bk-log-time">{histView === 'today' ? vnTime(l.created_at) : <>{fmtDay(l.created_at)}<br />{vnTime(l.created_at)}</>}</span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="row" style={{ gap: 6 }}>
                              <span className="strong small">{rule?.label || KIND_LABEL[l.kind] || l.kind}</span>
                              <StatusBadge s={st} />
                              {rule?.window_start && !inW && <Badge tone="warning">Lệch giờ</Badge>}
                            </div>
                            {(l.source_ref || l.url || l.note || l.platform || l.submission_id) && (
                              <div className="small muted ellipsis">
                                {l.platform && <span style={{ marginRight: 6 }}>{l.platform}{l.account_claim ? ` · ${l.account_claim}` : ''}</span>}
                                {l.source_ref && <span className="rule-code" style={{ marginRight: 6 }}>{l.source_ref}</span>}
                                {l.url && <a href={l.url} target="_blank" rel="noreferrer" style={{ color: 'var(--info)', marginRight: 6 }}>xem bài</a>}
                                {l.note}
                              </div>
                            )}
                            {l.review_note && <div className="small" style={{ color: st === 'REJECTED' ? 'var(--danger)' : 'var(--text-subtle)' }}>↳ {l.review_note}</div>}
                          </div>
                          {(st === 'DRAFT' || st === 'PENDING') && <button className="btn sm icon ghost" title="Xoá bản ghi" onClick={() => setConfirmation({ type: 'delete', log: l })}><Trash2 size={13} /></button>}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </Card>

            {/* ---------------------------------------- tài khoản các kênh -- */}
            <Card title="Tài khoản các kênh">
              {(me?.accounts ?? []).length === 0 ? <div className="small muted">Chưa có tài khoản kênh nào. Nhờ admin thêm ở Sơ đồ tổ chức.</div> : (
                <div className="col" style={{ gap: 0 }}>
                  {(me?.accounts ?? []).map((a) => (
                    <div key={a.id} className="bk-acct">
                      <span className="pf-dot sm" style={{ background: PF_COLOR[a.platform] ?? '#888' }} title={a.platform}>{a.platform[0]}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="strong small ellipsis">{a.url ? <a href={a.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{a.handle}</a> : a.handle}</div>
                        <div className="small muted">{a.platform}</div>
                      </div>
                      <Badge tone={a.status === 'active' ? 'success' : a.status === 'paused' ? 'warning' : 'danger'}>{ACCT_STATUS_LABEL[a.status] ?? a.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </>)}

      </>)}

      {confirmation && <Modal title={confirmation.type === 'submit' ? 'Nộp bản ghi để duyệt' : 'Xóa bản ghi'} onClose={() => setConfirmation(null)}
        footer={<>
          <button className="btn" onClick={() => setConfirmation(null)}>Hủy</button>
          <button className={`btn ${confirmation.type === 'submit' ? 'primary' : 'danger'}`} onClick={() => {
            setConfirmation(null);
            if (confirmation.type === 'submit') void submitAll();
            else void delLog(confirmation.log);
          }}>{confirmation.type === 'submit' ? 'Nộp duyệt' : 'Xóa bản ghi'}</button>
        </>}>
        <p>{confirmation.type === 'submit' ? `Nộp ${drafts.length} bản ghi cho trưởng dự án. Sau khi nộp, bản ghi sẽ được khóa chỉnh sửa.` : 'Bạn muốn xóa bản ghi này?'}</p>
      </Modal>}
      {importing && selMember && <ImportModal memberId={selMember.id} brokerCode={emp.employee_code}
        preset={importing === 'verify' ? { name: 'kich-ban-xac-thuc.csv', text: verifyScenarioCsv(emp.employee_code, me?.accounts?.[0]?.handle ?? '') } : undefined}
        onClose={() => setImporting(null)}
        onDone={async () => { setHistView('draft'); await loadWork(); }} />}
      {logFor && selMember && <LogModal rule={logFor} memberId={selMember.id} onClose={() => setLogFor(null)}
        onSaved={async () => { setLogFor(null); await loadWork(); }} />}
    </div>
  );
}

function CampaignTasks({ memberId }: { memberId: string }) {
  const [tasks, setTasks] = useState<CampaignTask[]>([]);
  const [selected, setSelected] = useState<CampaignTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    projectApi.myCampaignTasks(memberId)
      .then((data) => { if (active) setTasks(data); })
      .catch((error: Error) => { if (active) setError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [memberId, refresh]);

  return (
    <Card title="Công việc từ chiến dịch" actions={<button className="btn sm icon" aria-label="Tải lại công việc" disabled={loading}
      onClick={() => { setError(''); setLoading(true); setRefresh((value) => value + 1); }}><RefreshCw size={14} /></button>}>
      {loading ? <p role="status" className="small muted">Đang tải công việc…</p> :
        error ? <p role="alert">{error}</p> :
        !tasks.length ? <Empty>Chưa có bài từ chiến dịch đang chạy.</Empty> :
        <div className="col" style={{ gap: 6 }}>{tasks.map((task) => (
          <div className="row between" key={task.id}>
            <div className="grow">
              <strong>{task.campaigns.title}</strong>
              <p className="small muted">{task.platform}{task.campaigns.end_date ? ` · Hạn ${fmtDate(task.campaigns.end_date)}` : ''}</p>
            </div>
            <button className="btn sm" onClick={() => setSelected(task)}>Xem nội dung</button>
          </div>
        ))}</div>}
      {selected && <Modal lg title={`${selected.campaigns.title} · ${selected.platform}`} onClose={() => setSelected(null)}
        footer={selected.content && <button className="btn primary" onClick={() => copy(selected.content)}>Sao chép nội dung</button>}>
        {selected.content ? <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.content}</p> : <p>Chưa có nội dung bài.</p>}
        {selected.url && /^https?:\/\//i.test(selected.url) && <a href={selected.url} target="_blank" rel="noreferrer">Mở bài đăng</a>}
      </Modal>}
    </Card>
  );
}

const PF_COLOR: Record<string, string> = { Facebook: '#1877f2', TikTok: '#010101', YouTube: '#ff0000', Zalo: '#0068ff', Instagram: '#e1306c' };

/** Một nhiệm vụ: tiến độ done/need, ghi chú, khung giờ (đang mở / chưa đến / đã qua) và nút ghi nhận. */
function TaskRow({ r, done, now, child, onLog }: { r: EngagementRule; done: number; now: string; child?: boolean; onLog?: () => void }) {
  const need = r.min_per_day;
  const ok = done >= need;
  const win = fmtWindow(r);
  const ws = r.window_start?.slice(0, 5), we = r.window_end?.slice(0, 5);
  const winState = !ws || !we ? null : now < ws ? 'soon' : now > we ? 'past' : 'open';
  return (
    <div className={`bk-task ${child ? 'child' : ''} ${ok ? 'ok' : ''}`}>
      <div className="bk-task-main">
        <div className="row bk-task-label" style={{ gap: 8, minWidth: 0 }}>
          <span className="strong ellipsis">{r.label || r.code}</span>
          {r.require_source && <span className="rule-chip on">Cần mã bài nguồn</span>}
          {win && <span className={`rule-chip bk-win ${winState}`}><Clock size={12} />{win}{winState === 'open' ? ' · đang mở' : winState === 'past' ? ' · đã qua' : ''}</span>}
        </div>
        {r.note && <div className="small muted ellipsis">{r.note}</div>}
        <div className="bk-bar"><span style={{ width: `${need ? Math.min(100, (done / need) * 100) : 100}%` }} /></div>
      </div>
      <div className="bk-task-count"><b>{done}</b>/{need}{ok && <span className="bk-check">✓</span>}</div>
      <div style={{ width: 104, flex: 'none', textAlign: 'right' }}>
        {onLog && kindOf(r) ? <button className={`btn sm ${ok ? '' : 'primary'}`} onClick={onLog}><Plus size={13} />Ghi nhận</button>
          : !onLog ? <span className="small muted">tổng nhóm</span> : null}
      </div>
    </div>
  );
}

function LogModal({ rule, memberId, onClose, onSaved }: { rule: EngagementRule; memberId: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ source_ref: '', url: '', note: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));
  const kind = kindOf(rule);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!kind) return;
    if (rule.require_source && !f.source_ref.trim()) { toast('Cần mã bài nguồn', true); return; }
    setBusy(true);
    try {
      await brokerApi.logInteraction({
        member_id: memberId, kind,
        source_ref: f.source_ref || undefined,
        url: f.url || undefined, note: f.note || undefined,
      });
      toast(`Đã ghi nhận ${rule.label || rule.code}`); onSaved();
    } catch (err) { toast((err as Error).message, true); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Ghi nhận: ${rule.label || rule.code}`} onClose={onClose}>
      <form onSubmit={submit} className="col" style={{ gap: 12 }}>
        {fmtWindow(rule) && <div className="small muted">Khung giờ yêu cầu: {fmtWindow(rule)} (giờ VN)</div>}
        <Field label={rule.require_source ? 'Mã bài nguồn (bắt buộc)' : 'Mã bài nguồn'}>
          <Input value={f.source_ref} onChange={(e) => set('source_ref', e.target.value)} placeholder="POST-A1" required={rule.require_source} />
        </Field>
        <Field label="URL bài đăng của bạn"><Input value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" /></Field>
        <Field label="Ghi chú"><TextArea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
        <button className="btn primary" disabled={busy || !kind}>{busy ? 'Đang lưu…' : 'Ghi nhận'}</button>
      </form>
    </Modal>
  );
}

/* ======================================================= import lịch sử -- */

function ImportModal({ memberId, brokerCode, onClose, onDone, preset }: { memberId: string; brokerCode: string; onClose: () => void; onDone: () => void; preset?: { name: string; text: string } }) {
  const [text, setText] = useState(preset?.text ?? '');
  const [fileName, setFileName] = useState(preset?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const parsed = useMemo(() => (text.trim() ? toTemplateRows(text) : null), [text]);
  const foreign = parsed?.rows.filter((r) => r.broker_id && r.broker_id.toUpperCase() !== brokerCode.toUpperCase()).length ?? 0;

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) { toast('Hãy lưu file Excel dưới dạng CSV (UTF-8) rồi import lại', true); return; }
    setFileName(f.name); setResult(null); setText(await f.text());
  };
  const run = async () => {
    if (!parsed || parsed.missing.length || !parsed.rows.length) return;
    setBusy(true);
    try {
      const r = await brokerApi.importRows(memberId, parsed.rows as TemplateRow[]);
      setResult(r);
      toast(`Đã nhập ${r.inserted} bản ghi${r.skipped ? `, bỏ qua ${r.skipped} trùng` : ''}${r.errors.length ? `, ${r.errors.length} lỗi` : ''}`, r.inserted === 0 && r.errors.length > 0);
      if (r.inserted) onDone();
    } catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };

  return (
    <Modal lg title="Import lịch sử ghi nhận tương tác" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{result ? 'Đóng' : 'Huỷ'}</button>
        {!result && <button className="btn primary" disabled={busy || !parsed || !!parsed.missing.length || !parsed.rows.length} onClick={run}>
          <Upload size={13} />{busy ? 'Đang nhập…' : `Nhập ${parsed?.rows.length ?? 0} dòng`}</button>}
      </>}>
      <div className="col" style={{ gap: 12 }}>
        <div className="small muted">
          File CSV (dấu phẩy, chấm phẩy hoặc tab) với các cột: <span className="rule-code">submission_id, broker_id, account_claim, platform, metric, post_type_claim, company_post_id, submitted_url, image_file, submitted_at</span>.
          Dòng nhập vào ở trạng thái <b>Chưa nộp</b> — kiểm tra rồi bấm “Nộp cho Quản lý”. Nhập lại cùng <code>submission_id</code> sẽ được bỏ qua.
        </div>
        <label className="bk-drop">
          <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={(e) => onFile(e.target.files?.[0])} hidden />
          <Upload size={18} />
          <span>{fileName ? <b>{fileName}</b> : 'Chọn file CSV'} <span className="muted">hoặc dán nội dung bên dưới</span></span>
        </label>
        <TextArea rows={4} value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} placeholder="Dán dữ liệu từ Excel/Google Sheets (kèm dòng tiêu đề)…" style={{ fontFamily: 'var(--mono, monospace)', fontSize: 12 }} />

        {parsed && parsed.missing.length > 0 && <div className="note" style={{ color: 'var(--danger)' }}>Thiếu cột: {parsed.missing.join(', ')}</div>}
        {parsed && !parsed.missing.length && (
          <>
            <div className="small">{parsed.rows.length} dòng{foreign ? <span style={{ color: 'var(--danger)' }}> · {foreign} dòng có broker_id khác mã của bạn ({brokerCode}) sẽ bị từ chối</span> : null}</div>
            <div className="table-wrap" style={{ maxHeight: 220, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>submission_id</th><th>platform</th><th>metric</th><th>post_type</th><th>company_post</th><th>submitted_at</th></tr></thead>
                <tbody>{parsed.rows.slice(0, 50).map((r, i) => (
                  <tr key={i}><td className="small">{r.submission_id}</td><td className="small">{r.platform}</td><td className="small">{r.metric}</td>
                    <td className="small">{r.post_type_claim}</td><td className="small">{r.company_post_id}</td><td className="small">{r.submitted_at}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
        {result && (
          <div className="note">
            <b>Kết quả:</b> nhập {result.inserted}, bỏ qua {result.skipped} trùng, lỗi {result.errors.length}.
            {result.errors.length > 0 && <ul style={{ margin: '6px 0 0 18px' }}>{result.errors.slice(0, 20).map((e) => <li key={e.row} className="small">Dòng {e.row}: {e.error}</li>)}</ul>}
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ================================================ trưởng dự án: duyệt -- */

const REVIEW_ORDER: ReviewStatus[] = ['PENDING', 'VERIFIED', 'UNAVAILABLE', 'REJECTED'];

function ReviewPanel({ projectId, projectName, myEmployeeId }: { projectId: string; projectName: string; myEmployeeId: string }) {
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [status, setStatus] = useState<ReviewStatus | ''>('PENDING');
  const [who, setWho] = useState('');
  const [days, setDays] = useState(7);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setErr('');
    try {
      const rows = await brokerApi.reviewQueue({ project_id: projectId, from: daysAgoIso(days) });
      setItems(rows.filter((r) => r.employee_id !== myEmployeeId));   // chỉ dữ liệu thành viên đã nộp
    } catch (e) { setErr((e as Error).message); setItems([]); }
  }, [projectId, days, myEmployeeId]);
  useEffect(() => { void load(); }, [load]);

  const all = items ?? [];
  const people = useMemo(() => {
    const m = new Map<string, { id: string; name: string; code: string; c: Record<ReviewStatus, number> }>();
    for (const r of all) {
      const p = m.get(r.employee_id) ?? { id: r.employee_id, name: r.display_name, code: r.employee_code, c: { PENDING: 0, VERIFIED: 0, UNAVAILABLE: 0, REJECTED: 0 } };
      p.c[statusOf(r) as ReviewStatus]++; m.set(r.employee_id, p);
    }
    return [...m.values()].sort((a, b) => b.c.PENDING - a.c.PENDING || a.name.localeCompare(b.name));
  }, [all]);
  const totals = REVIEW_ORDER.reduce((o, s) => ({ ...o, [s]: all.filter((r) => statusOf(r) === s).length }), {} as Record<ReviewStatus, number>);
  const list = all.filter((r) => (!status || statusOf(r) === status) && (!who || r.employee_id === who));
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageItems = list.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const [rejection, setRejection] = useState<ReviewItem | null>(null);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const act = async (r: ReviewItem, s: ReviewStatus, note = '') => {
    try {
      const u = await brokerApi.review(r.id, s, note);
      setItems((xs) => xs?.map((x) => (x.id === r.id ? { ...x, ...u } : x)) ?? null);
      return true;
    } catch (e) { toast((e as Error).message, true); return false; }
  };
  const aiVerify = async () => {
    const ids = list.filter((r) => statusOf(r) === 'PENDING').map((r) => r.id);
    if (!ids.length) return;
    setBusy(true);
    try {
      const r = await brokerApi.verify({ project_id: projectId, ids });
      toast(`AI xác thực ${r.checked} bản: ${r.VERIFIED} hợp lệ · ${r.UNAVAILABLE} không xác minh được · ${r.REJECTED} không hợp lệ — xem lý do ở từng dòng`);
      await load();
    } catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };
  const pendingInView = list.filter((r) => statusOf(r) === 'PENDING').length;

  return (
    <>
      <div className="card bk-hero">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="small muted">Trưởng dự án · {projectName}</div>
          <div className="bk-hero-title">Duyệt dữ liệu thành viên đã nộp</div>
          <div className="small muted">Chờ duyệt và Không xác minh được là <b>chưa xác minh</b>, không phải vi phạm. Chỉ “Không hợp lệ” bị loại khỏi chỉ tiêu.</div>
        </div>
        <div className="bk-hero-stats">
          {REVIEW_ORDER.map((s) => (
            <button key={s} className={`bk-stat ${status === s ? 'on' : ''}`} aria-pressed={status === s} onClick={() => { setStatus(status === s ? '' : s); setPage(0); }} title={STATUS_INFO[s].hint}>
              <b>{totals[s] ?? 0}</b><span>{STATUS_INFO[s].label}</span>
            </button>
          ))}
        </div>
      </div>
      {err && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{err}</div>}

      <div className="bk-review">
        <Card title={`Bản ghi đã nộp (${list.length})`}>
          <div className="bk-review-filters">
            <Select className="select sm" aria-label="Trạng thái" value={status} onChange={(e) => { setStatus(e.target.value as ReviewStatus | ''); setPage(0); }}
              options={[{ value: '', label: 'Mọi trạng thái' }, ...REVIEW_ORDER.map((s) => ({ value: s, label: STATUS_INFO[s].label }))]} />
            <Select className="select sm" aria-label="Khoảng thời gian" value={String(days)} onChange={(e) => { setDays(Number(e.target.value)); setPage(0); }}
              options={[{ value: '1', label: 'Hôm nay' }, { value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }]} />
            <Select className="select sm" aria-label="Thành viên" value={who} onChange={(e) => { setWho(e.target.value); setPage(0); }}
              options={[{ value: '', label: 'Tất cả thành viên' }, ...people.map((p) => ({ value: p.id, label: `${p.name} · ${p.code}` }))]} />
            <button className="btn sm primary" disabled={busy || !pendingInView} onClick={aiVerify} title="AI xác thực các bản Chờ duyệt đang hiển thị (link/ảnh/chống trùng)">
              <Sparkles size={13} />{busy ? 'Đang xác thực…' : `AI xác thực${pendingInView ? ` (${pendingInView})` : ''}`}</button>
            <button className="btn sm icon" title="Tải lại" onClick={load}><RefreshCw size={13} /></button>
          </div>
          {items === null ? <div className="muted small">Đang tải…</div> : list.length === 0 ? <Empty>{all.length ? 'Không có bản ghi khớp bộ lọc.' : 'Chưa có thành viên nào nộp dữ liệu trong khoảng này.'}</Empty> : (
            <div className="table-wrap" tabIndex={0} aria-label="Bảng bản ghi đã nộp">
              <table className="table bk-review-table">
                <thead><tr><th>Thời điểm</th><th>Môi giới</th><th>Loại · kênh</th><th>Bằng chứng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>{pageItems.map((r) => {
                  const st = statusOf(r);
                  return (
                    <tr key={r.id}>
                      <td className="small nowrap">{fmtDay(r.created_at)} {vnTime(r.created_at)}</td>
                      <td><div className="strong small">{r.display_name}</div><div className="small muted">{r.employee_code}{r.submission_id ? ` · ${r.submission_id}` : ''}</div></td>
                      <td><div className="small strong">{KIND_LABEL[r.kind] ?? r.kind}</div><div className="small muted">{[r.platform, r.account_claim].filter(Boolean).join(' · ') || '—'}</div></td>
                      <td className="small" style={{ maxWidth: 240 }}>
                        {r.source_ref && <span className="rule-code" style={{ marginRight: 6 }}>{r.source_ref}</span>}
                        {r.url ? <a href={r.url} target="_blank" rel="noreferrer" style={{ color: 'var(--info)' }}>link</a> : <span className="muted">không link</span>}
                        {r.image_file && <span className="muted"> · 🖼 {r.image_file}</span>}
                        {r.note && <div className="muted ellipsis">{r.note}</div>}
                      </td>
                      <td><StatusBadge s={st} />{r.review_note && <div className="small muted" style={{ maxWidth: 200 }}>{r.review_note}</div>}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="row nowrap" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          {st !== 'VERIFIED' && <button className="btn sm icon" title="Xác minh" onClick={() => act(r, 'VERIFIED')}><Check size={13} /></button>}
                          {st !== 'UNAVAILABLE' && <button className="btn sm icon" title="Không xác minh được (không phải vi phạm)" onClick={() => act(r, 'UNAVAILABLE')}>?</button>}
                          {st !== 'REJECTED' && <button className="btn sm icon" title="Không hợp lệ" onClick={() => { setReason(''); setRejection(r); }}><X size={13} /></button>}
                          {st !== 'PENDING' && <button className="btn sm ghost" title="Đưa về Chờ duyệt" onClick={() => act(r, 'PENDING')}>Hoàn tác</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
          {pageCount > 1 && <div className="bk-pagination" aria-label="Phân trang bản ghi">
            <span className="small muted">{currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, list.length)} / {list.length} bản ghi</span>
            <button className="btn sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trước</button>
            <button className="btn sm" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)}>Sau</button>
          </div>}
        </Card>
      </div>
      {rejection && <Modal title="Đánh dấu không hợp lệ" onClose={() => { if (!rejecting) setRejection(null); }}
        footer={<>
          <button className="btn" disabled={rejecting} onClick={() => setRejection(null)}>Hủy</button>
          <button className="btn danger" disabled={rejecting || !reason.trim()} onClick={async () => {
            setRejecting(true);
            if (await act(rejection, 'REJECTED', reason.trim())) setRejection(null);
            setRejecting(false);
          }}>{rejecting ? 'Đang lưu…' : 'Xác nhận không hợp lệ'}</button>
        </>}>
        <Field label="Lý do" hint="Môi giới sẽ thấy lý do này trong lịch sử ghi nhận.">
          <TextArea aria-label="Lý do không hợp lệ" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} disabled={rejecting} />
        </Field>
      </Modal>}
    </>
  );
}
