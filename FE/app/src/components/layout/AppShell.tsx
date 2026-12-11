import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Briefcase, Building2, Check, ChevronDown, LogOut, Plus, Minus, Search, UserRound } from 'lucide-react';
import { BROKER_NAV, NAV } from './nav';
import { mutate, useDB, useProject, visibleProjects } from '../../lib/store';
import { selectProject, syncDbProjects } from '../../lib/projectSync';
import { Badge, Card, PageHeader, Seg, Toaster, ago } from '../ui';
import { NewProjectModal } from '../../features/projects/NewProjectModal';
import { NewProjectDbModal } from '../../features/projects/ProjectsPage';
import { hasSupabase, supabase } from '../../services/supabase';
import { useOrgMe, useSession } from '../../features/auth/session';
import { useViewMode } from '../../features/auth/view';
import { ROLE_LABEL } from '../../services/org';

function useOutside(ref: React.RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [ref, close]);
}

function ProjectSwitcher() {
  const [open, setOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  const project = useProject();
  const projects = useDB(visibleProjects);
  const { me } = useOrgMe();
  const canCreate = !hasSupabase || me?.role === 'admin';
  const nav = useNavigate();
  return (
    <div className="rel" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)}><span className="logo-dot" style={{ width: 18, height: 18, fontSize: 10 }}>{project?.name[0]}</span><span className="tb-project">{project?.name ?? 'Chọn dự án'}</span><ChevronDown /></button>
      {open && (
        <div className="popover" style={{ left: 0, right: 'auto', minWidth: 300 }}>
          <div className="nav-group-title">Dự án{hasSupabase ? ' (Supabase)' : ''}</div>
          {projects.length === 0 && <div className="menu-item small muted" style={{ cursor: 'default' }}>Bạn chưa tham gia dự án nào.</div>}
          {projects.map((p) => (
            <button key={p.id} className={`menu-item ${p.id === project?.id ? 'active' : ''}`} onClick={() => { selectProject(p.id); setOpen(false); }}>
              <span className="logo-dot" style={{ width: 18, height: 18, fontSize: 10 }}>{p.name[0]}</span><span className="grow">{p.name}{p.url && <div className="small muted">{p.url}</div>}</span>{p.id === project?.id && <Check size={15} />}
            </button>
          ))}
          {canCreate && <><hr style={{ margin: '6px 0' }} />
          <button className="menu-item" onClick={() => { setNewOpen(true); setOpen(false); }}><Plus size={15} />Thêm dự án</button></>}
        </div>
      )}
      {newOpen && (hasSupabase
        ? <NewProjectDbModal onClose={() => setNewOpen(false)} onCreated={(id) => { setNewOpen(false); syncDbProjects().then(() => { selectProject(id); nav(`/app/projects/${id}`); }); }} />
        : <NewProjectModal onClose={() => setNewOpen(false)} />)}
    </div>
  );
}

function ActivityBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  const alerts = useDB((d) => d.alerts.filter((alert) =>
    !['/app/ai-search', '/app/utilities'].some((path) => alert.link === path || alert.link.startsWith(path + '/'))
  ));
  const nav = useNavigate();
  const unread = alerts.filter((a) => !a.read).length;
  return (
    <div className="rel" ref={ref}>
      <button className="btn icon" onClick={() => setOpen(!open)} title="Trung tâm hoạt động" style={{ position: 'relative' }}>
        <Bell />{unread > 0 && <span style={{ position: 'absolute', top: -4, right: -4, background: 'var(--brand)', color: '#fff', borderRadius: 10, fontSize: 10, padding: '1px 5px', fontWeight: 700 }}>{unread}</span>}
      </button>
      {open && (
        <div className="popover" style={{ width: 380 }}>
          <div className="row between" style={{ padding: '4px 8px' }}><h3>Trung tâm hoạt động</h3><button className="btn sm ghost" onClick={() => mutate((d) => { d.alerts.forEach((a) => { a.read = true; }); })}>Đánh dấu đã đọc</button></div>
          {alerts.length === 0 && <div className="empty small">Không có thông báo</div>}
          <div style={{ maxHeight: 380, overflow: 'auto' }}>
            {alerts.slice(0, 30).map((a) => (
              <button key={a.id} className="menu-item" style={{ alignItems: 'flex-start' }} onClick={() => { mutate((d) => { const x = d.alerts.find((y) => y.id === a.id); if (x) x.read = true; }); setOpen(false); nav(a.link); }}>
                <span className={`dot ${a.severity === 'critical' ? 'danger' : a.severity === 'warning' ? 'warning' : 'success'}`} style={{ marginTop: 6, opacity: a.read ? 0.3 : 1 }} />
                <span className="grow"><div style={{ fontWeight: a.read ? 400 : 600 }}>{a.title}</div><div className="small muted">{ago(a.at)}</div></span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false));
  const { user } = useSession();
  const { me } = useOrgMe();
  if (!hasSupabase || !user) return null;
  const emp = me?.employee;
  return (
    <div className="rel" ref={ref}>
      <button className="btn" onClick={() => setOpen(!open)} title={user.email}>
        <UserRound size={15} /><span className="tb-label tb-name">{emp?.display_name ?? user.email}</span>
        {me?.role && <span className="tb-role"><Badge tone={me.role === 'admin' ? 'dark' : me.role === 'head_of_department' ? 'info' : ''}>{ROLE_LABEL[me.role]}</Badge></span>}
      </button>
      {open && (
        <div className="popover" style={{ minWidth: 240 }}>
          <div className="nav-group-title">{user.email}</div>
          {emp && <div className="menu-item" style={{ cursor: 'default' }}><span className="grow small">{emp.employee_code} · {emp.title || ROLE_LABEL[emp.role]}</span></div>}
          <hr style={{ margin: '6px 0' }} />
          <div style={{ padding: 8 }}><ViewSwitcher /></div>
          <button className="menu-item" onClick={() => { setOpen(false); supabase?.auth.signOut(); }}><LogOut size={15} />Đăng xuất</button>
        </div>
      )}
    </div>
  );
}

// Chuyển đổi giao diện trong menu tài khoản. Môi giới (employee) bị khoá view — không hiện switcher.
function ViewSwitcher() {
  const { me } = useOrgMe();
  const [view, setView] = useViewMode();
  if (me?.role === 'employee') return <div className="small muted" style={{ padding: '4px 6px' }}>Chế độ Môi giới</div>;
  return (
    <Seg value={view} onChange={setView} options={[
      { id: 'admin', label: <span className="row nowrap" style={{ gap: 4 }}><Building2 size={13} />Quản trị</span> },
      { id: 'broker', label: <span className="row nowrap" style={{ gap: 4 }}><Briefcase size={13} />Môi giới</span> },
    ]} />
  );
}

// Routes không cần project đang chọn (org chart là cấp công ty, broker theo membership).
const FREE_ROUTES = ['/app/org', '/app/org/rules', '/app/broker'];

export function AppShell() {
  const [newProject, setNewProject] = useState(false);
  const project = useProject();
  const [zoom, setZoom] = useState(() => Number(localStorage.getItem('opsmkt.zoom') ?? 100));
  const loc = useLocation();
  const plan = useDB((d) => d.settings.license.plan);
  useEffect(() => { localStorage.setItem('opsmkt.zoom', String(zoom)); }, [zoom]);
  const isHome = loc.pathname === '/app';
  const { me } = useOrgMe();
  const nav = useNavigate();
  const [view] = useViewMode();
  const brokerMode = hasSupabase && (me?.role === 'employee' ? true : view === 'broker'); // employee: luôn chế độ môi giới
  const navGroups = brokerMode ? BROKER_NAV : NAV;
  useEffect(() => { void syncDbProjects(); }, []);
  useEffect(() => { if (brokerMode) nav('/app/broker'); }, [brokerMode]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="shell" style={{ zoom: zoom / 100 }}>
      <aside className="sidebar">
        <NavLink to="/app" end className="brand" style={{ textDecoration: 'none' }}><span className="brand-logo" role="img" aria-label="Kansas Capital" /><Badge tone={plan === 'pro' ? 'dark' : ''}>{plan === 'pro' ? 'Pro' : 'Free'}</Badge></NavLink>
        {navGroups.map((g) => (
          <div className="nav-group" key={g.title || 'root'}>
            {g.title && <div className="nav-group-title">{g.title}</div>}
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><it.icon />{it.label}</NavLink>
            ))}
          </div>
        ))}
      </aside>
      <div className="main-col">
        <header className="topbar">
          {!brokerMode && <ProjectSwitcher />}
          {!brokerMode && <div className="rel tb-search">
            <Search size={15} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-subtle)' }} />
            <input className="input" placeholder="Tìm nhanh trang…" style={{ paddingLeft: 32, height: 34 }} list="nav-search" onChange={(e) => {
              const hit = navGroups.flatMap((g) => g.items).find((i) => i.label.toLowerCase() === e.target.value.toLowerCase());
              if (hit) { window.history.pushState({}, '', hit.to); window.dispatchEvent(new PopStateEvent('popstate')); e.target.value = ''; }
            }} />
            <datalist id="nav-search">{navGroups.flatMap((g) => g.items).map((i) => <option key={i.to} value={i.label} />)}</datalist>
          </div>}
          <div className="spacer" />
          <ActivityBell />
          <UserMenu />
          <div className="row nowrap small muted tb-zoom" title="Thu phóng">
            <button className="btn sm icon ghost" onClick={() => setZoom((z) => Math.max(70, z - 10))}><Minus /></button>{zoom}%<button className="btn sm icon ghost" onClick={() => setZoom((z) => Math.min(150, z + 10))}><Plus /></button>
          </div>
        </header>
        <main className={`content ${isHome ? '' : 'is-mono'}`}>
          {project || FREE_ROUTES.includes(loc.pathname) || loc.pathname.startsWith('/app/projects') ? <Outlet /> : (
            <div className="page">
              <PageHeader title="Chưa có dự án" sub={hasSupabase && me?.role !== 'admin' ? 'Bạn chưa được thêm vào dự án nào. Nhờ admin hoặc trưởng dự án thêm bạn.' : undefined} />
              {(!hasSupabase || me?.role === 'admin') && <Card>
                <button className="btn primary" onClick={() => setNewProject(true)}><Plus />Tạo dự án</button>
              </Card>}
            </div>
          )}
          {newProject && (hasSupabase
            ? <NewProjectDbModal onClose={() => setNewProject(false)} onCreated={(id) => { setNewProject(false); syncDbProjects().then(() => { selectProject(id); nav(`/app/projects/${id}`); }); }} />
            : <NewProjectModal onClose={() => setNewProject(false)} />)}
        </main>
      </div>
      <Toaster />
    </div>
  );
}
