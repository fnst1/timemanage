import Dexie, { type Table } from 'dexie';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type {
  ActiveTimer,
  AiMessage,
  AiSettingsResponse,
  Category,
  DailyNote,
  PresetProvider,
  StatsResponse,
  TimeEntry,
} from './types';
import { formatLocalDate } from './utils/time';

export const FREE_LLM_PRESETS: PresetProvider[] = [
  {
    id: 'gemini',
    name: 'Google Gemini（免费额度）',
    base_url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    default_model: 'gemini-2.5-flash',
    free_tier_hint: '在 Google AI Studio (aistudio.google.com) 免费申请 API Key',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow（国内直连免费模型）',
    base_url: 'https://api.siliconflow.cn/v1',
    default_model: 'Qwen/Qwen2.5-7B-Instruct',
    free_tier_hint: '在 cloud.siliconflow.cn 注册获取免费 Key，Qwen2.5-7B / GLM-4-9B 等模型免费',
  },
  {
    id: 'groq',
    name: 'Groq（极速免费额度）',
    base_url: 'https://api.groq.com/openai/v1',
    default_model: 'llama-3.3-70b-versatile',
    free_tier_hint: '在 console.groq.com 免费获取 API Key，推理速度极快',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter（多款 :free 模型）',
    base_url: 'https://openrouter.ai/api/v1',
    default_model: 'meta-llama/llama-3.3-70b-instruct:free',
    free_tier_hint: '在 openrouter.ai 申请 Key，选择带 :free 后缀的免费模型',
  },
  {
    id: 'ollama',
    name: '本地 Ollama（局域网/本机）',
    base_url: 'http://localhost:11434/v1',
    default_model: 'qwen2.5:7b',
    free_tier_hint: '无需 API Key，需在局域网/本机运行 Ollama 服务',
  },
];

interface StoredEntry {
  id?: number;
  title: string;
  category_id: number;
  date: string;
  start_ms: number;
  end_ms: number;
  duration_sec: number;
  mode: 'stopwatch' | 'pomodoro' | 'manual';
  note: string;
}

interface StoredAiSettings {
  id: number;
  provider: string;
  base_url: string;
  api_key: string;
  model: string;
  updated_at: string;
}

class ChronoFlowDB extends Dexie {
  categories!: Table<Category, number>;
  entries!: Table<StoredEntry, number>;
  timer!: Table<ActiveTimer, number>;
  notes!: Table<DailyNote, string>;
  aiSettings!: Table<StoredAiSettings, number>;
  aiMessages!: Table<AiMessage, number>;

  constructor() {
    super('ChronoFlowLocalDB');
    this.version(1).stores({
      categories: '++id, &name, sort_order, archived',
      entries: '++id, date, start_ms, category_id',
      timer: 'id',
      notes: 'date',
      aiSettings: 'id',
      aiMessages: '++id',
    });
  }
}

const localDb = new ChronoFlowDB();

let initPromise: Promise<void> | null = null;

async function ensureInitialized() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const count = await localDb.categories.count();
    if (count === 0) {
      await localDb.categories.bulkAdd([
        { id: 1, name: '工作', color: '#3b82f6', icon: 'briefcase', sort_order: 1, archived: 0 },
        { id: 2, name: '学习', color: '#8b5cf6', icon: 'book-open', sort_order: 2, archived: 0 },
        { id: 3, name: '运动', color: '#10b981', icon: 'dumbbell', sort_order: 3, archived: 0 },
        { id: 4, name: '阅读', color: '#f59e0b', icon: 'book', sort_order: 4, archived: 0 },
        { id: 5, name: '娱乐', color: '#ec4899', icon: 'gamepad-2', sort_order: 5, archived: 0 },
        { id: 6, name: '生活', color: '#64748b', icon: 'coffee', sort_order: 6, archived: 0 },
      ]);
    }
    const t = await localDb.timer.get(1);
    if (!t) {
      await localDb.timer.put({
        id: 1,
        is_running: 0,
        is_paused: 0,
        title: '',
        category_id: 1,
        mode: 'pomodoro',
        pomodoro_minutes: 25,
        started_at_ms: null,
        accumulated_sec: 0,
        note: '',
      });
    }
    const ai = await localDb.aiSettings.get(1);
    if (!ai) {
      await localDb.aiSettings.put({
        id: 1,
        provider: 'siliconflow',
        base_url: 'https://api.siliconflow.cn/v1',
        api_key: '',
        model: 'Qwen/Qwen2.5-7B-Instruct',
        updated_at: new Date().toISOString(),
      });
    }
  })();
  return initPromise;
}

