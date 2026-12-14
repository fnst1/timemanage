import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Timer, Hourglass, Trash2, Sparkles } from 'lucide-react';
import type { ActiveTimer, Category } from '../types';
import { formatClock, playChime } from '../utils/time';
import { CategorySelect } from './CategorySelect';

interface TimerCardProps {
  timer: ActiveTimer | null;
  categories: Category[];
  onStart: (payload: {
    title: string;
    category_id: number;
    mode: 'stopwatch' | 'pomodoro';
    pomodoro_minutes: number;
    note: string;
  }) => Promise<void>;
  onPauseToggle: () => Promise<void>;
  onStop: (discard?: boolean) => Promise<void>;
}

const POMODORO_PRESETS = [15, 25, 45, 60];

export function TimerCard({
  timer,
  categories,
  onStart,
  onPauseToggle,
  onStop,
}: TimerCardProps) {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [mode, setMode] = useState<'stopwatch' | 'pomodoro'>('pomodoro');
  const [pomodoroMinutes, setPomodoroMinutes] = useState(25);
  const [customMinutesInput, setCustomMinutesInput] = useState('');
  const [note, setNote] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pomoFinished, setPomoFinished] = useState(false);
  const chimePlayedRef = useRef(false);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    if (!timer) return;
    if (timer.is_running) {
      setTitle(timer.title);
      setCategoryId(timer.category_id);
      setMode(timer.mode);
      setPomodoroMinutes(timer.pomodoro_minutes || 25);
      setNote(timer.note || '');
    }
  }, [timer?.is_running, timer?.title, timer?.category_id, timer?.mode, timer?.pomodoro_minutes]);

  useEffect(() => {
    if (!timer || !timer.is_running) {
      setElapsedSec(0);
      setPomoFinished(false);
      chimePlayedRef.current = false;
      return;
    }

    const computeElapsed = () => {
      const extra =
        !timer.is_paused && timer.started_at_ms
          ? Math.max(0, Math.floor((Date.now() - timer.started_at_ms) / 1000))
          : 0;
      const total = timer.accumulated_sec + extra;
      setElapsedSec(total);

      if (timer.mode === 'pomodoro') {
        const target = (timer.pomodoro_minutes || 25) * 60;
        if (total >= target) {
          setPomoFinished(true);
          if (!chimePlayedRef.current) {
            chimePlayedRef.current = true;
            playChime();
          }
        }
      }
    };

    computeElapsed();
    const interval = window.setInterval(computeElapsed, 500);
    return () => window.clearInterval(interval);
  }, [timer]);

  const isRunning = Boolean(timer?.is_running);
  const isPaused = Boolean(timer?.is_paused);
  const activeCat = categories.find((c) => c.id === categoryId);
  const accentColor = activeCat?.color ?? '#4f46e5';

  const targetSec = pomodoroMinutes * 60;
  const displayClock =
    isRunning && mode === 'pomodoro'
      ? formatClock(Math.max(0, targetSec - elapsedSec))
      : isRunning
        ? formatClock(elapsedSec)
        : mode === 'pomodoro'
          ? formatClock(targetSec)
          : '00:00';

  const progressRatio =
    isRunning && mode === 'pomodoro' && targetSec > 0
      ? Math.min(1, elapsedSec / targetSec)
      : 0;

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const handleStart = async () => {
    await onStart({
      title: title.trim() || `${activeCat?.name ?? '专注'}事项`,
      category_id: categoryId,
      mode,
      pomodoro_minutes: pomodoroMinutes,
      note,
    });
  };

  return (
    <div className="relative rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-[0_10px_30px_-15px_rgba(79,70,229,0.18)] backdrop-blur-sm transition">
      {/* Subtle top progress accent */}
      {isRunning && (
        <div className="absolute inset-x-0 top-0 h-1 overflow-hidden rounded-t-3xl bg-slate-100">
          <div
            className="h-full transition-all duration-500"
            style={{
              width: mode === 'pomodoro' ? `${Math.round(progressRatio * 100)}%` : '100%',
              backgroundColor: accentColor,
            }}
          />
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Mode Switcher + Presets + Task Input */}
        <div className="flex-1 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start">
            <div className="inline-flex rounded-xl bg-slate-100/90 p-1">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setMode('pomodoro')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'pomodoro'
                    ? 'bg-white text-indigo-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                } disabled:opacity-60`}
              >
                <Hourglass className="h-3.5 w-3.5" />
                番茄钟
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setMode('stopwatch')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'stopwatch'
                    ? 'bg-white text-indigo-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                } disabled:opacity-60`}
              >
                <Timer className="h-3.5 w-3.5" />
                正向计时
              </button>
            </div>

            {pomoFinished && (
              <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" /> 专注达成！点击完成保存
              </span>
            )}
          </div>

          {mode === 'pomodoro' && !isRunning && (
            <div className="flex flex-wrap items-center gap-1.5">
              {POMODORO_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPomodoroMinutes(m);
                    setCustomMinutesInput('');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                    pomodoroMinutes === m && customMinutesInput === ''
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {m}m
                </button>
              ))}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 focus-within:border-indigo-400 focus-within:bg-white">
                <span className="text-[11px] font-medium text-slate-400">自定义</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutesInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setCustomMinutesInput(raw);
                    const parsed = parseInt(raw, 10);
                    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 180) {
                      setPomodoroMinutes(parsed);
                    }
                  }}
                  placeholder={String(pomodoroMinutes)}
                  className="w-10 bg-transparent text-center text-xs font-semibold text-slate-800 focus:outline-none"
                />
                <span className="text-[11px] font-medium text-slate-400">分</span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={title}
              disabled={isRunning}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="准备专注做什么？（如：写代码、英语阅读）"
              className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none disabled:opacity-75"
            />
            <CategorySelect
              categories={categories}
              value={categoryId}
              disabled={isRunning}
              onChange={setCategoryId}
              className="sm:w-36"
            />
          </div>
        </div>

        {/* Right / Mobile Centerpiece: Clock Ring + Tactile Controls */}
        <div className="flex flex-col items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/40 p-4 sm:flex-row lg:min-w-[300px] lg:border-l lg:border-slate-100 lg:bg-none lg:p-0 lg:pl-6">
          <div className="flex items-center gap-3.5">
            {/* Compact Circular Progress Ring */}
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center sm:h-14 sm:w-14">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={isRunning && mode === 'pomodoro' ? ringOffset : isRunning ? 0 : ringCircumference * 0.75}
                  className="transition-all duration-500"
                />
              </svg>
              <span
                className={`h-3 w-3 rounded-full ${isRunning && !isPaused ? 'animate-ping' : ''}`}
                style={{ backgroundColor: accentColor, opacity: isRunning ? 0.85 : 0.4 }}
              />
            </div>

            <div>
              <div className="font-mono text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {displayClock}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
                {isRunning
                  ? isPaused
                    ? '已暂停'
                    : mode === 'pomodoro'
                      ? `已专注 ${formatClock(elapsedSec)} / ${pomodoroMinutes}分`
                      : '专注计时中'
                  : activeCat
                    ? `${activeCat.name} · 准备就绪`
                    : '准备就绪'}
              </div>
            </div>
          </div>

          <div className="flex w-full items-center justify-center gap-2 sm:w-auto">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStart}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-105 active:scale-[0.98] sm:w-auto"
              >
                <Play className="h-4 w-4 fill-current" />
                开始专注
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onPauseToggle}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-95 sm:flex-none"
                >
                  {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  {isPaused ? '继续' : '暂停'}
                </button>
                <button
                  type="button"
                  onClick={() => onStop(false)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/20 transition hover:brightness-105 active:scale-95 sm:flex-none"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  完成
                </button>
                <button
                  type="button"
                  title="放弃本次计时"
                  onClick={() => onStop(true)}
                  className="rounded-2xl bg-white p-2.5 text-slate-400 shadow-xs ring-1 ring-slate-200/80 transition hover:bg-rose-50 hover:text-rose-600 active:scale-95"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
