import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Khi hai biến env này được điền, app chạy chế độ cloud: bắt buộc đăng nhập
// Supabase Auth và các màn hình tổ chức đọc qua edge function org-api.
// Để trống → app chạy chế độ local như trước.
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? '';

export const hasSupabase = SUPABASE_URL.length > 0 && SUPABASE_KEY.length > 0;
export const supabase: SupabaseClient | null = hasSupabase ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
