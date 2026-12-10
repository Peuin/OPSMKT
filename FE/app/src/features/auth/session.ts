import { useEffect, useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { hasSupabase, supabase } from '../../services/supabase';
import { orgApi, type MeResponse } from '../../services/org';

// ---------- shared listener store ----------
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

// ---------- Supabase auth session ----------
let session: Session | null = null;
let sessionReady = !hasSupabase;

// ---------- Employee profile (role) of the signed-in user ----------
interface MeState { me: MeResponse | null; loading: boolean; error: string }
let meState: MeState = { me: null, loading: false, error: '' };
let meFor: string | null = null;
const setMe = (patch: Partial<MeState>) => { meState = { ...meState, ...patch }; emit(); };

if (supabase) {
  supabase.auth.getSession().then(({ data }) => { session = data.session; sessionReady = true; emit(); });
  supabase.auth.onAuthStateChange((_e, s) => {
    const prevUid = session?.user.id ?? null;
    const nextUid = s?.user.id ?? null;
    session = s; sessionReady = true;
    // Chỉ xóa profile khi đổi user — TOKEN_REFRESHED/SIGNED_IN lặp lại của
    // cùng một user không được làm mất role đang hiển thị.
    if (nextUid !== prevUid) {
      meState = { me: null, loading: false, error: '' }; meFor = null;
    }
    emit();
  });
}

export function useSession() {
  useSyncExternalStore(subscribe, () => `${sessionReady}|${session?.user.id ?? ''}`);
  return { ready: sessionReady, session, user: session?.user ?? null };
}

export function useOrgMe() {
  const snap = useSyncExternalStore(subscribe, () => meState);
  const { user } = useSession();
  const uid = user?.id ?? null;
  useEffect(() => {
    if (!hasSupabase || !uid) { if (meState.me || meState.loading) setMe({ me: null, loading: false, error: '' }); return; }
    if (meFor === uid) return;
    meFor = uid;
    setMe({ me: null, loading: true, error: '' });
    orgApi.me()
      .then((m) => setMe({ me: m, loading: false }))
      .catch((e: Error) => setMe({ loading: false, error: e.message }));
  }, [uid]);
  return snap;
}
