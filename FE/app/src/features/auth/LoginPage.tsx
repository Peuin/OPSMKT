import { useState, type FormEvent } from 'react';
import { supabase } from '../../services/supabase';
import { Card, Field, Input } from '../../components/ui';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) setError(err.message === 'Invalid login credentials' ? 'Sai email hoặc mật khẩu' : err.message);
    setBusy(false);
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
      <div style={{ width: 380 }}>
        <div className="row" style={{ justifyContent: 'center', gap: 10, marginBottom: 22 }}>
          <span className="brand-logo" role="img" aria-label="Kansas Capital" style={{ height: 44 }} />
        </div>
        <Card title="Đăng nhập">
          <form onSubmit={submit} className="col" style={{ gap: 12 }}>
            <Field label="Email"><Input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@kansascapital…" /></Field>
            <Field label="Mật khẩu"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            {error && <div className="small" style={{ color: 'var(--danger)' }}>{error}</div>}
            <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
          </form>
        </Card>
      </div>
    </div>
  );
}
