import type { Pipeline } from './types';
import { getDB, mutate, now, uid } from './store';

const INTERVAL_MS: Record<string, number> = { 'Every hour': 3600e3, 'Every 3 hours': 3 * 3600e3, 'Every 6 hours': 6 * 3600e3, 'Every 12 hours': 12 * 3600e3, 'Every day': 86400e3, 'Every week': 7 * 86400e3 };
export const INTERVALS = Object.keys(INTERVAL_MS);
const DELAY_MS: Record<string, number> = { '30 minutes': 30 * 60e3, '1 hour': 3600e3, '3 hours': 3 * 3600e3, '6 hours': 6 * 3600e3, '1 day': 86400e3 };
export const FIRST_DELAYS = Object.keys(DELAY_MS);

export async function runPipeline(id: string, manual: boolean) {
  if (!manual) return;
  mutate((d) => {
    const pipeline = d.pipelines.find((p) => p.id === id);
    if (!pipeline) return;
    pipeline.runs.unshift({ id: uid('run'), at: now(), manual, result: 'failed', items: 0, message: 'Chưa có tích hợp nguồn dữ liệu cho pipeline' });
  });
}

/** Gọi mỗi 15 phút khi app mở + khi khởi động (catch-up). */
export function pipelineTick() {
  const d = getDB();
  d.pipelines.filter((p: Pipeline) => p.live).forEach((p) => {
    const last = p.lastCheck ? new Date(p.lastCheck).getTime() : 0;
    if (Date.now() - last >= (INTERVAL_MS[p.source.interval] ?? 86400e3)) void runPipeline(p.id, false);
  });
}