async function hydrateEntries(raw: StoredEntry[]): Promise<TimeEntry[]> {
  const allCats = await localDb.categories.toArray();
  const catMap = new Map(allCats.map((c) => [c.id, c]));
  return raw
    .sort((a, b) => a.start_ms - b.start_ms)
    .map((e) => {
      const c = catMap.get(e.category_id);
      return {
        id: e.id!,
        title: e.title,
        category_id: e.category_id,
        category_name: c?.name ?? '未分类',
        category_color: c?.color ?? '#64748b',
        category_icon: c?.icon ?? 'tag',
        date: e.date,
        start_ms: e.start_ms,
        end_ms: e.end_ms,
        duration_sec: e.duration_sec,
        mode: e.mode,
        note: e.note,
      };
    });
}

async function buildLocalTimeContext(days = 7) {
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - (days - 1));
  const startStr = formatLocalDate(startDate);
  const endStr = formatLocalDate(now);

  const rawEntries = await localDb.entries
    .where('date')
    .between(startStr, endStr, true, true)
    .toArray();
  const entries = await hydrateEntries(rawEntries);
  const allNotes = await localDb.notes
    .where('date')
    .between(startStr, endStr, true, true)
    .toArray();
  const notes = allNotes.filter((n) => n.content.trim().length > 0);

  const totalSec = entries.reduce((sum, e) => sum + e.duration_sec, 0);
  const pomodoroCount = entries.filter((e) => e.mode === 'pomodoro').length;
  const shortSessions = entries.filter((e) => e.duration_sec < 15 * 60).length;
  const deepSessions = entries.filter((e) => e.duration_sec >= 45 * 60).length;

  const byCategory: Record<string, number> = {};
  const byHour: Record<number, number> = {};
  for (const e of entries) {
    byCategory[e.category_name] = (byCategory[e.category_name] || 0) + e.duration_sec;
    const h = new Date(e.start_ms).getHours();
    byHour[h] = (byHour[h] || 0) + e.duration_sec;
  }

  const categoryBreakdown = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([name, sec]) => ({
      name,
      minutes: Math.round(sec / 60),
      percent: totalSec > 0 ? Math.round((sec / totalSec) * 100) : 0,
    }));

  const peakHours = Object.entries(byHour)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([h, sec]) => `${String(h).padStart(2, '0')}:00 (${Math.round(sec / 60)}分钟)`);

  const summaryText = [
    `统计周期：${startStr} 至 ${endStr}（近 ${days} 天）`,
    `总记录条数：${entries.length} 条，总时长：${(totalSec / 3600).toFixed(1)} 小时（${Math.round(totalSec / 60)} 分钟）`,
    `番茄钟记录：${pomodoroCount} 次；深度专注块（≥45分钟）：${deepSessions} 次；碎片记录（<15分钟）：${shortSessions} 次`,
    `各分类占比：${categoryBreakdown.length ? categoryBreakdown.map((c) => `${c.name} ${c.minutes}分钟(${c.percent}%)`).join('、') : '暂无记录'}`,
    `高效投入时段：${peakHours.length ? peakHours.join('、') : '暂无数据'}`,
    `近期事项样本（最多20条）：`,
    ...entries.slice(-20).map((e) => {
      const start = new Date(e.start_ms);
      const hhmm = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
      return `- [${e.date} ${hhmm}] ${e.category_name} | ${e.title} | ${Math.round(e.duration_sec / 60)}分钟 (${e.mode})${e.note ? ` 备注:${e.note}` : ''}`;
    }),
    `近期每日复盘笔记：`,
    ...(notes.length
      ? notes.map((n) => `- [${n.date} 心情:${n.mood}] ${n.content}`)
      : ['- 暂无复盘笔记']),
  ].join('\n');

  return {
    entriesCount: entries.length,
    totalMinutes: Math.round(totalSec / 60),
    pomodoroCount,
    shortSessions,
    deepSessions,
    categoryBreakdown,
    peakHours,
    notesCount: notes.length,
    summaryText,
  };
}

