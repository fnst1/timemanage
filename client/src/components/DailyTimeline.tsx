import { Edit3, Trash2, Hourglass, Timer, PenLine } from 'lucide-react';
import type { TimeEntry } from '../types';
import { formatDurationHuman, formatTimeHHMM } from '../utils/time';

interface DailyTimelineProps {
  entries: TimeEntry[];
  viewMode: 'timeline' | 'list';
  onEdit: (entry: TimeEntry) => void;
  onDelete: (id: number) => void;
  onQuickAddAtHour: (hhmm: string) => void;
}

const START_HOUR = 6;
const END_HOUR = 24;
const HOUR_HEIGHT = 56; // px per hour

export function DailyTimeline({
  entries,
  viewMode,
  onEdit,
  onDelete,
  onQuickAddAtHour,
}: DailyTimelineProps) {
  if (viewMode === 'list') {
    if (entries.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <p className="text-sm font-medium text-slate-600">这一天还没有时间记录</p>
          <p className="mt-1 text-xs text-slate-400">
            可以开启上方计时器，或点击「手动补录」添加记录
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-slate-300 hover:shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: entry.category_color }}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{entry.title}</span>
                  <span
                    className="rounded-md px-2 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: `${entry.category_color}18`,
                      color: entry.category_color,
                    }}
                  >
                    {entry.category_name}
                  </span>
                  {entry.mode === 'pomodoro' && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-600">
                      <Hourglass className="h-3 w-3" /> 番茄钟
                    </span>
                  )}
                  {entry.mode === 'stopwatch' && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-600">
                      <Timer className="h-3 w-3" /> 计时
                    </span>
                  )}
                  {entry.mode === 'manual' && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                      <PenLine className="h-3 w-3" /> 补录
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {formatTimeHHMM(entry.start_ms)} - {formatTimeHHMM(entry.end_ms)} ·{' '}
                  <span className="font-medium text-slate-700">
                    {formatDurationHuman(entry.duration_sec)}
                  </span>
                </div>
                {entry.note && <p className="mt-1 text-xs text-slate-500">{entry.note}</p>}
              </div>
            </div>

            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition">
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                title="编辑"
              >
                <Edit3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(entry.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="删除"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Timeline view (06:00 - 24:00)
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
  const totalHeight = hours.length * HOUR_HEIGHT;

  const getBlockStyle = (entry: TimeEntry) => {
    const start = new Date(entry.start_ms);
    const end = new Date(entry.end_ms);
    const startHours = start.getHours() + start.getMinutes() / 60;
    const endHours = end.getHours() + end.getMinutes() / 60;
    const clampedStart = Math.max(START_HOUR, startHours);
    const clampedEnd = Math.min(END_HOUR, Math.max(clampedStart + 0.25, endHours));
    const top = (clampedStart - START_HOUR) * HOUR_HEIGHT;
    const height = Math.max(24, (clampedEnd - clampedStart) * HOUR_HEIGHT);
    return { top, height };
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>点击任意空白时段可快速补录</span>
        <span>06:00 – 24:00</span>
      </div>
      <div className="relative overflow-y-auto pt-3 pb-2 pr-1" style={{ maxHeight: 540 }}>
        <div className="relative" style={{ height: totalHeight }}>
          {hours.map((h) => (
            <div
              key={h}
              onClick={() => onQuickAddAtHour(`${String(h).padStart(2, '0')}:00`)}
              className="group absolute inset-x-0 flex cursor-pointer border-t border-slate-100 transition hover:bg-indigo-50/30"
              style={{ top: (h - START_HOUR) * HOUR_HEIGHT, height: HOUR_HEIGHT }}
            >
              <span className="w-12 shrink-0 -translate-y-2 pr-2 text-right font-mono text-[11px] text-slate-400">
                {String(h).padStart(2, '0')}:00
              </span>
              <div className="flex-1" />
            </div>
          ))}

          {entries.map((entry) => {
            const { top, height } = getBlockStyle(entry);
            return (
              <div
                key={entry.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(entry);
                }}
                style={{
                  top: top + 1,
                  height: height - 2,
                  backgroundColor: `${entry.category_color}1a`,
                  borderLeftColor: entry.category_color,
                }}
                className="absolute right-2 left-14 cursor-pointer overflow-hidden rounded-lg border-l-4 px-3 py-1 transition hover:brightness-95"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {entry.title}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-500">
                    {formatTimeHHMM(entry.start_ms)}–{formatTimeHHMM(entry.end_ms)}
                  </span>
                </div>
                {height >= 42 && (
                  <div className="mt-0.5 truncate text-[11px] text-slate-600">
                    {entry.category_name} · {formatDurationHuman(entry.duration_sec)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
