import { Capacitor } from '@capacitor/core';
import type {
  ActiveTimer,
  AiMessage,
  AiSettingsResponse,
  Category,
  DailyNote,
  StatsResponse,
  TimeEntry,
} from './types';
import { localApi } from './localDb';

export const USE_LOCAL_STORAGE =
  Capacitor.isNativePlatform() || import.meta.env.VITE_STORAGE_MODE === 'local';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

const remoteApi = {
  getCategories: () => request<Category[]>('/api/categories'),
  createCategory: (data: { name: string; color: string; icon?: string }) =>
    request<Category>('/api/categories', { method: 'POST', body: JSON.stringify(data) }),
  updateCategory: (id: number, data: { name?: string; color?: string; icon?: string }) =>
    request<Category>(`/api/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCategory: (id: number) =>
    request<{ ok: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),

  getEntries: (date: string) =>
    request<TimeEntry[]>(`/api/entries?date=${encodeURIComponent(date)}`),
  createEntry: (data: {
    title: string;
    category_id: number;
    date: string;
    start_ms: number;
    end_ms: number;
    mode?: string;
    note?: string;
  }) =>
    request<{ entry: TimeEntry; overlaps: Array<{ id: number; title: string }> }>('/api/entries', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEntry: (
    id: number,
    data: Partial<{
      title: string;
      category_id: number;
      date: string;
      start_ms: number;
      end_ms: number;
      note: string;
    }>
  ) =>
    request<TimeEntry>(`/api/entries/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEntry: (id: number) =>
    request<{ ok: boolean }>(`/api/entries/${id}`, { method: 'DELETE' }),

  getTimer: () => request<ActiveTimer>('/api/timer'),
  startTimer: (data: {
    title: string;
    category_id: number;
    mode: 'stopwatch' | 'pomodoro';
    pomodoro_minutes?: number;
    note?: string;
  }) => request<ActiveTimer>('/api/timer/start', { method: 'POST', body: JSON.stringify(data) }),
  pauseTimer: () => request<ActiveTimer>('/api/timer/pause', { method: 'POST' }),
  updateTimer: (data: Partial<{ title: string; category_id: number; note: string }>) =>
    request<ActiveTimer>('/api/timer', { method: 'PUT', body: JSON.stringify(data) }),
  stopTimer: (discard = false) =>
    request<{ saved: TimeEntry | null; timer: ActiveTimer; discardedTooShort?: boolean }>(
      '/api/timer/stop',
      { method: 'POST', body: JSON.stringify({ discard }) }
    ),

  getNote: (date: string) => request<DailyNote>(`/api/notes/${encodeURIComponent(date)}`),
  saveNote: (date: string, data: { content: string; mood: string }) =>
    request<DailyNote>(`/api/notes/${encodeURIComponent(date)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getRecentNotes: () => request<DailyNote[]>('/api/notes'),

  getStats: (range: 'day' | 'week' | 'month', date: string) =>
    request<StatsResponse>(`/api/stats?range=${range}&date=${encodeURIComponent(date)}`),

  getAiSettings: () => request<AiSettingsResponse>('/api/ai/settings'),
  saveAiSettings: (data: {
    provider: string;
    base_url: string;
    api_key?: string;
    model: string;
  }) => request<{ ok: boolean }>('/api/ai/settings', { method: 'PUT', body: JSON.stringify(data) }),
  getAiMessages: () => request<AiMessage[]>('/api/ai/messages'),
  clearAiMessages: () => request<{ ok: boolean }>('/api/ai/messages', { method: 'DELETE' }),
  sendAiChat: (message: string, days = 7) =>
    request<{
      message: AiMessage;
      usedLlm: boolean;
      provider?: string;
      model?: string;
      warning?: string;
    }>('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message, days }) }),

  exportJson: () => request<Record<string, unknown>>('/api/export/json'),
  importJson: async () => {
    throw new Error('请直接在手机单机版中使用 JSON 导入恢复，或替换 server/data/timemanage.db');
  },
};

export const api = USE_LOCAL_STORAGE ? localApi : remoteApi;