function buildFallbackAdvice(ctx: Awaited<ReturnType<typeof buildLocalTimeContext>>, days: number) {
  if (ctx.entriesCount === 0) {
    return [
      '### 📊 当前状态：暂无近期时间记录',
      '',
      '系统还没有检测到你近 7 天的时间记录，建议先迈出第一步：',
      '1. **立即开启一个 25 分钟番茄钟**：在「计时」页面选定一个当前最重要的任务开始计时。',
      '2. **睡前补录关键时段**：每天花 2 分钟补录遗漏的大块时间，并写一句「每日复盘」。',
      '3. **配置免费大模型（可选）**：点击右上角「模型设置」，填入硅基流动或 Google Gemini 免费 API Key，即可解锁深度对话诊断。',
    ].join('\n');
  }
  const fragRatio = ctx.entriesCount > 0 ? ctx.shortSessions / ctx.entriesCount : 0;
  return [
    `### 🧠 本地专注习惯诊断（近 ${days} 天）`,
    '',
    `> 当前使用内置本地规则引擎分析你的手机端数据，配置免费大模型后可解锁多轮深度对话。`,
    '',
    `- **投入概览**：共记录 **${ctx.entriesCount}** 条事项，累计 **${(ctx.totalMinutes / 60).toFixed(1)} 小时**。`,
    `- **分类分布**：${ctx.categoryBreakdown.map((c) => `${c.name} ${c.percent}% (${c.minutes}m)`).join(' · ')}。`,
    ctx.peakHours.length ? `- **高效时段**：${ctx.peakHours.join('、')}。` : '',
    fragRatio > 0.4
      ? `- **专注建议**：小于 15 分钟的碎片记录占 ${Math.round(fragRatio * 100)}%，建议将零散杂事打包到每天固定 30 分钟集中处理。`
      : `- **专注表现**：深度专注块（≥45 分钟）共 ${ctx.deepSessions} 次，保持整块时间投入的好习惯！`,
    ctx.pomodoroCount === 0
      ? '- **番茄钟建议**：近期尚未开启番茄钟，面对启动困难的任务可先用 1 个 25 分钟番茄钟破冰。'
      : `- **番茄钟节奏**：已完成 ${ctx.pomodoroCount} 个番茄钟，建议每 3~4 个番茄钟安排 15 分钟离屏休息。`,
  ]
    .filter(Boolean)
    .join('\n');
}

