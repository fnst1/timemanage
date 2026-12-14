import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  LayoutList,
  Plus,
  Sparkles,
} from 'lucide-react';
import { api, USE_LOCAL_STORAGE } from './api';
import type { ActiveTimer, Category, DailyNote, TimeEntry } from './types';
import { formatDurationHuman, formatLocalDate, shiftDate } from './utils/time';
import { TimerCard } from './components/TimerCard';
import { DailyTimeline } from './components/DailyTimeline';
import { EntryModal } from './components/EntryModal';
import { DailyNoteCard } from './components/DailyNoteCard';
import { AnalyticsView } from './components/AnalyticsView';
import { AiAssistantView } from './components/AiAssistantView';
import { CategoriesView } from './components/CategoriesView';

type NavTab = 'tracker' | 'analytics' | 'assistant' | 'categories';

export function App() {
  const [tab, setTab] = useState<NavTab>('tracker');
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDate(new Date()));
  const [viewMode, setViewMode] = useState<'timeline' | 'list'>('timeline');

  const [categories, setCategories] = useState<Category[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [dailyNote, setDailyNote] = useState<DailyNote | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [presetStartHHMM, setPresetStartHHMM] = useState<string | undefined>(undefined);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };

  const loadBaseData = useCallback(async () => {
    const [cats, activeTimer] = await Promise.all([api.getCategories(), api.getTimer()]);
    setCategories(cats);
    setTimer(activeTimer);
  }, []);

  const loadDayData = useCallback(async (date: string) => {
    const [dayEntries, note] = await Promise.all([api.getEntries(date), api.getNote(date)]);
    setEntries(dayEntries);
    setDailyNote(note);
  }, []);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    loadDayData(selectedDate);
  }, [selectedDate, loadDayData]);

  const handleStartTimer = async (payload: {
    title: string;
    category_id: number;
    mode: 'stopwatch' | 'pomodoro';
    pomodoro_minutes: number;
    note: string;
  }) => {
    const updated = await api.startTimer(payload);
    setTimer(updated);
  };

  const handlePauseToggle = async () => {
    const updated = await api.pauseTimer();
    setTimer(updated);
  };

  const handleStopTimer = async (discard = false) => {
    const res = await api.stopTimer(discard);
    setTimer(res.timer);
    if (res.saved) {
      showToast(`已保存：${res.saved.title} (${formatDurationHuman(res.saved.duration_sec)})`);
      await loadDayData(selectedDate);
    } else if (res.discardedTooShort) {
      showToast('计时不足 5 秒，未生成记录');
    } else if (discard) {
      showToast('已放弃本次计时');
    }
  };

  const handleEntrySubmit = async (payload: {
    id?: number;
    title: string;
    category_id: number;
    date: string;
    start_ms: number;
    end_ms: number;
    note: string;
  }) => {
    if (payload.id) {
      await api.updateEntry(payload.id, payload);
      showToast('时间记录已更新');
    } else {
      const res = await api.createEntry(payload);
      if (res.overlaps.length > 0) {
        showToast(`已保存（与「${res.overlaps[0].title}」时间重叠）`);
      } else {
        showToast('已补录时间记录');
      }
    }
    await loadDayData(selectedDate);
  };

  const handleDeleteEntry = async (id: number) => {
    await api.deleteEntry(id);
    showToast('记录已删除');
    await loadDayData(selectedDate);
  };

  const handleSaveNote = async (content: string, mood: DailyNote['mood']) => {
    const updated = await api.saveNote(selectedDate, { content, mood });
    setDailyNote(updated);
  };

  const handleCreateCategory = async (name: string, color: string) => {
    await api.createCategory({ name, color });
    setCategories(await api.getCategories());
    showToast(`分类「${name}」已添加`);
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await api.deleteCategory(id);
      setCategories(await api.getCategories());
      showToast('分类已归档');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败');
    }
  };

  const totalDaySeconds = entries.reduce((sum, e) => sum + e.duration_sec, 0);
  const dayPomodoros = entries.filter((e) => e.mode === 'pomodoro').length;
  const isTimerRunning = Boolean(timer?.is_running);

  const navItems: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof Clock }> = [
    { id: 'tracker', label: '计时与时间轴', shortLabel: '专注', icon: Clock },
    { id: 'analytics', label: '统计分析', shortLabel: '统计', icon: BarChart3 },
    { id: 'assistant', label: 'AI 专注助手', shortLabel: 'AI 教练', icon: Bot },
    { id: 'categories', label: '分类与备份', shortLabel: '我的', icon: FolderKanban },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-indigo-50/20 to-slate-50 text-slate-900">
      {/* Top Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md md:top-5 md:right-5 md:left-auto md:translate-x-0">
          {toast}
        </div>
      )}

      {/* Mobile Compact Translucent Header */}
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/30">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900">ChronoFlow</h1>
              <p className="text-[10px] text-slate-400">
                {selectedDate} · {entries.length} 条记录
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <span
                className={`h-2 w-2 rounded-full ${
                  isTimerRunning ? 'animate-pulse bg-emerald-500' : 'bg-indigo-400'
                }`}
              />
              今日 {formatDurationHuman(totalDaySeconds)}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden shrink-0 flex-col border-r border-slate-200/80 bg-white/90 p-5 backdrop-blur-md md:flex md:w-64">
          <div className="mb-7 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">ChronoFlow</h1>
              <p className="text-[11px] text-slate-400">
                {USE_LOCAL_STORAGE ? '本地离线存储版' : '个人时间管理 · SQLite'}
              </p>
            </div>
          </div>

          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50/70 p-4 text-xs">
            <div className="font-medium text-indigo-900/70">今日已专注</div>
            <div className="mt-1 text-2xl font-extrabold text-indigo-600">
              {formatDurationHuman(totalDaySeconds)}
            </div>
            <div className="mt-1 text-[11px] text-indigo-700/60">
              {entries.length} 条记录 · {dayPomodoros} 个番茄钟
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 px-4 pt-4 pb-24 md:p-7 md:pb-7">
          {tab === 'tracker' && (
            <div className="space-y-4 md:space-y-5">
              <TimerCard
                timer={timer}
                categories={categories}
                onStart={handleStartTimer}
                onPauseToggle={handlePauseToggle}
                onStop={handleStopTimer}
              />

              {/* Date Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs active:scale-95"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(formatLocalDate(new Date()))}
                    className="ml-1 rounded-xl bg-white px-2.5 py-2 text-xs font-semibold text-indigo-600 ring-1 ring-slate-200 active:scale-95"
                  >
                    今天
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('timeline')}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        viewMode === 'timeline'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      时间轴
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        viewMode === 'list'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                      列表
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingEntry(null);
                      setPresetStartHHMM(undefined);
                      setModalOpen(true);
                    }}
                    className="flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:bg-indigo-700 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    补录
                  </button>
                </div>
              </div>

              {/* Timeline + Side Note */}
              <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
                <div className="lg:col-span-2">
                  <DailyTimeline
                    entries={entries}
                    viewMode={viewMode}
                    onEdit={(entry) => {
                      setEditingEntry(entry);
                      setPresetStartHHMM(undefined);
                      setModalOpen(true);
                    }}
                    onDelete={handleDeleteEntry}
                    onQuickAddAtHour={(hhmm) => {
                      setEditingEntry(null);
                      setPresetStartHHMM(hhmm);
                      setModalOpen(true);
                    }}
                  />
                </div>
                <div className="space-y-4">
                  <DailyNoteCard
                    date={selectedDate}
                    note={dailyNote}
                    onSave={handleSaveNote}
                  />
                  <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-4 shadow-xs">
                    <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
                      <Bot className="h-4 w-4 text-indigo-600" />
                      AI 专注习惯诊断
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      结合你的每日时间块与复盘笔记，自动发现时间黑洞并给出改进建议。
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('assistant')}
                      className="mt-3 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:scale-95"
                    >
                      打开 AI 助手 →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'analytics' && <AnalyticsView selectedDate={selectedDate} />}
          {tab === 'assistant' && <AiAssistantView />}
          {tab === 'categories' && (
            <CategoriesView
              categories={categories}
              onCreate={handleCreateCategory}
              onDelete={handleDeleteCategory}
              onDataImported={async () => {
                await loadBaseData();
                await loadDayData(selectedDate);
                showToast('已重新加载恢复的数据');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Native-Style Fixed Bottom Tab Bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/90 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition active:scale-95 ${
                  active ? 'text-indigo-600' : 'text-slate-400'
                }`}
              >
                <div
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                    active ? 'bg-indigo-50 text-indigo-600' : ''
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'stroke-[2.4]' : ''}`} />
                </div>
                <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <EntryModal
        open={modalOpen}
        date={selectedDate}
        categories={categories}
        editingEntry={editingEntry}
        presetStartHHMM={presetStartHHMM}
        onClose={() => setModalOpen(false)}
        onSubmit={handleEntrySubmit}
      />
    </div>
  );
}
export default App;
