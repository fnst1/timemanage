import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { Clock, Flame, ListChecks, TrendingUp } from 'lucide-react';
import { api } from '../api';
import type { StatsResponse } from '../types';
import { formatDurationHuman } from '../utils/time';

interface AnalyticsViewProps {
  selectedDate: string;
}

export function AnalyticsView({ selectedDate }: AnalyticsViewProps) {
  const [range, setRange] = useState<'day' | 'week' | 'month'>('week');
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getStats(range, selectedDate)
      .then((res) => {
        if (active) setStats(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, selectedDate]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">统计分析</h2>
          <p className="text-xs text-slate-500">
            {stats ? `统计区间：${stats.startDate} 至 ${stats.endDate}` : '加载中...'}
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: 'day', label: '当日' },
            { id: 'week', label: '近 7 天' },
            { id: 'month', label: '近 30 天' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id as 'day' | 'week' | 'month')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                range === item.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading || !stats ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-400">
          正在汇总统计数据...
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Clock className="h-4 w-4 text-indigo-500" />
                总记录时长
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {formatDurationHuman(stats.totalSeconds)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                日均投入
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {formatDurationHuman(stats.avgDailySeconds)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ListChecks className="h-4 w-4 text-sky-500" />
                记录条数
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{stats.entriesCount} 条</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Flame className="h-4 w-4 text-rose-500" />
                完成番茄钟
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{stats.pomodoroCount} 个</div>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Category Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-900">各分类耗时占比</h3>
              {stats.byCategory.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">当前区间暂无记录</div>
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-2">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.byCategory}
                          dataKey="seconds"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {stats.byCategory.map((c) => (
                            <Cell key={c.id} fill={c.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: number) => [formatDurationHuman(val), '耗时']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-3">
                    {stats.byCategory.map((c) => {
                      const pct =
                        stats.totalSeconds > 0
                          ? Math.round((c.seconds / stats.totalSeconds) * 100)
                          : 0;
                      return (
                        <div key={c.id}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-slate-700">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: c.color }}
                              />
                              {c.name}
                            </span>
                            <span className="text-slate-500">
                              {formatDurationHuman(c.seconds)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: c.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Daily Trend */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-900">每日投入趋势（分钟）</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(val: number) => [`${val} 分钟`, '投入时长']}
                    />
                    <Bar dataKey="minutes" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Hourly Focus Distribution */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="mb-1 text-sm font-semibold text-slate-900">24 小时专注时段分布</h3>
            <p className="mb-4 text-xs text-slate-400">
              观察自己精力最集中的黄金时段，合理安排高难度任务
            </p>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.hourly}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} interval={2} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(val: number) => [`${val} 分钟`, '累计专注']} />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    stroke="#0ea5e9"
                    fill="#bae6fd"
                    fillOpacity={0.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
