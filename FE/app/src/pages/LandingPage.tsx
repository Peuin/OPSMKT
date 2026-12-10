import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Lock, PenSquare, Radar, ScanSearch, Sparkles } from 'lucide-react';
import { CHANNELS } from '../data/catalog';

const STAGES = [
  { id: 'write', n: 1, label: 'Viết', icon: PenSquare, title: 'Một brief vào. Tám bài đúng khuôn kênh ra.', points: ['Bắt đầu từ thứ bạn đã có: brief, URL, thông tin sản phẩm, brand voice', 'LinkedIn, X thread, Reddit, blog, Instagram, Facebook, Bluesky, YouTube Short', 'Repurpose và Pipelines tự chuyển thể bài mới', 'Duyệt trong Library — không gì được đăng trước khi duyệt'], to: '/app/content/new' },
  { id: 'publish', n: 2, label: 'Đăng', icon: CalendarDays, title: 'Calendar lên lịch, đăng và kéo kết quả về.', points: ['Lên lịch một lần, đăng trên mọi kênh vào đúng giờ', 'Kết quả quay về Distribution Performance và comment queue', 'Mọi bài đều có bản ghi trong History', 'Token nằm trong keychain hệ điều hành'], to: '/app/distribution/calendar' },
  { id: 'buyers', n: 3, label: 'Tìm khách', icon: Radar, title: 'Signalify tìm người đang hỏi đúng thứ bạn bán.', points: ['Nghe Reddit, X, LinkedIn, Hacker News, Stack Overflow, Quora, forum', 'Điểm ý định 0–100 kèm lý do, tab People', 'Extension quét khi bạn đã đăng nhập', 'Chỉ soạn nháp — không bao giờ tự đăng'], to: '/app/community/signalify' },
  { id: 'seo', n: 4, label: 'SEO', icon: ScanSearch, title: 'Những màn SEO bạn thật sự mở — không cần cả bộ suite.', points: ['Site Audit: 10,000 trang, 156 check, so sánh với lần crawl trước', 'Performance: Search Console + GA4 với sparkline và delta', 'Keyword Explorer, SERP, Content Brief'], to: '/app/seo/audit' },
];
const FAQ = [
  ['BYOK nghĩa là gì?', 'Bạn dùng API key của chính mình (lưu trong keychain), trả thẳng cho provider, không markup. Hoặc dùng AI CLI có sẵn, hoặc model local.'],
  ['Dữ liệu có thật sự ở trên máy tôi?', 'Có. Không tài khoản, không cloud trung gian. Request ra ngoài chỉ tới API bạn cấu hình, kích hoạt license và kiểm tra cập nhật.'],
  ['Có thiết kế ảnh và lên lịch social được không?', 'Design Studio tạo feature image, banner, OG card render cục bộ; Content Calendar đăng ra nhiều kênh với override theo kênh.'],
  ['Quản lý nhiều sản phẩm được không?', 'Mỗi project có hồ sơ sản phẩm, brand voice, nội dung, dữ liệu hiệu quả riêng, gom theo workspace.'],
  ['Có cần kết nối GitHub không?', 'Không. Có thể trỏ tới đường dẫn repo cục bộ làm ngữ cảnh nếu muốn.'],
  ['Free và Pro khác gì?', 'Free: 1 workspace, 2 project, đủ mọi tính năng trong giới hạn đó. Pro: không giới hạn, import/backup.'],
];