export const localApi = {
  async getCategories(): Promise<Category[]> {
    await ensureInitialized();
    const list = await localDb.categories.where('archived').equals(0).toArray();
    return list.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  },

  async createCategory(data: { name: string; color: string; icon?: string }): Promise<Category> {
    await ensureInitialized();
    const name = data.name.trim();
    if (!name) throw new Error('分类名称不能为空');
    const all = await localDb.categories.toArray();
    if (all.some((c) => c.name === name && c.archived === 0)) {
      throw new Error('分类名称已存在');
    }
    const maxOrder = all.reduce((m, c) => Math.max(m, c.sort_order), 0);
    const id = await localDb.categories.add({
      name,
      color: data.color || '#3b82f6',
      icon: data.icon || 'tag',
      sort_order: maxOrder + 1,
      archived: 0,
    } as Category);
    return (await localDb.categories.get(id))!;
  },

  async updateCategory(
    id: number,
    data: { name?: string; color?: string; icon?: string }
  ): Promise<Category> {
    await ensureInitialized();
    await localDb.categories.update(id, data);
    return (await localDb.categories.get(id))!;
  },

  async deleteCategory(id: number): Promise<{ ok: boolean }> {
    await ensureInitialized();
    const active = await localDb.categories.where('archived').equals(0).count();
    if (active <= 1) throw new Error('至少需要保留一个分类');
    await localDb.categories.update(id, { archived: 1 });
    return { ok: true };
  },

  async getEntries(date: string): Promise<TimeEntry[]> {
    await ensureInitialized();
    const raw = await localDb.entries.where('date').equals(date).toArray();
    return hydrateEntries(raw);
  },

  async createEntry(data: {
    title: string;
    category_id: number;
    date: string;
    start_ms: number;
    end_ms: number;
    mode?: string;
    note?: string;
  }) {
    await ensureInitialized();
    if (data.end_ms <= data.start_ms) throw new Error('结束时间必须晚于开始时间');
    const sameDay = await localDb.entries.where('date').equals(data.date).toArray();
    const overlaps = sameDay
      .filter((e) => e.start_ms < data.end_ms && e.end_ms > data.start_ms)
      .map((e) => ({ id: e.id!, title: e.title }));

    const duration_sec = Math.max(1, Math.round((data.end_ms - data.start_ms) / 1000));
    const id = await localDb.entries.add({
      title: data.title.trim(),
      category_id: data.category_id,
      date: data.date,
      start_ms: data.start_ms,
      end_ms: data.end_ms,
      duration_sec,
      mode: (data.mode as 'stopwatch' | 'pomodoro' | 'manual') || 'manual',
      note: data.note || '',
    });
    const createdRaw = (await localDb.entries.get(id))!;
    const [entry] = await hydrateEntries([createdRaw]);
    return { entry, overlaps };
  },

  async updateEntry(
    id: number,
    data: Partial<{
      title: string;
      category_id: number;
      date: string;
      start_ms: number;
      end_ms: number;
      note: string;
    }>
  ): Promise<TimeEntry> {
    await ensureInitialized();
    const existing = await localDb.entries.get(id);
    if (!existing) throw new Error('记录不存在');
    const start_ms = data.start_ms ?? existing.start_ms;
    const end_ms = data.end_ms ?? existing.end_ms;
    if (end_ms <= start_ms) throw new Error('结束时间必须晚于开始时间');
    const duration_sec = Math.max(1, Math.round((end_ms - start_ms) / 1000));
    await localDb.entries.update(id, { ...data, start_ms, end_ms, duration_sec });
    const updated = (await localDb.entries.get(id))!;
    const [entry] = await hydrateEntries([updated]);
    return entry;
  },

  async deleteEntry(id: number): Promise<{ ok: boolean }> {
    await ensureInitialized();
    await localDb.entries.delete(id);
    return { ok: true };
  },

  async getTimer(): Promise<ActiveTimer> {
    await ensureInitialized();
    return (await localDb.timer.get(1))!;
  },

  async startTimer(data: {
    title: string;
    category_id: number;
    mode: 'stopwatch' | 'pomodoro';
    pomodoro_minutes?: number;
    note?: string;
  }): Promise<ActiveTimer> {
    await ensureInitialized();
    const next: ActiveTimer = {
      id: 1,
      is_running: 1,
      is_paused: 0,
      title: data.title.trim() || '专注事项',
      category_id: data.category_id,
      mode: data.mode,
      pomodoro_minutes: data.pomodoro_minutes || 25,
      started_at_ms: Date.now(),
      accumulated_sec: 0,
      note: data.note || '',
    };
    await localDb.timer.put(next);
    return next;
  },

  async pauseTimer(): Promise<ActiveTimer> {
    await ensureInitialized();
    const timer = (await localDb.timer.get(1))!;
    if (!timer.is_running) return timer;
    const now = Date.now();
    if (!timer.is_paused && timer.started_at_ms) {
      const extra = Math.max(0, Math.floor((now - timer.started_at_ms) / 1000));
      const next = { ...timer, is_paused: 1, accumulated_sec: timer.accumulated_sec + extra, started_at_ms: null };
      await localDb.timer.put(next);
      return next;
    } else {
      const next = { ...timer, is_paused: 0, started_at_ms: now };
      await localDb.timer.put(next);
      return next;
    }
  },

  async updateTimer(data: Partial<{ title: string; category_id: number; note: string }>): Promise<ActiveTimer> {
    await ensureInitialized();
    const timer = (await localDb.timer.get(1))!;
    const next = { ...timer, ...data };
    await localDb.timer.put(next);
    return next;
  },

  async stopTimer(discard = false) {
    await ensureInitialized();
    const timer = (await localDb.timer.get(1))!;
    if (!timer.is_running) return { saved: null, timer };
    const now = Date.now();
    const extra =
      !timer.is_paused && timer.started_at_ms
        ? Math.max(0, Math.floor((now - timer.started_at_ms) / 1000))
        : 0;
    const totalSec = timer.accumulated_sec + extra;
    let saved: TimeEntry | null = null;
    if (!discard && totalSec >= 5) {
      const startMs = now - totalSec * 1000;
      const res = await this.createEntry({
        title: timer.title || '专注事项',
        category_id: timer.category_id || 1,
        date: formatLocalDate(new Date(startMs)),
        start_ms: startMs,
        end_ms: now,
        mode: timer.mode,
        note: timer.note,
      });
      saved = res.entry;
    }
    const resetTimer: ActiveTimer = {
      ...timer,
      is_running: 0,
      is_paused: 0,
      started_at_ms: null,
      accumulated_sec: 0,
      note: '',
    };
    await localDb.timer.put(resetTimer);
    return { saved, timer: resetTimer, discardedTooShort: !discard && totalSec < 5 };
  },

  async getNote(date: string): Promise<DailyNote> {
    await ensureInitialized();
    const row = await localDb.notes.get(date);
    return row ?? { date, content: '', mood: 'good', updated_at: null };
  },

  async saveNote(date: string, data: { content: string; mood: string }): Promise<DailyNote> {
    await ensureInitialized();
    const nowStr = new Date().toLocaleString('sv-SE').replace(' ', ' ');
    const record: DailyNote = {
      date,
      content: data.content,
      mood: data.mood as DailyNote['mood'],
      updated_at: nowStr,
    };
    await localDb.notes.put(record);
    return record;
  },

  async getRecentNotes(): Promise<DailyNote[]> {
    await ensureInitialized();
    const all = await localDb.notes.toArray();
    return all
      .filter((n) => n.content.trim().length > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30);
  },

  async getStats(range: 'day' | 'week' | 'month', dateStr: string): Promise<StatsResponse> {
    await ensureInitialized();
    const baseDate = new Date(`${dateStr}T00:00:00`);
    const startDate = new Date(baseDate);
    const endDate = new Date(baseDate);
    if (range === 'week') startDate.setDate(baseDate.getDate() - 6);
    if (range === 'month') startDate.setDate(baseDate.getDate() - 29);

    const startStr = formatLocalDate(startDate);
    const endStr = formatLocalDate(endDate);

    const rawEntries = await localDb.entries
      .where('date')
      .between(startStr, endStr, true, true)
      .toArray();
    const entries = await hydrateEntries(rawEntries);

    const totalSeconds = entries.reduce((sum, e) => sum + e.duration_sec, 0);
    const pomodoroCount = entries.filter((e) => e.mode === 'pomodoro').length;

    const catMap = new Map<number, { id: number; name: string; color: string; seconds: number; count: number }>();
    for (const e of entries) {
      const cur = catMap.get(e.category_id) ?? {
        id: e.category_id,
        name: e.category_name,
        color: e.category_color,
        seconds: 0,
        count: 0,
      };
      cur.seconds += e.duration_sec;
      cur.count += 1;
      catMap.set(e.category_id, cur);
    }
    const byCategory = Array.from(catMap.values()).sort((a, b) => b.seconds - a.seconds);

    const dailyMap = new Map<string, number>();
    const cursor = new Date(startDate);
    while (cursor <= endDate) {
      dailyMap.set(formatLocalDate(cursor), 0);
      cursor.setDate(cursor.getDate() + 1);
    }
    for (const e of entries) {
      dailyMap.set(e.date, (dailyMap.get(e.date) ?? 0) + e.duration_sec);
    }
    const dailyTrend = Array.from(dailyMap.entries()).map(([date, seconds]) => ({
      date,
      label: date.slice(5),
      minutes: Math.round(seconds / 60),
      hours: Number((seconds / 3600).toFixed(2)),
    }));

    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      minutes: 0,
    }));
    for (const e of entries) {
      const h = new Date(e.start_ms).getHours();
      hourly[h].minutes += Math.round(e.duration_sec / 60);
    }

    return {
      range,
      startDate: startStr,
      endDate: endStr,
      totalSeconds,
      entriesCount: entries.length,
      pomodoroCount,
      avgDailySeconds: dailyTrend.length > 0 ? Math.round(totalSeconds / dailyTrend.length) : 0,
      byCategory,
      dailyTrend,
      hourly,
    };
  },

  async getAiSettings(): Promise<AiSettingsResponse> {
    await ensureInitialized();
    const row = (await localDb.aiSettings.get(1))!;
    return {
      provider: row.provider,
      base_url: row.base_url,
      model: row.model,
      has_api_key: Boolean(row.api_key.trim()),
      masked_api_key:
        row.api_key.length > 8
          ? `${row.api_key.slice(0, 4)}••••${row.api_key.slice(-4)}`
          : row.api_key
            ? '••••'
            : '',
      presets: FREE_LLM_PRESETS,
    };
  },

  async saveAiSettings(data: {
    provider: string;
    base_url: string;
    api_key?: string;
    model: string;
  }) {
    await ensureInitialized();
    const existing = (await localDb.aiSettings.get(1))!;
    await localDb.aiSettings.put({
      ...existing,
      provider: data.provider,
      base_url: data.base_url,
      model: data.model,
      api_key: data.api_key !== undefined ? data.api_key.trim() : existing.api_key,
      updated_at: new Date().toISOString(),
    });
    return { ok: true };
  },

  async getAiMessages(): Promise<AiMessage[]> {
    await ensureInitialized();
    return localDb.aiMessages.toArray();
  },

  async clearAiMessages() {
    await ensureInitialized();
    await localDb.aiMessages.clear();
    return { ok: true };
  },

  async sendAiChat(userText: string, days = 7) {
    await ensureInitialized();
    const history = (await localDb.aiMessages.toArray()).slice(-10);
    await localDb.aiMessages.add({
      role: 'user',
      content: userText,
      created_at: new Date().toISOString(),
    } as AiMessage);

    const settings = (await localDb.aiSettings.get(1))!;
    const ctx = await buildLocalTimeContext(days);
    let reply = '';
    let usedLlm = false;

    const isOllama = settings.provider === 'ollama';
    if (!settings.api_key.trim() && !isOllama) {
      reply = buildFallbackAdvice(ctx, days);
    } else {
      const systemPrompt = [
        '你是一位专业、温和且直击要害的「个人时间管理与专注习惯教练」。',
        '请结合用户真实的时间记录和复盘笔记，用中文给出具体、可执行、量化的专注习惯改进建议（不超过 3~4 条核心行动）。',
        '---',
        ctx.summaryText,
        '---',
      ].join('\n');

      const endpoint = `${settings.base_url.replace(/\/+$/, '')}/chat/completions`;
      const payload = {
        model: settings.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.map((m) => ({ role: m.role, content: m.content })),
          { role: 'user', content: userText },
        ],
        temperature: 0.7,
      };

      try {
        let data: { choices?: Array<{ message?: { content?: string } }> };
        if (Capacitor.isNativePlatform()) {
          const res = await CapacitorHttp.post({
            url: endpoint,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${settings.api_key.trim() || 'ollama'}`,
            },
            data: payload,
          });
          if (res.status < 200 || res.status >= 300) {
            throw new Error(`HTTP ${res.status}`);
          }
          data = res.data;
        } else {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${settings.api_key.trim() || 'ollama'}`,
            },
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          data = await res.json();
        }
        reply = data.choices?.[0]?.message?.content?.trim() || '';
        if (!reply) throw new Error('模型返回内容为空');
        usedLlm = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        reply = `${buildFallbackAdvice(ctx, days)}\n\n---\n> ⚠️ 外部大模型调用失败（${msg}），已自动切换为本地规则分析。`;
      }
    }

    const id = await localDb.aiMessages.add({
      role: 'assistant',
      content: reply,
      created_at: new Date().toISOString(),
    } as AiMessage);
    const savedMsg = (await localDb.aiMessages.get(id))!;
    return { message: savedMsg, usedLlm, provider: settings.provider, model: settings.model };
  },

  async exportJson() {
    await ensureInitialized();
    return {
      exportedAt: new Date().toISOString(),
      categories: await localDb.categories.toArray(),
      entries: await localDb.entries.toArray(),
      notes: await localDb.notes.toArray(),
    };
  },

  async importJson(backup: {
    categories?: Category[];
    entries?: StoredEntry[];
    notes?: DailyNote[];
  }) {
    await ensureInitialized();
    await localDb.transaction('rw', localDb.categories, localDb.entries, localDb.notes, async () => {
      if (Array.isArray(backup.categories) && backup.categories.length > 0) {
        await localDb.categories.clear();
        await localDb.categories.bulkPut(backup.categories);
      }
      if (Array.isArray(backup.entries)) {
        await localDb.entries.clear();
        await localDb.entries.bulkPut(backup.entries);
      }
      if (Array.isArray(backup.notes)) {
        await localDb.notes.clear();
        await localDb.notes.bulkPut(backup.notes);
      }
    });
    return { ok: true };
  },
};
