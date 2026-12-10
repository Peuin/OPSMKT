import { useEffect, useState, type ReactNode } from 'react';
import { Inbox, X } from 'lucide-react';
import { sparkPath } from '../lib/sim';

export function PageHeader({ title, sub, crumb, actions }: { title: string; sub?: ReactNode; crumb?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        {crumb && <div className="crumb">{crumb}</div>}
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = '', flat }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flat?: boolean }) {
  return (
    <div className={`card ${flat ? 'flat' : ''} ${className}`}>
      {(title || actions) && <div className="card-title"><h3>{title}</h3>{actions && <div className="row">{actions}</div>}</div>}
      {children}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: (T | { id: T; label: ReactNode; disabled?: boolean })[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => {
        const o = typeof t === 'string' ? { id: t, label: t, disabled: false } : t;
        return <button key={o.id} className={`tab ${value === o.id ? 'active' : ''}`} disabled={o.disabled} onClick={() => onChange(o.id)}>{o.label}</button>;
      })}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: (T | { id: T; label: ReactNode })[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((t) => {
        const o = typeof t === 'string' ? { id: t, label: t } : t;
        return <button key={o.id} className={value === o.id ? 'active' : ''} onClick={() => onChange(o.id)}>{o.label}</button>;
      })}
    </div>
  );
}

