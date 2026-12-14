import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import type { Category, TimeEntry } from '../types';
import { dateAndTimeToMs, formatTimeHHMM } from '../utils/time';
import { CategorySelect } from './CategorySelect';

interface EntryModalProps {
  open: boolean;
  date: string;
  categories: Category[];
  editingEntry: TimeEntry | null;
  presetStartHHMM?: string;
  onClose: () => void;
  onSubmit: (payload: {
    id?: number;
    title: string;
    category_id: number;
    date: string;
    start_ms: number;
    end_ms: number;
    note: string;
  }) => Promise<void>;
}

export function EntryModal({
  open,
  date,
  categories,
  editingEntry,
  presetStartHHMM,
  onClose,
  onSubmit,
}: EntryModalProps) {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [entryDate, setEntryDate] = useState(date);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingEntry) {
      setTitle(editingEntry.title);
      setCategoryId(editingEntry.category_id);
      setEntryDate(editingEntry.date);
      setStartTime(formatTimeHHMM(editingEntry.start_ms));
      setEndTime(formatTimeHHMM(editingEntry.end_ms));
      setNote(editingEntry.note || '');
    } else {
      setTitle('');
      setCategoryId(categories[0]?.id ?? 1);
      setEntryDate(date);
      const start = presetStartHHMM || '09:00';
      setStartTime(start);
      const [h, m] = start.split(':').map(Number);
      const endH = Math.min(23, h + 1);
      setEndTime(`${String(endH).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`);
      setNote('');
    }
  }, [open, editingEntry, date, categories, presetStartHHMM]);

  if (!open) return null;

  const applyQuickDuration = (minutes: number) => {
    const startMs = dateAndTimeToMs(entryDate, startTime);
    const endDate = new Date(startMs + minutes * 60 * 1000);
    setEndTime(
      `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('请填写事项名称');
      return;
    }
    const start_ms = dateAndTimeToMs(entryDate, startTime);
    const end_ms = dateAndTimeToMs(entryDate, endTime);
    if (end_ms <= start_ms) {
      setError('结束时间必须晚于开始时间');
      return;
    }
    try {
      setSubmitting(true);
      await onSubmit({
        id: editingEntry?.id,
        title: title.trim(),
        category_id: categoryId,
        date: entryDate,
        start_ms,
        end_ms,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {editingEntry ? '编辑时间记录' : '手动补录时间'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">事项名称</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：撰写周报、晨跑、复习算法"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">所属分类</label>
              <CategorySelect
                categories={categories}
                value={categoryId}
                onChange={setCategoryId}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">日期</label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">开始时间</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">结束时间</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">快捷时长：</span>
            {[15, 30, 45, 60, 90].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyQuickDuration(m)}
                className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
              >
                +{m}m
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">备注（可选）</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="记录产出或干扰因素..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-400 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? '保存中...' : '保存记录'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