export function LandingPage() {
  const [stage, setStage] = useState('write');
  const st = STAGES.find((s) => s.id === stage)!;
  return (
    <div className="landing">
      <div className="wrap">
        <nav className="top">
          <Link to="/" className="row strong" style={{ fontSize: 18, color: 'var(--text-strong)', textDecoration: 'none' }}><span className="brand-logo" role="img" aria-label="Kansas Capital" style={{ height: 30 }} /></Link>
          <span className="grow" />
          <a href="#features">Tính năng</a><a href="#pricing">Giá</a><a href="#faq">FAQ</a>
          <Link to="/app" className="btn primary">Mở ứng dụng</Link>
        </nav>
      </div>
      <div className="wrap hero">
        <span className="pill"><span className="dot success" />Local-first · BYOK · không tài khoản</span>
        <h1>Một ứng dụng cho trọn <span className="accent">vòng marketing</span></h1>
        <p>Nghiên cứu, viết, đăng, tìm khách và đo lường — trên máy của bạn, với AI của bạn. Không phải năm gói thuê bao và bốn mươi tab.</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 28 }}>
          <Link className="btn brand" to="/app">Bắt đầu miễn phí <ArrowRight /></Link>
          <a className="btn" href="#pricing">Xem giá</a>
        </div>
      </div>
      <section id="features" className="alt">
        <div className="wrap">
          <h2 className="sec-title">Mọi giai đoạn của vòng lặp chạy trong cùng một cửa sổ.</h2>
          <div className="row" style={{ marginTop: 24 }}>{STAGES.map((s) => <button key={s.id} className={`chip ${stage === s.id ? 'on' : ''}`} onClick={() => setStage(s.id)}><s.icon />{s.n} {s.label}</button>)}</div>
          <div className="grid g2" style={{ marginTop: 20, alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: 28, lineHeight: 1.15 }}>{st.title}</h3>
              <ul className="ticks">{st.points.map((p) => <li key={p}>{p}</li>)}</ul>
              <Link className="btn primary" to={st.to}>Thử ngay <ArrowRight /></Link>
            </div>
            <div className="stage-shot"><StageMock id={st.id} /></div>
          </div>
        </div>
      </section>
      <section>
        <div className="wrap">
          <h2 className="sec-title">Đăng trực tiếp lên {CHANNELS.filter((c) => c.auth !== 'manual' && c.id !== 'custom').length} mạng, cộng Custom API.</h2>
          <p className="sec-sub">Reddit được viết sẵn để bạn tự đăng.</p>
          <div className="logo-grid" style={{ marginTop: 24 }}>{CHANNELS.filter((c) => c.auth !== 'manual').map((c) => <div key={c.id}><span className="dot" style={{ background: c.color, marginRight: 6 }} />{c.name}</div>)}</div>
        </div>
      </section>
      <section className="alt">
        <div className="wrap grid g3">
          <div className="feature"><Lock /><h3>Dữ liệu ở trên ổ đĩa của bạn</h3><p className="secondary">Project, nội dung, asset, log trong database cục bộ. Không tài khoản, không server ở giữa.</p></div>
          <div className="feature"><Lock /><h3>Key trong keychain</h3><p className="secondary">API key và token kênh trong macOS Keychain, Windows Credential Manager, Linux secret service.</p></div>
          <div className="feature"><Sparkles /><h3>AI: ba lối, không markup</h3><p className="secondary">Key của bạn; AI CLI có sẵn (Claude Code, Codex, Gemini…); hoặc model local (LM Studio, Ollama).</p></div>
        </div>
      </section>
      <section id="pricing">
        <div className="wrap">
          <h2 className="sec-title">Miễn phí để bắt đầu. Pro là license một lần.</h2>
          <div className="grid g2" style={{ marginTop: 28 }}>
            <div className="price"><h3>Free</h3><div className="amt">$0</div><ul className="ticks"><li>1 workspace, 2 project</li><li>Mọi tính năng content, SEO, kênh, AI trong giới hạn</li><li>Key, CLI hoặc model local của bạn</li></ul><Link className="btn" to="/app">Bắt đầu miễn phí</Link></div>
            <div className="price" style={{ borderColor: 'var(--text-strong)' }}><h3>Pro</h3><div className="amt">từ $29</div><p className="secondary">Một lần, theo thiết bị — $29 / 1 máy · $59 / 3 máy · $89 / 5 máy</p><ul className="ticks"><li>Workspace & project không giới hạn</li><li>Import dữ liệu, backup & restore</li><li>Mọi thứ trong Free</li></ul><Link className="btn brand" to="/app">Bắt đầu</Link></div>
          </div>
        </div>
      </section>
      <section id="faq" className="alt">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <h2 className="sec-title">Câu hỏi thường gặp</h2>
          <div style={{ marginTop: 20 }}>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p className="secondary" style={{ marginTop: 10 }}>{a}</p></details>)}</div>
        </div>
      </section>
      <section>
        <div className="wrap" style={{ textAlign: 'center' }}>
          <h2 className="sec-title" style={{ margin: '0 auto' }}>Chạy marketing từ chính máy của bạn.</h2>
          <div className="row" style={{ justifyContent: 'center', marginTop: 24 }}><Link className="btn brand" to="/app">Mở ứng dụng <ArrowRight /></Link></div>
          <p className="small muted" style={{ marginTop: 40 }}>© {new Date().getFullYear()} Kansas Capital</p>
        </div>
      </section>
    </div>
  );
}

function StageMock({ id }: { id: string }) {
  if (id === 'buyers') return (
    <div className="card col"><div className="row between"><span className="small muted">Reddit · r/SaaS · 2 giờ trước</span><span className="score hot">86</span></div><div className="strong">Any recommendations for a tool that does content + scheduling + SEO?</div><div className="row"><span className="badge">Hỏi gợi ý</span><span className="badge">Nhắc 2 kênh bạn đăng</span><span className="badge">Chưa ai trả lời</span></div></div>
  );
  const rows = id === 'write' ? [['LinkedIn post', 'Approved'], ['X thread', 'Approved'], ['Reddit post', 'Draft'], ['Blog article', 'Scheduled'], ['Instagram caption', 'Draft'], ['Bluesky post', 'Scheduled']]
    : id === 'publish' ? [['T2 09:00 · LinkedIn', 'Scheduled'], ['T2 09:15 · X', 'Scheduled'], ['T3 12:00 · Bluesky', 'Published'], ['T4 18:00 · Instagram', 'Scheduled']]
    : id === 'seo' ? [['Clicks', '+12.4%'], ['Impressions', '+8.1%'], ['Avg CTR', '3.2%'], ['Avg position', '14.2 ▼']]
    : [['Google AI Overview', '42%'], ['ChatGPT', '38%'], ['Perplexity', '21%'], ['Claude', '33%']];
  return <div className="card">{rows.map(([a, b]) => <div key={a} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}><span>{a}</span><span className="badge">{b}</span></div>)}</div>;
}
