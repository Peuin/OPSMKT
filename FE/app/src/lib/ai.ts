import type { Project } from './types';
import { api, hasApi } from '../services/api';

export interface GenInput { project: Project; brief: string; type: string; language: string; format: string; repurpose?: boolean; adjust?: string; detail?: string }

export async function generatePiece(input: GenInput): Promise<string> {
  if (!hasApi) throw new Error('Chưa có tích hợp tạo nội dung AI');
  const result = await api<{ text: string }>('/api/ai/generate', { method: 'POST', body: input });
  if (!result.text?.trim()) throw new Error('Dịch vụ AI trả về nội dung trống');
  return result.text;
}

export interface ContentBrief {
  title: string;
  metas: string[];
  intent: string;
  outlines: { url: string; headings: string[] }[];
  questions: string[];
  sections: string[];
  notes: string[];
}
