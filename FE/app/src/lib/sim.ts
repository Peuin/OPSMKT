import type { Keyword } from './types';

const MODS = ['best', 'how to', 'free', 'alternative', 'vs', 'pricing', 'for small business', 'tool', 'software', 'template', 'examples', 'guide', 'checklist', 'ai'];
export function clusterKeywords(kws: Keyword[]): Record<string, Keyword[]> {
  const groups: Record<string, Keyword[]> = {};
  kws.forEach((k) => {
    const mod = MODS.find((m) => k.keyword.includes(m));
    const name = mod === 'best' || mod === 'alternative' || mod === 'vs' ? 'So sánh & lựa chọn' : mod === 'how to' || mod === 'guide' || mod === 'checklist' || mod === 'examples' ? 'Hướng dẫn' : mod === 'pricing' || mod === 'free' ? 'Giá & miễn phí' : mod === 'ai' || mod === 'tool' || mod === 'software' ? 'Công cụ' : 'Chủ đề chính';
    (groups[name] ??= []).push(k);
  });
  return groups;
}

export function sparkPath(values: number[], w: number, h: number) {
  if (!values.length) return '';
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const step = w / Math.max(values.length - 1, 1);
  return values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(h - ((v - min) / (max - min || 1)) * h).toFixed(1)}`).join(' ');
}
