// Dashboard vận hành trên trang Tổng quan: KPI tương tác của môi giới theo ngày / tháng.
// Nguồn: bản ghi đã nộp (không tính nháp), quy định tương tác (mặc định + riêng từng người),
// thành viên & bài viết của dự án. Bản "Không hợp lệ" không được tính vào KPI.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { Card, Empty } from '../../components/ui';
import { projectApi, type DbMember } from '../../services/projects';
import { effectiveRules, rulesApi, type EngagementRule } from '../../services/rules';
import { brokerApi, kindOf, statusOf, vnDay, vnTime, KIND_LABEL, STATUS_INFO, type InteractionKind, type ReviewItem, type ReviewStatus } from '../../services/broker';
import { useProjectContent } from '../../lib/projectContent';

// Màu theo loại tương tác (thứ tự cố định, đã kiểm tra mù màu) — màu đi theo loại, không theo thứ hạng.
const KINDS: InteractionKind[] = ['like', 'share', 'comment', 'post_remix', 'post_original'];
const KIND_COLOR: Record<InteractionKind, string> = { like: '#257de0', share: '#f47230', comment: '#00b894', post_remix: '#f2a600', post_original: '#ee7fac' };
const KIND_SHORT: Record<InteractionKind, string> = { like: 'Like', share: 'Share', comment: 'Comment', post_remix: 'Bài chế biến', post_original: 'Bài tự phát triển' };
const STATUS_COLOR: Record<ReviewStatus, string> = { VERIFIED: '#0aac23', PENDING: '#b4b4b4', UNAVAILABLE: '#fbb315', REJECTED: '#dc3c3d' };
const SEQ = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac']; // xanh nhạt → đậm (mức hoàn thành)

const pctColor = (p: number) => (p <= 0 ? '#efefef' : SEQ[Math.min(SEQ.length - 1, Math.floor(p * (SEQ.length - 1) + 0.0001))]);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const ddmm = (d: string) => d.slice(8, 10) + '/' + d.slice(5, 7);

type Scope = 'day' | 'month';
interface Leaf { rule: EngagementRule; kind: InteractionKind }
interface DayScore { done: number; need: number; met: boolean; missing: { label: string; lack: number }[] }

