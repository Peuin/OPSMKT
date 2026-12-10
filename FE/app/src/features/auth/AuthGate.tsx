import type { ReactNode } from 'react';
import { hasSupabase } from '../../services/supabase';
import { useSession } from './session';
import { LoginPage } from './LoginPage';

// Khi Supabase được cấu hình → bắt buộc đăng nhập trước khi vào app.
// Không cấu hình → chạy local như cũ.
export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, session } = useSession();
  if (!hasSupabase) return <>{children}</>;
  if (!ready) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)', color: 'var(--text-muted)' }}>Đang tải…</div>;
  if (!session) return <LoginPage />;
  return <>{children}</>;
}
