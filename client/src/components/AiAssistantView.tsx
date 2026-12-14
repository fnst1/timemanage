import { useEffect, useRef, useState } from 'react';
import { Bot, Send, Settings2, Sparkles, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../api';
import type { AiMessage, AiSettingsResponse } from '../types';

const QUICK_PROMPTS = [
  '请结合我近 7 天的时间记录与复盘笔记，全面诊断我的专注习惯并给出 3 条具体改进建议。',
  '分析我一天中最高效的黄金时段，建议我应该如何重新排布工作和学习任务？',
  '我的时间记录是否存在碎片化切换过多的问题？有什么可落地的优化方案？',
  '帮我基于最近的投入情况，制定一份明天的高专注时间块计划。',
];

function renderRichText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="pt-1 text-sm font-bold text-slate-900">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <div
              key={idx}
              className="rounded-lg border-l-2 border-indigo-400 bg-indigo-50/60 px-2.5 py-1.5 text-xs text-slate-600"
            >
              {trimmed.slice(2)}
            </div>
          );
        }
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={idx} className="leading-relaxed">
            {parts.map((part, pIdx) =>
              part.startsWith('**') && part.endsWith('**') ? (
                <strong key={pIdx} className="font-semibold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                part
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export function AiAssistantView() {
  const [settings, setSettings] = useState<AiSettingsResponse | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [days, setDays] = useState(7);
  const [sending, setSending] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Settings form state
  const [provider, setProvider] = useState('gemini');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);

  const loadAll = async () => {
    const [s, msgs] = await Promise.all([api.getAiSettings(), api.getAiMessages()]);
    setSettings(s);
    setProvider(s.provider);
    setBaseUrl(s.base_url);
    setModel(s.model);
    setMessages(msgs);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSelectPreset = (presetId: string) => {
    const found = settings?.presets.find((p) => p.id === presetId);
    setProvider(presetId);
    if (found) {
      setBaseUrl(found.base_url);
      setModel(found.default_model);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      await api.saveAiSettings({
        provider,
        base_url: baseUrl.trim(),
        model: model.trim(),
        ...(apiKeyInput.trim() ? { api_key: apiKeyInput.trim() } : {}),
      });
      setApiKeyInput('');
      await loadAll();
      setShowSettings(false);
      setSettingsSavedMsg('模型配置已保存到本地 SQLite！');
      window.setTimeout(() => setSettingsSavedMsg(''), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    if (!promptText) setInput('');

    const optimisticUser: AiMessage = {
      id: Date.now(),
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await api.sendAiChat(text, days);
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: `请求出错：${err instanceof Error ? err.message : String(err)}`,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    await api.clearAiMessages();
    setMessages([]);
  };

  const currentPreset = settings?.presets.find((p) => p.id === provider);

  return (
    <div className="flex h-[calc(100dvh-10.5rem)] flex-col gap-3 md:h-[calc(100vh-3.5rem)] md:gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            AI 专注习惯智能助手
          </h2>
          <p className="text-xs text-slate-500">
            自动读取你的本地时间记录与复盘笔记，支持接入免费大语言模型给出个性化改进意见
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value={3}>分析近 3 天数据</option>
            <option value={7}>分析近 7 天数据</option>
            <option value={14}>分析近 14 天数据</option>
            <option value={30}>分析近 30 天数据</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              showSettings
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            模型设置
            {settings?.has_api_key || settings?.provider === 'ollama' ? (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-amber-400" />
            )}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-rose-600"
              title="清空对话"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {settingsSavedMsg && !showSettings && (
        <div className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {settingsSavedMsg}
        </div>
      )}

      {/* Model Configuration Drawer */}
      {showSettings && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="shrink-0 space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">免费大模型接入配置</h3>
            <span className="text-xs text-slate-500">
              {settings.has_api_key
                ? `已保存 Key (${settings.masked_api_key})`
                : settings.provider === 'ollama'
                  ? '本地 Ollama 模式（免 Key）'
                  : '未配置 Key（当前使用内置本地规则分析）'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {settings.presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  provider === p.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          {currentPreset && (
            <p className="rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-600">
              💡 免费获取说明：{currentPreset.free_tier_hint}
            </p>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">API Base URL</label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">模型名称 (Model)</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                API Key {settings.has_api_key ? '（留空保持不变）' : ''}
              </label>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={provider === 'ollama' ? '本地模式可留空' : '粘贴你的免费 API Key'}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-emerald-700">
              {settingsSavedMsg && (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-4 w-4" /> {settingsSavedMsg}
                </span>
              )}
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingSettings ? '保存中...' : '保存配置'}
            </button>
          </div>
        </form>
      )}

      {/* Status banner */}
      {settings && !settings.has_api_key && settings.provider !== 'ollama' && !showSettings && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            当前尚未配置外部大模型 API Key，提问时将使用内置规则引擎进行本地诊断；点击「模型设置」可一键接入 Google Gemini / 硅基流动等免费大模型。
          </span>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="shrink-0 font-semibold underline"
          >
            立即配置
          </button>
        </div>
      )}

      {/* Chat Area */}
      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                你好！我是你的专注习惯教练
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                我会读取你在 SQLite 中记录的真实时间块、番茄钟和复盘笔记，帮你发现时间黑洞并制定可落地的改进计划。
              </p>
              <div className="mt-5 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs'
                      : 'border border-slate-200/80 bg-slate-50 text-slate-800'
                  }`}
                >
                  {m.role === 'assistant' ? renderRichText(m.content) : m.content}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                正在分析你的时间记录并生成建议...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="border-t border-slate-100 p-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="问问助手：我最近为什么总是下午分心？如何提高深度学习占比？"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={sending || !input.trim()}
              onClick={() => handleSend()}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
