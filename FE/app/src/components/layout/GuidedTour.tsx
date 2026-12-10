import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Modal } from '../ui';
import { mutate, useDB } from '../../lib/store';

const CHAPTERS = [
  { title: 'Dữ liệu nằm ở đâu', to: '/app', body: 'Project, nội dung, asset và log nằm trong database cục bộ. API key và token kênh nằm trong keychain của hệ điều hành. Không có tài khoản, không có server trung gian.' },
  { title: 'Project giới hạn phạm vi mọi màn hình', to: '/app/projects', body: 'Mỗi project có hồ sơ sản phẩm, brand voice, kênh, dữ liệu SEO và tracker riêng. Đổi project ở góc trên trái — mọi trang đổi theo.' },
  { title: 'Tạo nội dung', to: '/app/content/new', body: 'Một brief → bài cho từng kênh (LinkedIn, X thread, Reddit, blog, Instagram, Facebook, Bluesky, YouTube Short). Duyệt trong Content Library trước khi đăng.' },
  { title: 'Phân phối', to: '/app/distribution/calendar', body: 'Content Calendar lên lịch và tự đăng lên 17 mạng + Custom API, kèm follow-up comment. Kết quả quay về Distribution Performance.' },
  { title: 'Học từ những gì đã đăng', to: '/app/seo/performance', body: 'Search Console, GA4, Site Audit và Signalify cho bạn biết điều gì hiệu quả và ai đang tìm sản phẩm của bạn.' },
  { title: 'Chọn model', to: '/app', body: 'Ba lối: API key của bạn, AI CLI có sẵn (Claude Code, Codex, Gemini…), hoặc model local (LM Studio, Ollama). Chọn ở AI picker trên thanh trên cùng.' },
];

export function GuidedTour({ onClose }: { onClose: () => void }) {
  const done = useDB((d) => d.settings.tourDone);
  const [i, setI] = useState(() => Math.min(done.length, CHAPTERS.length - 1));
  const nav = useNavigate();
  const c = CHAPTERS[i];
  const mark = (k: number) => mutate((d) => { if (!d.settings.tourDone.includes(k)) d.settings.tourDone.push(k); });
  return (
    <Modal title="Hướng dẫn" onClose={onClose} lg footer={<>
      <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>Trước</button>
      <button className="btn" onClick={() => { mark(i); nav(c.to); onClose(); }}>Mở màn hình này</button>
      {i < CHAPTERS.length - 1 ? <button className="btn primary" onClick={() => { mark(i); setI(i + 1); }}>Tiếp</button> : <button className="btn primary" onClick={() => { mark(i); onClose(); }}>Hoàn tất</button>}
    </>}>
      <div className="split" style={{ gridTemplateColumns: '220px 1fr' }}>
        <div className="col" style={{ gap: 2 }}>
          {CHAPTERS.map((ch, k) => (
            <button key={k} className={`menu-item ${k === i ? 'active' : ''}`} onClick={() => setI(k)}>
              <span className="logo-dot" style={{ width: 20, height: 20, fontSize: 10, background: done.includes(k) ? 'var(--success)' : k === i ? 'var(--action)' : 'var(--text-subtle)' }}>{done.includes(k) ? <Check size={12} /> : k + 1}</span>
              <span className="small">{ch.title}</span>
            </button>
          ))}
        </div>
        <div className="card flat" style={{ minHeight: 220, display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center' }}>
          <div className="small muted">Chương {i + 1}/{CHAPTERS.length}</div>
          <h2>{c.title}</h2>
          <p className="secondary" style={{ fontSize: 15 }}>{c.body}</p>
          <div className="progress"><span style={{ width: `${((i + 1) / CHAPTERS.length) * 100}%` }} /></div>
        </div>
      </div>
    </Modal>
  );
}
