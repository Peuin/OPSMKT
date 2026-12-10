// Kiểm tra media và độ dài theo kênh trước khi gửi.
import type { Asset, DB, ScheduledPost } from './types';
import { channelById } from '../data/catalog';
import { getDB, log, mutate, now, pushAlert, uid } from './store';
import { hasApi, api } from '../services/api';

export interface Check { ok: boolean; problems: string[]; shortened?: boolean }
export function validateFor(channelId: string, text: string, media: Asset[]): Check {
  const c = channelById(channelId);
  if (!c) return { ok: false, problems: ['Kênh không tồn tại'] };
  const problems: string[] = [];
  const imgs = media.filter((m) => m.kind === 'image'); const vids = media.filter((m) => m.kind === 'video');
  if (c.media === 'video-required' && !vids.length) problems.push(`${c.name} cần video`);
  if (c.media === 'image-required' && !imgs.length && !vids.length) problems.push(`${c.name} cần ảnh hoặc video`);
  if (c.media === 'media-required' && !media.length) problems.push(`${c.name} cần media`);
  if (c.id === 'x' && (imgs.length > 4 || (imgs.length && vids.length))) problems.push('X: tối đa 4 ảnh hoặc 1 video, không trộn');
  if (c.id === 'instagram' && imgs.length > 10) problems.push('Instagram carousel tối đa 10');
  const shortenable = ['bluesky', 'mastodon', 'threads'].includes(c.id);
  if (text.length > c.maxChars && !shortenable) problems.push(`Vượt ${c.maxChars} ký tự (${text.length})`);
  if (!text.trim() && !media.length) problems.push('Nội dung trống');
  return { ok: problems.length === 0, problems, shortened: shortenable && text.length > c.maxChars };
}

export function shorten(text: string, max: number) {
  if (text.length <= max) return text;
  const seg = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text.slice(0, max - 1))];
  let out = '';
  for (const s of seg) { if ((out + s.segment).length > max - 1) break; out += s.segment; }
  return out.trimEnd() + '…';
}

export async function publishPost(id: string) {
  const db = getDB();
  const post = db.posts.find((p) => p.id === id);
  if (!post) return;
  mutate((d) => { const p = d.posts.find((x) => x.id === id)!; p.status = 'publishing'; });
  const conn = db.channels.find((c) => c.projectId === post.projectId && c.channelId === post.channelId);
  let url: string | undefined;
  let error = !hasApi ? 'Chưa có tích hợp đăng bài' : 'Kênh chưa kết nối';
  let ok = false;
  if (conn?.status === 'connected' && hasApi) {
    try {
      const result = await api<{ url?: string }>(`/api/distribution/posts/${id}/publish`, { method: 'POST', body: post });
      url = result.url;
      ok = true;
    } catch (e) {
      error = String(e);
    }
  }
  const ch = channelById(post.channelId);
  mutate((d) => {
    const p = d.posts.find((x) => x.id === id)!;
    if (ch && ['bluesky', 'mastodon', 'threads'].includes(ch.id) && p.text.length > ch.maxChars) { p.text = shorten(p.text, ch.maxChars); p.shortened = true; }
    p.status = ok ? 'published' : 'failed';
    p.at = p.at < now() ? p.at : now();
    p.url = url;
    p.error = ok ? undefined : error;
    if (ok) {
      p.metrics = { exposure: 0, reach: 0, engagement: 0, replies: 0, answered: 0 };
    } else p.comments.forEach((c) => { c.status = 'needs-attention'; });
    if (p.pieceId) { const pc = d.pieces.find((x) => x.id === p.pieceId); if (pc) pc.status = ok ? 'published' : 'failed'; }
  });
  log('Distribution', `${ch?.name}: ${ok ? 'đã đăng' : 'thất bại — ' + error}`, ok ? 'info' : 'error');
  if (!ok) pushAlert({ kind: 'publish', severity: 'critical', title: `Đăng thất bại: ${ch?.name}`, link: '/app/distribution/history' });
}

/** Tick: đăng bài đến hạn. Chỉ chạy khi app mở (best-effort, local-first). */
export function schedulerTick() {
  const d: DB = getDB();
  const t = now();
  d.posts.filter((p) => p.status === 'scheduled' && p.at <= t).forEach((p) => { void publishPost(p.id); });
}

export function makePost(partial: Omit<ScheduledPost, 'id' | 'status' | 'comments'> & { comments?: ScheduledPost['comments'] }): ScheduledPost {
  return { ...partial, id: uid('ps'), status: 'scheduled', comments: partial.comments ?? [] };
}
