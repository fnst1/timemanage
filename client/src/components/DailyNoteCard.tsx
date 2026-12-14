import { useEffect, useState } from 'react';
import { BookOpenCheck, Check } from 'lucide-react';
import type { DailyNote } from '../types';

interface DailyNoteCardProps {
  date: string;
  note: DailyNote | null;
  onSave: (content: string, mood: DailyNote['mood']) => Promise<void>;
}

const MOODS: Array<{ value: DailyNote['mood']; label: string; emoji: string }> = [
  { value: 'great', label: '高效', emoji: '🔥' },
  { value: 'good', label: '充实', emoji: '😊' },
  { value: 'neutral', label: '平淡', emoji: '🙂' },
  { value: 'tired', label: '疲惫', emoji: '😮‍💨' },
  { value: 'distracted', label: '分心', emoji: '🌀' },
];

export function DailyNoteCard({ date, note, onSave }: DailyNoteCardProps) {
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<DailyNote['mood']>('good');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setContent(note?.content ?? '');
    setMood(note?.mood ?? 'good');
  }, [note, date]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(content, mood);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-4 w-4 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">每日复盘笔记</h3>
        </div>
        <span className="text-[11px] text-slate-400">{date}</span>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => setMood(m.value)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              mood === m.value
                ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {m.emoji} {m.label}
          </button>
        ))}
      </div>

      <textarea
        rows={5}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="记录今天最高效的一件事、分心的原因，以及明天的改进小目标…（AI 专注助手会结合复盘内容提供建议）"
        className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
      />

      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[11px] text-slate-400">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1 text-emerald-600">
              <Check className="h-3.5 w-3.5" /> 已保存到本地数据库
            </span>
          ) : note?.updated_at ? (
            `上次更新：${note.updated_at.slice(5, 16)}`
          ) : (
            '尚未保存'
          )}
        </span>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? '保存中...' : '保存复盘'}
        </button>
      </div>
    </div>
  );
}
