import { useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload, Smartphone, Database } from 'lucide-react';
import { api, USE_LOCAL_STORAGE } from '../api';
import type { Category } from '../types';

interface CategoriesViewProps {
  categories: Category[];
  onCreate: (name: string, color: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onDataImported?: () => Promise<void>;
}

const COLOR_SWATCHES = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#ef4444',
  '#06b6d4',
  '#64748b',
];

export function CategoriesView({
  categories,
  onCreate,
  onDelete,
  onDataImported,
}: CategoriesViewProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return;
    try {
      await onCreate(name.trim(), color);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await api.exportJson();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chronoflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('已生成 JSON 全量备份文件');
      window.setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出失败');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.importJson(parsed);
      setNotice('备份已成功恢复！');
      window.setTimeout(() => setNotice(''), 3000);
      if (onDataImported) await onDataImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败，请确认是有效的 JSON 备份文件');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">分类与数据管理</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            {USE_LOCAL_STORAGE ? (
              <>
                <Smartphone className="h-3.5 w-3.5 text-indigo-500" />
                当前模式：设备本地 IndexedDB 离线存储
              </>
            ) : (
              <>
                <Database className="h-3.5 w-3.5 text-indigo-500" />
                当前模式：项目本地 SQLite 数据库
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            导出 JSON 备份
          </button>
          {USE_LOCAL_STORAGE && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 active:scale-95"
              >
                <Upload className="h-3.5 w-3.5" />
                导入恢复
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* Add Category */}
      <form
        onSubmit={handleAdd}
        className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <h3 className="text-sm font-semibold text-slate-900">新增专注分类</h3>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="分类名称（如：副业、冥想、英语）"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:border-indigo-400 focus:bg-white focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-6 w-6 rounded-full transition ${
                    color === c ? 'scale-110 ring-2 ring-slate-900 ring-offset-2' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              添加
            </button>
          </div>
        </div>
        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
      </form>

      {/* Category List */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {categories.map((c) => (
          <div
            key={c.id}
            className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center gap-2.5 truncate">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full shadow-xs"
                style={{ backgroundColor: c.color }}
              />
              <span className="truncate text-sm font-semibold text-slate-800">{c.name}</span>
            </div>
            <button
              type="button"
              onClick={() => onDelete(c.id)}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              title="归档删除分类"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
