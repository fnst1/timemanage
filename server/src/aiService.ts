import { db } from './db.js';

export interface AiSettings {
  provider: string;
  base_url: string;
  api_key: string;
  model: string;
}

export interface PresetProvider {
  id: string;
  name: string;
  base_url: string;
  default_model: string;
  free_tier_hint: string;
}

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
    name: '本地 Ollama（完全离线免费）',
    base_url: 'http://localhost:11434/v1',
    default_model: 'qwen2.5:7b',
    free_tier_hint: '无需 API Key（填 ollama 即可），需本机运行 Ollama 服务',
  },
];

interface EntrySummaryRow {
  title: string;
  category_name: string;
  date: string;
  start_ms: number;
  end_ms: number;
  duration_sec: number;
  mode: string;
  note: string;
}

interface DailyNoteRow {
  date: string;
  content: string;
  mood: string;
}

export function buildUserTimeContext(days = 7) {
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - (days - 1));
  const startDateStr = formatLocalDate(startDate);
  const endDateStr = formatLocalDate(now);

  const entries = db
    .prepare(
      `SELECT e.title, c.name as category_name, e.date, e.start_ms, e.end_ms, e.duration_sec, e.mode, e.note
       FROM time_entries e
       JOIN categories c ON e.category_id = c.id
       WHERE e.date >= ? AND e.date <= ?
       ORDER BY e.start_ms ASC`
    )
    .all(startDateStr, endDateStr) as unknown as EntrySummaryRow[];

  const notes = db
    .prepare(
      `SELECT date, content, mood FROM daily_notes
       WHERE date >= ? AND date <= ? AND TRIM(content) != ''
       ORDER BY date DESC`
    )
    .all(startDateStr, endDateStr) as unknown as DailyNoteRow[];

  const totalSec = entries.reduce((sum, e) => sum + e.duration_sec, 0);
  const pomodoroCount = entries.filter((e) => e.mode === 'pomodoro').length;
  const shortSessions = entries.filter((e) => e.duration_sec < 15 * 60).length;
  const deepSessions = entries.filter((e) => e.duration_sec >= 45 * 60).length;

  const byCategory: Record<string, number> = {};
  const byHour: Record<number, number> = {};
  const byDate: Record<string, number> = {};

  for (const e of entries) {
    byCategory[e.category_name] = (byCategory[e.category_name] || 0) + e.duration_sec;
    byDate[e.date] = (byDate[e.date] || 0) + e.duration_sec;
    const hour = new Date(e.start_ms).getHours();
    byHour[hour] = (byHour[hour] || 0) + e.duration_sec;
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
    `统计周期：${startDateStr} 至 ${endDateStr}（近 ${days} 天）`,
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

export function generateLocalFallbackAdvice(userPrompt: string, days = 7): string {
  const ctx = buildUserTimeContext(days);

  if (ctx.entriesCount === 0) {
    return [
      '### 📊 当前状态：暂无近期时间记录',
      '',
      '系统还没有检测到你近 7 天的时间记录，建议先迈出第一步：',
      '1. **立即开启一个 25 分钟番茄钟**：在「计时与时间轴」页面选定一个当前最重要的任务开始计时。',
      '2. **睡前补录关键时段**：每天花 2 分钟补录遗漏的大块时间，并写一句「每日复盘」。',
      '3. **配置免费大模型（可选）**：点击右上角「模型设置」，填入 Google Gemini 或硅基流动等免费 API Key，即可解锁深度个性化对话诊断。',
    ].join('\n');
  }

  const lines: string[] = [
    `### 🧠 本地专注习惯诊断（近 ${days} 天）`,
    '',
    `> 当前未配置外部大模型 API Key，以下分析由内置规则引擎基于你的本地 SQLite 数据实时生成。配置免费大模型后可获得更深度的多轮对话指导。`,
    '',
    `**1. 时间投入概览**`,
    `- 共记录 **${ctx.entriesCount}** 条事项，累计 **${(ctx.totalMinutes / 60).toFixed(1)} 小时**（${ctx.totalMinutes} 分钟）。`,
    `- 主要分布：${ctx.categoryBreakdown.map((c) => `**${c.name}** ${c.percent}% (${c.minutes}m)`).join(' · ')}。`,
    ctx.peakHours.length ? `- 你的高频投入时段集中在：${ctx.peakHours.join('、')}。` : '',
    '',
    `**2. 专注习惯发现与改进建议**`,
  ];

  const fragRatio = ctx.entriesCount > 0 ? ctx.shortSessions / ctx.entriesCount : 0;
  if (fragRatio > 0.4) {
    lines.push(
      `- **任务切换偏频繁（碎片记录占比 ${Math.round(fragRatio * 100)}%）**：小于 15 分钟的记录较多，频繁切换会带来显著的注意力残留。建议将零散杂事打包到每天固定 1 个 30 分钟时段集中处理。`
    );
  } else {
    lines.push(
      `- **单次专注连续性较好**：深度专注块（≥45 分钟）共 ${ctx.deepSessions} 次，继续保持整块时间投入的节奏。`
    );
  }

  if (ctx.pomodoroCount === 0) {
    lines.push(
      `- **尝试引入番茄钟节律**：近 ${days} 天尚未使用番茄钟。面对容易拖延或启动困难的任务，建议先开启 1 个 25 分钟番茄钟降低启动阻力。`
    );
  } else {
    lines.push(
      `- **番茄钟使用积极（${ctx.pomodoroCount} 次）**：建议每完成 3~4 个番茄钟后安排一次 15 分钟彻底离屏休息，避免后半程注意力下滑。`
    );
  }

  if (ctx.notesCount === 0) {
    lines.push(
      `- **补齐每日复盘闭环**：近期尚未填写每日复盘笔记。记录时间只是第一步，睡前用 2 句话写下“今天最高效的一件事”和“明天最想改掉的一个分心点”，习惯改进效果会翻倍。`
    );
  }

  if (userPrompt && !userPrompt.includes('全面诊断')) {
    lines.push(
      '',
      `**针对你的提问「${userPrompt}」**：`,
      `- 建议在「模型设置」中配置免费的 Google Gemini 或硅基流动 API Key，以便大语言模型结合你的具体任务名称与复盘文字给出更有针对性的回答。`
    );
  }

  return lines.filter(Boolean).join('\n');
}

export async function callFreeLlmAssistant(
  userMessage: string,
  history: Array<{ role: string; content: string }>,
  days = 7
): Promise<{ reply: string; usedLlm: boolean; provider?: string; model?: string; warning?: string }> {
  const settings = db
    .prepare('SELECT provider, base_url, api_key, model FROM ai_settings WHERE id = 1')
    .get() as unknown as AiSettings;

  const isOllama = settings.provider === 'ollama';
  if (!settings.api_key.trim() && !isOllama) {
    return {
      reply: generateLocalFallbackAdvice(userMessage, days),
      usedLlm: false,
    };
  }

  const ctx = buildUserTimeContext(days);
  const systemPrompt = [
    '你是一位专业、温和且直击要害的「个人时间管理与专注习惯教练」。',
    '你会收到用户真实的时间记录统计与复盘笔记，请结合这些真实数据给出具体、可执行、量化的专注习惯改进建议。',
    '回答要求：',
    '1. 用中文回复，使用清晰的 Markdown 标题和列表，避免空泛鸡汤。',
    '2. 引用用户的真实分类名称、具体时长或高效时段，让建议真正贴合用户习惯。',
    '3. 每次给出不超过 3~4 条最核心、明天就能落地执行的具体行动建议。',
    '',
    '以下是用户最近的真实时间记录数据：',
    '---',
    ctx.summaryText,
    '---',
  ].join('\n');

  const endpoint = `${settings.base_url.replace(/\/+$/, '')}/chat/completions`;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: userMessage },
  ];

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.api_key.trim() || 'ollama'}`,
      },
      body: JSON.stringify({
        model: settings.model,
        messages,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      throw new Error('模型返回内容为空');
    }

    return {
      reply,
      usedLlm: true,
      provider: settings.provider,
      model: settings.model,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const fallback = generateLocalFallbackAdvice(userMessage, days);
    return {
      reply: `${fallback}\n\n---\n> ⚠️ 外部模型调用失败（${errMsg}），已自动降级为本地分析引擎。请检查 API Key、网络或模型名称。`,
      usedLlm: false,
      warning: errMsg,
    };
  }
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
