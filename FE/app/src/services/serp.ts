import { supabase } from './supabase';

export interface CompetitorReport {
  summary: string;
  companies: { name: string; service: string; match: string; sourceUrl: string; imageUrl: string | null }[];
}

export async function searchCompetitors(keyword: string, market: string) {
  if (!supabase) throw new Error('Cần cấu hình Supabase để tìm đối thủ bằng AI.');
  const { data, error } = await supabase.functions.invoke<CompetitorReport>('org-serp', { body: { keyword, market } });
  if (error) {
    if (error.context instanceof Response) {
      const response = error.context;
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử tìm kiếm.');
      const details = await response.json().catch(() => null);
      throw new Error(details?.error || details?.message || `Dịch vụ tìm kiếm trả lỗi HTTP ${response.status}.`);
    }
    throw new Error('Không kết nối được dịch vụ tìm kiếm AI. Hãy thử lại.');
  }
  if (!data) throw new Error('Dịch vụ AI chưa trả về dữ liệu.');
  return data;
}

/** AI viết content brief markdown cho keyword; có thể nạp skill công ty theo project. */
export async function genContentBrief(input: { keyword: string; market?: string; project_id?: string; competitors?: CompetitorReport['companies'] }) {
  if (!supabase) throw new Error('Cần cấu hình Supabase để tạo nội dung bằng AI.');
  const { data, error } = await supabase.functions.invoke<{ text: string }>('org-gen', {
    body: { kind: 'content_brief', ...input },
  });
  if (error) {
    if (error.context instanceof Response) {
      const response = error.context;
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử lại.');
      const details = await response.json().catch(() => null);
      throw new Error(details?.error || details?.message || `Dịch vụ AI trả lỗi HTTP ${response.status}.`);
    }
    throw new Error('Không kết nối được dịch vụ AI. Hãy thử lại.');
  }
  if (!data?.text) throw new Error('AI chưa trả về nội dung.');
  return data.text;
}

async function gen<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Cần cấu hình Supabase để tạo nội dung bằng AI.');
  const { data, error } = await supabase.functions.invoke<T>('org-gen', { body });
  if (error) {
    if (error.context instanceof Response) {
      const response = error.context;
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại rồi thử lại.');
      const details = await response.json().catch(() => null);
      throw new Error(details?.error || details?.message || `Dịch vụ AI trả lỗi HTTP ${response.status}.`);
    }
    throw new Error('Không kết nối được dịch vụ AI. Hãy thử lại.');
  }
  return data as T;
}

/** AI trích trường brief có cấu trúc từ văn bản tự do → dùng tạo version cho Studio. */
export function genBriefFields(text: string) {
  return gen<{ fields: { message: string; schedule: string; location: string; cta: string; headline?: string; hashtags?: string[] } }>({ kind: 'brief_fields', text });
}

/** AI tạo ảnh thật (Qwen image) → upload bucket asset + đăng ký vào Tài nguyên của project. */
export function genImage(input: { project_id: string; prompt: string; name?: string; size?: '1024x1024' | '1080x1350' | '1080x1920' | '1280x720' | '1920x1080' }) {
  return gen<{ asset: { id: string; name: string; url: string }; path: string; model: string }>({ kind: 'image', ...input });
}