export const Badge = ({ tone = '', children }: { tone?: string; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>;

const STATUS_TONE: Record<string, string> = { draft: '', approved: 'success', scheduled: 'info', published: 'dark', failed: 'danger', publishing: 'warning', connected: 'success', saved: 'warning', 'not-connected': '', error: 'danger', Listed: 'success', Rejected: 'danger', Pending: 'warning', Submitted: 'info', 'Not submitted': '', OK: 'success', Failed: 'danger', Blocked: 'warning', waiting: 'info', posted: 'success', 'needs-attention': 'danger', open: 'info', replied: 'success', dismissed: '', shortlisted: 'warning', contacted: 'success', new: 'info' };
const STATUS_LABEL: Record<string, string> = { draft: 'Nháp', approved: 'Đã duyệt', scheduled: 'Đã lên lịch', published: 'Đã đăng', failed: 'Lỗi', publishing: 'Đang đăng', connected: 'Đã kết nối', saved: 'Đã lưu, cần kiểm tra', 'not-connected': 'Chưa kết nối', error: 'Lỗi', waiting: 'Đang chờ', posted: 'Đã đăng', 'needs-attention': 'Cần chú ý', mixed: 'Hỗn hợp' };
export const StatusBadge = ({ s }: { s: string }) => <Badge tone={STATUS_TONE[s] ?? ''}>{STATUS_LABEL[s] ?? s}</Badge>;

export function Switch({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}
export function SwitchRow({ label, hint, on, onChange, disabled }: { label: ReactNode; hint?: ReactNode; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="switch-row">
      <div><div className="strong" style={{ fontWeight: 500 }}>{label}</div>{hint && <div className="small muted">{hint}</div>}</div>
      <Switch on={on} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <div className="field"><label>{label}</label>{children}{hint && <div className="hint">{hint}</div>}</div>;
}
export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) { return <input className="input" {...p} />; }
export function TextArea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea className="textarea" {...p} />; }
export function Select({ options, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[] }) {
  return <select className="select" {...p}>{options.map((o) => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

export function Modal({ title, onClose, children, footer, lg }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; lg?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${lg ? 'lg' : ''}`}>
        <div className="row between nowrap"><h2>{title}</h2><button className="btn ghost icon" onClick={onClose}><X /></button></div>
        {children}
        {footer && <div className="row" style={{ justifyContent: 'flex-end' }}>{footer}</div>}
      </div>
    </div>
  );
}
export function Drawer({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="modal-back" style={{ background: '#0003' }} onClick={onClose} />
      <aside className="drawer" style={{ zIndex: 55 }}>
        <div className="row between nowrap"><h2 className="grow">{title}</h2><button className="btn ghost icon" onClick={onClose}><X /></button></div>
        {children}
      </aside>
    </>
  );
}

export const Empty = ({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) => <div className="empty">{icon ?? <Inbox />}<div>{children}</div>{action}</div>;

export function Stat({ k, v, delta, invert, spark }: { k: string; v: ReactNode; delta?: number; invert?: boolean; spark?: number[] }) {
  const good = delta === undefined ? undefined : invert ? delta < 0 : delta > 0;
  return (
    <div className="stat">
      <span className="k">{k}</span>
      <span className="v">{v}</span>
      <div className="row between nowrap">
        {delta !== undefined && <span className={`delta ${good ? 'up' : delta === 0 ? '' : 'down'}`}>{delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} {Math.abs(delta).toFixed(1)}%</span>}
        {spark && <Sparkline values={spark} />}
      </div>
    </div>
  );
}
export function Sparkline({ values, w = 90, h = 26, color = 'var(--text-strong)' }: { values: number[]; w?: number; h?: number; color?: string }) {
  return <svg width={w} height={h}><path d={sparkPath(values, w, h)} fill="none" stroke={color} strokeWidth={1.6} /></svg>;
}

export function LineChart({ series, labels, h = 200, colors = ['var(--text-strong)', 'var(--brand)', 'var(--info)', 'var(--success)', 'var(--ai)', 'var(--warning)', '#888'], dashedIdx = [] as number[], names }: { series: number[][]; labels?: string[]; h?: number; colors?: string[]; dashedIdx?: number[]; names?: string[] }) {
  const w = 800;
  const all = series.flat();
  const max = Math.max(...all, 1);
  const n = Math.max(...series.map((s) => s.length), 2);
  const x = (i: number) => (i / (n - 1)) * (w - 40) + 30;
  const y = (v: number) => h - 22 - (v / max) * (h - 34);
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={30} x2={w - 10} y1={y(max * f)} y2={y(max * f)} stroke="var(--border)" /><text x={0} y={y(max * f) + 4} fontSize={10} fill="var(--text-muted)">{fmtNum(max * f)}</text></g>)}
        {series.map((s, si) => <path key={si} d={s.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')} fill="none" stroke={colors[si % colors.length]} strokeWidth={2} strokeDasharray={dashedIdx.includes(si) ? '5 4' : undefined} opacity={dashedIdx.includes(si) ? 0.5 : 1} />)}
        {labels && labels.map((l, i) => (i % Math.ceil(labels.length / 8) === 0 ? <text key={i} x={x(i)} y={h - 4} fontSize={10} fill="var(--text-muted)" textAnchor="middle">{l}</text> : null))}
      </svg>
      {names && <div className="row small" style={{ gap: 14 }}>{names.map((nm, i) => <span key={nm} className="row" style={{ gap: 5 }}><span className="dot" style={{ background: colors[i % colors.length] }} />{nm}</span>)}</div>}
    </div>
  );
}
export function BarList({ items, max }: { items: { label: ReactNode; value: number; suffix?: string }[]; max?: number }) {
  const m = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="col" style={{ gap: 8 }}>
      {items.map((it, i) => (
        <div key={i}>
          <div className="row between small"><span>{it.label}</span><span className="strong">{fmtNum(it.value)}{it.suffix}</span></div>
          <div className="progress"><span style={{ width: `${(it.value / m) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

// ---------- Toast ----------
type T = { id: number; msg: string; error?: boolean };
let pushT: ((t: T) => void) | null = null;
export const toast = (msg: string, error = false) => pushT?.({ id: Date.now() + Math.random(), msg, error });
export function Toaster() {
  const [list, setList] = useState<T[]>([]);
  useEffect(() => { pushT = (t) => { setList((l) => [...l, t]); setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 3200); }; return () => { pushT = null; }; }, []);
  return <div className="toast-stack">{list.map((t) => <div key={t.id} className={`toast ${t.error ? 'error' : ''}`}>{t.msg}</div>)}</div>;
}

// ---------- helpers ----------
export const fmtNum = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${Math.round(n * 10) / 10}`);
export const fmtDate = (s: string) => new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const fmtDT = (s: string) => new Date(s).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const ago = (s: string) => {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; const h = Math.round(m / 60); if (h < 24) return `${h} giờ trước`; return `${Math.round(h / 24)} ngày trước`;
};
export function downloadFile(name: string, content: string, type = 'text/plain') {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
export function toCSV(rows: (string | number)[][]) {
  return '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
}
export async function copy(text: string, msg = 'Đã copy') { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Không copy được', true); } }