export function OpsDashboard({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [day, setDay] = useState(vnDay());
  const [scope, setScope] = useState<Scope>('day');
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [members, setMembers] = useState<DbMember[]>([]);
  const [rules, setRules] = useState<{ defaults: EngagementRule[]; overrides: EngagementRule[] }>({ defaults: [], overrides: [] });
  const [err, setErr] = useState('');
  const { posts, campaigns } = useProjectContent(projectId);

  const month = day.slice(0, 7);
  const load = useCallback(async () => {
    setErr(''); setItems(null);
    try {
      const [q, ms, rl] = await Promise.all([
        brokerApi.reviewQueue({ project_id: projectId, from: new Date(`${month}-01T00:00:00+07:00`).toISOString() }),
        projectApi.members(projectId),
        rulesApi.list(),
      ]);
      setItems(q.filter((x) => vnDay(x.created_at).startsWith(month)));
      setMembers(ms); setRules(rl);
    } catch (e) { setErr((e as Error).message); setItems([]); }
  }, [projectId, month]);
  useEffect(() => { void load(); }, [load]);

  // ------------------------------------------------------------- tính toán --
  const s = useMemo(() => {
    const all = items ?? [];
    const counted = all.filter((x) => statusOf(x) !== 'REJECTED');
    const people = members.filter((m) => m.project_role === 'member' && m.status === 'active')
      .map((m) => ({ id: m.employee_id, name: m.employees?.display_name ?? m.employee_id.slice(0, 6), code: m.employees?.employee_code ?? '' }));

    // Chỉ tiêu lá đang áp dụng cho từng người (mặc định công ty + quy định riêng).
    const leavesOf = new Map<string, Leaf[]>();
    for (const p of people) {
      const eff = effectiveRules(rules.defaults, rules.overrides.filter((o) => o.employee_id === p.id)).map((r) => r.rule).filter((r) => r.active);
      leavesOf.set(p.id, eff.filter((r) => !eff.some((c) => c.parent_code === r.code))
        .flatMap((r) => { const k = kindOf(r); return k ? [{ rule: r, kind: k }] : []; }));
    }
    // đếm[người][ngày][loại]
    const cnt = new Map<string, Map<string, Record<string, number>>>();
    for (const x of counted) {
      const d = vnDay(x.created_at);
      const byDay = cnt.get(x.employee_id) ?? new Map(); cnt.set(x.employee_id, byDay);
      const c = byDay.get(d) ?? {}; byDay.set(d, c); c[x.kind] = (c[x.kind] ?? 0) + 1;
    }
    const score = (emp: string, d: string): DayScore => {
      const c = cnt.get(emp)?.get(d) ?? {};
      let done = 0, need = 0; const missing: DayScore['missing'] = [];
      for (const { rule, kind } of leavesOf.get(emp) ?? []) {
        const got = c[kind] ?? 0; need += rule.min_per_day; done += Math.min(got, rule.min_per_day);
        if (got < rule.min_per_day) missing.push({ label: rule.label || rule.code, lack: rule.min_per_day - got });
      }
      return { done, need, met: need > 0 && done >= need, missing };
    };
    // Các ngày đã qua trong tháng (tính đến ngày đang chọn).
    const [y, mo] = month.split('-').map(Number);
    const lastDay = Math.min(new Date(y, mo, 0).getDate(), Number(day.slice(8, 10)));
    const days = Array.from({ length: lastDay }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

    const rows = people.map((p) => {
      const today = score(p.id, day);
      const perDay = days.map((d) => score(p.id, d));
      const daysMet = perDay.filter((x) => x.met).length;
      const mDone = perDay.reduce((n, x) => n + x.done, 0), mNeed = perDay.reduce((n, x) => n + x.need, 0);
      return { ...p, today, perDay, daysMet, monthPct: mNeed ? mDone / mNeed : 0, dayPct: today.need ? today.done / today.need : 0 };
    });

    const inScope = (x: ReviewItem) => (scope === 'day' ? vnDay(x.created_at) === day : true);
    const scoped = all.filter(inScope);
    const scopedCounted = scoped.filter((x) => statusOf(x) !== 'REJECTED');

    // theo kênh / theo bài: chồng theo loại tương tác
    const stack = (key: (x: ReviewItem) => string) => {
      const m = new Map<string, Record<string, number>>();
      for (const x of scopedCounted) { const k = key(x); const r = m.get(k) ?? {}; m.set(k, r); r[x.kind] = (r[x.kind] ?? 0) + 1; }
      return [...m.entries()].map(([k, r]) => ({ k, r, total: Object.values(r).reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
    };
    const byChannel = stack((x) => x.platform || 'Không rõ kênh');
    const withRef = scopedCounted.filter((x) => x.source_ref);
    const byPostRaw = (() => {
      const m = new Map<string, Record<string, number>>();
      for (const x of withRef) { const k = x.source_ref.toUpperCase(); const r = m.get(k) ?? {}; m.set(k, r); r[x.kind] = (r[x.kind] ?? 0) + 1; }
      return [...m.entries()].map(([k, r]) => ({ k, r, total: Object.values(r).reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
    })();

    const byStatus = (['VERIFIED', 'PENDING', 'UNAVAILABLE', 'REJECTED'] as ReviewStatus[]).map((st) => ({ st, n: scoped.filter((x) => statusOf(x) === st).length }));
    const byHour = Array.from({ length: 24 }, (_, h) => scopedCounted.filter((x) => Number(vnTime(x.created_at).slice(0, 2)) === h).length);
    const trend = days.map((d, i) => ({
      d, n: counted.filter((x) => vnDay(x.created_at) === d).length,
      met: rows.filter((r) => r.perDay[i].met).length,
    }));
    return { all, rows, days, byChannel, byPostRaw, noRef: scopedCounted.length - withRef.length, byStatus, byHour, trend, scoped, scopedCounted, people };
  }, [items, members, rules, day, month, scope]);

  const postLabel = (ref: string) => {
    const p = posts.find((x) => x.id.toUpperCase() === ref || (x.url && (x.url.toUpperCase().endsWith('/' + ref) || x.url.toUpperCase().includes(ref))));
    if (!p) return { title: ref, sub: 'không có trong dự án' };
    const c = campaigns.find((x) => x.id === p.campaign_id);
    return { title: ref, sub: [c?.title, p.platform].filter(Boolean).join(' · ') };
  };

  const metToday = s.rows.filter((r) => r.today.met).length;
  const top = [...s.rows].sort((a, b) => (scope === 'day' ? b.dayPct - a.dayPct : b.daysMet - a.daysMet || b.monthPct - a.monthPct)).filter((r) => (scope === 'day' ? r.dayPct > 0 : r.monthPct > 0)).slice(0, 8);
  const behind = s.rows.filter((r) => (scope === 'day' ? !r.today.met : r.daysMet < s.days.length))
    .sort((a, b) => (scope === 'day' ? a.dayPct - b.dayPct : a.daysMet - b.daysMet || a.monthPct - b.monthPct));
  const total = s.scoped.length;
  const verified = s.byStatus.find((x) => x.st === 'VERIFIED')!.n;
  const pending = s.byStatus.find((x) => x.st === 'PENDING')!.n;
  const scopeLabel = scope === 'day' ? `ngày ${ddmm(day)}` : `tháng ${month.slice(5)}/${month.slice(0, 4)}`;

  return (
    <section className="ops">
      {/* ------------------------------------------------------- bộ lọc -- */}
      <div className="ops-bar">
        <div>
          <h2 className="ops-h">Vận hành tương tác · {projectName}</h2>
          <div className="small muted">Bản ghi đã nộp; “Không hợp lệ” không tính KPI. Chờ duyệt / không xác minh được vẫn tính.</div>
        </div>
        <div className="row nowrap" style={{ gap: 8 }}>
          <div className="seg" role="tablist">
            {(['day', 'month'] as Scope[]).map((k) => <button key={k} className={scope === k ? 'active' : ''} onClick={() => setScope(k)}>{k === 'day' ? 'Ngày' : 'Tháng'}</button>)}
          </div>
          <input type="date" className="input sm" value={day} max={vnDay()} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <button className="btn sm icon" title="Tải lại" onClick={load}><RefreshCw size={13} /></button>
        </div>
      </div>
      {err && <div className="note" style={{ color: 'var(--danger)', marginBottom: 12 }}>{err}</div>}
      {items === null ? <div className="muted small" style={{ marginBottom: 16 }}>Đang tải số liệu…</div> : (<>

      {/* ------------------------------------------------------ chỉ số -- */}
      <div className="ops-tiles">
        <Tile k={`Đạt KPI ngày ${ddmm(day)}`} v={<>{metToday}<small>/{s.rows.length}</small></>} sub={s.rows.length ? `${pct(metToday / s.rows.length)} thành viên` : 'chưa có thành viên'} />
        <Tile k={`Lượt tương tác · ${scopeLabel}`} v={s.scopedCounted.length} sub={scope === 'day' ? `${s.all.filter((x) => statusOf(x) !== 'REJECTED').length} lượt cả tháng` : `TB ${(s.scopedCounted.length / Math.max(1, s.days.length)).toFixed(1)} lượt/ngày`} />
        <Tile k="Tỷ lệ đã xác minh" v={total ? pct(verified / total) : '—'} sub={`${verified}/${total} bản ghi · ${scopeLabel}`} />
        <Tile k="Đang chờ duyệt" v={pending} sub={<Link to="/app/broker">Mở màn hình duyệt →</Link>} />
      </div>

      <div className="ops-grid">
        {/* ----------------------------------------- 1. top đạt KPI -- */}
        <Card title={`Top thành viên đạt KPI · ${scopeLabel}`}>
          {top.length === 0 ? <Empty>Chưa có thành viên nào có lượt hợp lệ trong {scopeLabel}.</Empty> : (
            <div className="ops-rank">
              {top.map((r, i) => {
                const v = scope === 'day' ? r.dayPct : r.monthPct;
                const tip = scope === 'day' ? `${r.name}: ${r.today.done}/${r.today.need} lượt` : `${r.name}: đạt ${r.daysMet}/${s.days.length} ngày · ${pct(r.monthPct)} khối lượng`;
                return (
                  <div key={r.id} className="ops-rank-row" data-tip={tip}>
                    <span className={`ops-medal m${i}`}>{i + 1}</span>
                    <div className="ops-who"><b className="ellipsis">{r.name}</b><span>{r.code}</span></div>
                    <div className="ops-track"><span style={{ width: pct(Math.min(1, v)), background: v >= 1 ? '#0aac23' : '#257de0' }} /></div>
                    <span className="ops-val">{scope === 'day' ? pct(v) : <>{r.daysMet}<small>/{s.days.length} ngày</small></>}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* -------------------------------------------- 2. chưa đạt -- */}
        <Card title={`Chưa đạt KPI · ${scopeLabel} (${behind.length})`}>
          {s.rows.length === 0 ? <Empty>Dự án chưa có thành viên (vai trò Thành viên).</Empty> : behind.length === 0 ? <Empty>Tất cả thành viên đã đạt 🎉</Empty> : (
            <div className="ops-behind">
              {behind.slice(0, 10).map((r) => (
                <div key={r.id} className="ops-behind-row">
                  <div className="ops-who"><b className="ellipsis">{r.name}</b><span>{r.code}</span></div>
                  <div className="ops-miss">
                    {scope === 'day'
                      ? r.today.missing.map((m) => <span key={m.label} className="ops-chip">{m.label} <b>−{m.lack}</b></span>)
                      : <span className="small muted">Đạt {r.daysMet}/{s.days.length} ngày · khối lượng {pct(r.monthPct)}</span>}
                  </div>
                  <span className="ops-val">{scope === 'day' ? `${r.today.done}/${r.today.need}` : `${s.days.length - r.daysMet} ngày thiếu`}</span>
                </div>
              ))}
              {behind.length > 10 && <div className="small muted">+{behind.length - 10} thành viên khác</div>}
            </div>
          )}
        </Card>

        {/* ------------------------------------------ 3. theo kênh -- */}
        <Card title={`Lượt tương tác theo kênh · ${scopeLabel}`}>
          <KindLegend />
          <StackBars rows={s.byChannel.map((x) => ({ key: x.k, label: x.k, r: x.r, total: x.total }))} empty="Chưa có lượt tương tác." />
        </Card>

        {/* ------------------------------------------ 4. theo bài viết -- */}
        <Card title={`Lượt tương tác theo bài viết công ty · ${scopeLabel}`}>
          <KindLegend />
          <StackBars rows={s.byPostRaw.slice(0, 10).map((x) => { const l = postLabel(x.k); return { key: x.k, label: l.title, sub: l.sub, r: x.r, total: x.total }; })}
            empty="Chưa có lượt nào gắn mã bài công ty." />
          {s.noRef > 0 && <div className="small muted" style={{ marginTop: 8 }}>{s.noRef} lượt không gắn mã bài công ty (bài tự phát triển…) không hiển thị ở đây.</div>}
        </Card>
      </div>

      {/* -------------------------------------------- xu hướng tháng -- */}
      <div className="ops-grid">
        <Card title={`Lượt tương tác hợp lệ theo ngày · tháng ${month.slice(5)}`}>
          <Columns data={s.trend.map((t) => ({ key: t.d, label: t.d.slice(8), v: t.n, tip: `${ddmm(t.d)}: ${t.n} lượt`, hl: t.d === day }))} color="#257de0" />
        </Card>
        <Card title={`Số thành viên đạt KPI theo ngày · tháng ${month.slice(5)}`}>
          <Columns data={s.trend.map((t) => ({ key: t.d, label: t.d.slice(8), v: t.met, tip: `${ddmm(t.d)}: ${t.met}/${s.rows.length} thành viên đạt`, hl: t.d === day }))}
            color="#0aac23" max={Math.max(1, s.rows.length)} />
        </Card>
      </div>

      {/* ------------------------------------- bản đồ nhiệt KPI tháng -- */}
      <Card title={`Mức hoàn thành KPI từng ngày · tháng ${month.slice(5)}`}>
        {s.rows.length === 0 ? <Empty>Chưa có thành viên.</Empty> : (
          <div className="ops-heat-wrap">
            <table className="ops-heat">
              <thead><tr><th />{s.days.map((d) => <th key={d} className={d === day ? 'hl' : ''}>{d.slice(8)}</th>)}<th>Đạt</th></tr></thead>
              <tbody>{s.rows.map((r) => (
                <tr key={r.id}>
                  <th className="ellipsis" title={r.code}>{r.name}</th>
                  {r.perDay.map((x, i) => {
                    const p = x.need ? x.done / x.need : 0;
                    return <td key={i} data-tip={`${r.name} · ${ddmm(s.days[i])}: ${x.done}/${x.need} (${pct(p)})${x.missing.length ? ' — thiếu ' + x.missing.map((m) => `${m.label} ${m.lack}`).join(', ') : ''}`}>
                      <span style={{ background: pctColor(p), color: p >= 0.6 ? '#fff' : 'var(--text-strong)' }}>{x.met ? '✓' : ''}</span></td>;
                  })}
                  <td className="ops-heat-sum">{r.daysMet}/{s.days.length}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="ops-scale small muted">0% <span style={{ background: '#efefef' }} />{SEQ.map((c) => <span key={c} style={{ background: c }} />)} 100% · ✓ = đạt đủ mọi chỉ tiêu</div>
          </div>
        )}
      </Card>

      <div className="ops-grid">
        {/* -------------------------------------- trạng thái xác minh -- */}
        <Card title={`Trạng thái xác minh · ${scopeLabel}`}>
          {total === 0 ? <Empty>Chưa có bản ghi đã nộp.</Empty> : (<>
            <div className="ops-seg">{s.byStatus.filter((x) => x.n).map((x) => (
              <span key={x.st} style={{ flex: x.n, background: STATUS_COLOR[x.st] }} data-tip={`${STATUS_INFO[x.st].label}: ${x.n} (${pct(x.n / total)})`} />
            ))}</div>
            <div className="ops-legend col" style={{ gap: 6, marginTop: 10 }}>
              {s.byStatus.map((x) => (
                <div key={x.st} className="row nowrap" style={{ gap: 8 }}>
                  <i style={{ background: STATUS_COLOR[x.st] }} /><span style={{ flex: 1 }}>{STATUS_INFO[x.st].label}</span>
                  <b>{x.n}</b><span className="muted" style={{ width: 40, textAlign: 'right' }}>{pct(x.n / total)}</span>
                </div>
              ))}
            </div>
          </>)}
        </Card>

        {/* ------------------------------------------ theo khung giờ -- */}
        <Card title={`Lượt tương tác theo giờ · ${scopeLabel}`}>
          <Columns data={s.byHour.map((n, h) => ({ key: String(h), label: h % 3 === 0 ? String(h) : '', v: n, tip: `${h}:00–${h}:59 · ${n} lượt`, band: (h >= 8 && h < 10) || (h >= 19 && h < 21) }))} color="#257de0" />
          <div className="small muted" style={{ marginTop: 6 }}><span className="ops-band-key" /> Khung giờ đăng bài theo quy định (08–10h, 19–21h)</div>
        </Card>
      </div>
      </>)}
    </section>
  );
}

/* -------------------------------------------------------------- mảnh ghép -- */

function Tile({ k, v, sub }: { k: string; v: ReactNode; sub?: ReactNode }) {
  return <div className="card ops-tile"><div className="small muted">{k}</div><div className="ops-tile-v">{v}</div>{sub && <div className="small muted">{sub}</div>}</div>;
}

function KindLegend() {
  return <div className="ops-legend row" style={{ gap: 12, marginBottom: 10, flexWrap: 'wrap' }}>{KINDS.map((k) => <span key={k} className="row nowrap" style={{ gap: 5 }}><i style={{ background: KIND_COLOR[k] }} />{KIND_SHORT[k]}</span>)}</div>;
}

/** Thanh ngang xếp chồng theo loại tương tác; nhãn & tổng bằng chữ (không dựa vào màu). */
function StackBars({ rows, empty }: { rows: { key: string; label: string; sub?: string; r: Record<string, number>; total: number }[]; empty: string }) {
  if (!rows.length) return <div className="small muted">{empty}</div>;
  const max = Math.max(...rows.map((x) => x.total));
  return (
    <div className="ops-stack">
      {rows.map((x) => (
        <div key={x.key} className="ops-stack-row">
          <div className="ops-who"><b className="ellipsis">{x.label}</b>{x.sub && <span className="ellipsis">{x.sub}</span>}</div>
          <div className="ops-stack-track">
            <div className="ops-stack-bar" style={{ width: `${(x.total / max) * 100}%` }}>
              {KINDS.filter((k) => x.r[k]).map((k) => (
                <span key={k} style={{ flex: x.r[k], background: KIND_COLOR[k] }} data-tip={`${x.label} · ${KIND_LABEL[k] ?? k}: ${x.r[k]}`} />
              ))}
            </div>
          </div>
          <span className="ops-val">{x.total}</span>
        </div>
      ))}
    </div>
  );
}

/** Cột đứng một chuỗi, một trục; tooltip từng cột; nhãn giá trị cho cột đang chọn. */
function Columns({ data, color, max }: { data: { key: string; label: string; v: number; tip: string; hl?: boolean; band?: boolean }[]; color: string; max?: number }) {
  const top = Math.max(max ?? 0, ...data.map((d) => d.v), 1);
  return (
    <div className="ops-cols">
      <div className="ops-cols-plot">
        <span className="ops-cols-max small muted">{top}</span>
        {data.map((d) => (
          <div key={d.key} className={`ops-col ${d.band ? 'band' : ''}`} data-tip={d.tip}>
            {d.hl && d.v > 0 && <em>{d.v}</em>}
            <span style={{ height: `${(d.v / top) * 100}%`, background: color, opacity: d.hl === false ? 0.55 : 1 }} />
          </div>
        ))}
      </div>
      <div className="ops-cols-x">{data.map((d) => <span key={d.key} className={d.hl ? 'hl' : ''}>{d.label}</span>)}</div>
    </div>
  );
}
