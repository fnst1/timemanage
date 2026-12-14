import { Router } from 'express';
import { db } from './db.js';
import {
  callFreeLlmAssistant,
  FREE_LLM_PRESETS,
  formatLocalDate,
} from './aiService.js';

export const apiRouter = Router();

// ---------- Categories ----------
apiRouter.get('/categories', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM categories WHERE archived = 0 ORDER BY sort_order ASC, id ASC')
    .all();
  res.json(rows);
});

apiRouter.post('/categories', (req, res) => {
  const { name, color = '#3b82f6', icon = 'tag' } = req.body ?? {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: '分类名称不能为空' });
    return;
  }
  try {
    const maxOrder = db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM categories')
      .get() as { maxOrder: number };
    const result = db
      .prepare('INSERT INTO categories (name, color, icon, sort_order) VALUES (?, ?, ?, ?)')
      .run(name.trim(), color, icon, maxOrder.maxOrder + 1);
    const created = db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    res.status(409).json({ error: '分类名称已存在', detail: String(err) });
  }
});

apiRouter.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, color, icon } = req.body ?? {};
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
    | { name: string; color: string; icon: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: '分类不存在' });
    return;
  }
  try {
    db.prepare('UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ?').run(
      name ? String(name).trim() : existing.name,
      color ? String(color) : existing.color,
      icon ? String(icon) : existing.icon,
      id
    );
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.json(updated);
  } catch (err) {
    res.status(409).json({ error: '更新失败，分类名称可能重复', detail: String(err) });
  }
});

apiRouter.delete('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const activeCount = db
    .prepare('SELECT COUNT(*) as count FROM categories WHERE archived = 0')
    .get() as { count: number };
  if (activeCount.count <= 1) {
    res.status(400).json({ error: '至少需要保留一个分类' });
    return;
  }
  db.prepare('UPDATE categories SET archived = 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- Time Entries ----------
apiRouter.get('/entries', (req, res) => {
  const { date, startDate, endDate } = req.query;
  if (typeof date === 'string' && date) {
    const rows = db
      .prepare(
        `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
         FROM time_entries e
         JOIN categories c ON e.category_id = c.id
         WHERE e.date = ?
         ORDER BY e.start_ms ASC`
      )
      .all(date);
    res.json(rows);
    return;
  }

  if (typeof startDate === 'string' && typeof endDate === 'string') {
    const rows = db
      .prepare(
        `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
         FROM time_entries e
         JOIN categories c ON e.category_id = c.id
         WHERE e.date >= ? AND e.date <= ?
         ORDER BY e.start_ms ASC`
      )
      .all(startDate, endDate);
    res.json(rows);
    return;
  }

  const today = formatLocalDate(new Date());
  const rows = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
       FROM time_entries e
       JOIN categories c ON e.category_id = c.id
       WHERE e.date = ?
       ORDER BY e.start_ms ASC`
    )
    .all(today);
  res.json(rows);
});

apiRouter.post('/entries', (req, res) => {
  const { title, category_id, date, start_ms, end_ms, mode = 'manual', note = '' } = req.body ?? {};
  if (!title || !category_id || !date || !start_ms || !end_ms) {
    res.status(400).json({ error: '缺少必填字段（标题、分类、日期、起止时间）' });
    return;
  }
  const startNum = Number(start_ms);
  const endNum = Number(end_ms);
  if (endNum <= startNum) {
    res.status(400).json({ error: '结束时间必须晚于开始时间' });
    return;
  }
  const durationSec = Math.max(1, Math.round((endNum - startNum) / 1000));

  const overlaps = db
    .prepare(
      `SELECT id, title, start_ms, end_ms FROM time_entries
       WHERE date = ? AND start_ms < ? AND end_ms > ?`
    )
    .all(date, endNum, startNum);

  const result = db
    .prepare(
      `INSERT INTO time_entries (title, category_id, date, start_ms, end_ms, duration_sec, mode, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(String(title).trim(), Number(category_id), String(date), startNum, endNum, durationSec, mode, String(note));

  const created = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
       FROM time_entries e
       JOIN categories c ON e.category_id = c.id
       WHERE e.id = ?`
    )
    .get(result.lastInsertRowid);

  res.status(201).json({ entry: created, overlaps });
});

apiRouter.put('/entries/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(id) as
    | { title: string; category_id: number; date: string; start_ms: number; end_ms: number; note: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: '记录不存在' });
    return;
  }

  const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  const category_id = req.body.category_id !== undefined ? Number(req.body.category_id) : existing.category_id;
  const date = req.body.date !== undefined ? String(req.body.date) : existing.date;
  const start_ms = req.body.start_ms !== undefined ? Number(req.body.start_ms) : Number(existing.start_ms);
  const end_ms = req.body.end_ms !== undefined ? Number(req.body.end_ms) : Number(existing.end_ms);
  const note = req.body.note !== undefined ? String(req.body.note) : existing.note;

  if (end_ms <= start_ms) {
    res.status(400).json({ error: '结束时间必须晚于开始时间' });
    return;
  }
  const duration_sec = Math.max(1, Math.round((end_ms - start_ms) / 1000));

  db.prepare(
    `UPDATE time_entries
     SET title = ?, category_id = ?, date = ?, start_ms = ?, end_ms = ?, duration_sec = ?, note = ?
     WHERE id = ?`
  ).run(title, category_id, date, start_ms, end_ms, duration_sec, note, id);

  const updated = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
       FROM time_entries e
       JOIN categories c ON e.category_id = c.id
       WHERE e.id = ?`
    )
    .get(id);
  res.json(updated);
});

apiRouter.delete('/entries/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM time_entries WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- Active Timer (persisted in SQLite) ----------
apiRouter.get('/timer', (_req, res) => {
  const row = db.prepare('SELECT * FROM active_timer WHERE id = 1').get();
  res.json(row);
});

apiRouter.post('/timer/start', (req, res) => {
  const {
    title = '专注事项',
    category_id,
    mode = 'stopwatch',
    pomodoro_minutes = 25,
    note = '',
  } = req.body ?? {};
  const nowMs = Date.now();
  const fallbackCat = db
    .prepare('SELECT id FROM categories WHERE archived = 0 ORDER BY sort_order ASC LIMIT 1')
    .get() as { id: number } | undefined;

  db.prepare(
    `UPDATE active_timer
     SET is_running = 1, is_paused = 0, title = ?, category_id = ?, mode = ?,
         pomodoro_minutes = ?, started_at_ms = ?, accumulated_sec = 0, note = ?
     WHERE id = 1`
  ).run(
    String(title).trim() || '专注事项',
    Number(category_id || fallbackCat?.id || 1),
    mode === 'pomodoro' ? 'pomodoro' : 'stopwatch',
    Number(pomodoro_minutes) || 25,
    nowMs,
    String(note)
  );
  res.json(db.prepare('SELECT * FROM active_timer WHERE id = 1').get());
});

apiRouter.post('/timer/pause', (_req, res) => {
  const timer = db.prepare('SELECT * FROM active_timer WHERE id = 1').get() as {
    is_running: number;
    is_paused: number;
    started_at_ms: number | null;
    accumulated_sec: number;
  };
  if (!timer.is_running) {
    res.json(timer);
    return;
  }
  const nowMs = Date.now();
  if (!timer.is_paused && timer.started_at_ms) {
    const extra = Math.max(0, Math.floor((nowMs - timer.started_at_ms) / 1000));
    db.prepare(
      `UPDATE active_timer SET is_paused = 1, accumulated_sec = ?, started_at_ms = NULL WHERE id = 1`
    ).run(timer.accumulated_sec + extra);
  } else {
    db.prepare(
      `UPDATE active_timer SET is_paused = 0, started_at_ms = ? WHERE id = 1`
    ).run(nowMs);
  }
  res.json(db.prepare('SELECT * FROM active_timer WHERE id = 1').get());
});

apiRouter.put('/timer', (req, res) => {
  const { title, category_id, note } = req.body ?? {};
  const timer = db.prepare('SELECT * FROM active_timer WHERE id = 1').get() as {
    title: string;
    category_id: number;
    note: string;
  };
  db.prepare(
    `UPDATE active_timer SET title = ?, category_id = ?, note = ? WHERE id = 1`
  ).run(
    title !== undefined ? String(title) : timer.title,
    category_id !== undefined ? Number(category_id) : timer.category_id,
    note !== undefined ? String(note) : timer.note
  );
  res.json(db.prepare('SELECT * FROM active_timer WHERE id = 1').get());
});

apiRouter.post('/timer/stop', (req, res) => {
  const { discard = false } = req.body ?? {};
  const timer = db.prepare('SELECT * FROM active_timer WHERE id = 1').get() as {
    is_running: number;
    is_paused: number;
    title: string;
    category_id: number;
    mode: string;
    started_at_ms: number | null;
    accumulated_sec: number;
    note: string;
  };

  if (!timer.is_running) {
    res.json({ saved: null, timer });
    return;
  }

  const nowMs = Date.now();
  const extra =
    !timer.is_paused && timer.started_at_ms
      ? Math.max(0, Math.floor((nowMs - timer.started_at_ms) / 1000))
      : 0;
  const totalSec = timer.accumulated_sec + extra;

  let savedEntry = null;
  if (!discard && totalSec >= 5) {
    const endMs = nowMs;
    const startMs = endMs - totalSec * 1000;
    const dateStr = formatLocalDate(new Date(startMs));
    const result = db
      .prepare(
        `INSERT INTO time_entries (title, category_id, date, start_ms, end_ms, duration_sec, mode, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        timer.title.trim() || '专注事项',
        timer.category_id || 1,
        dateStr,
        startMs,
        endMs,
        totalSec,
        timer.mode,
        timer.note
      );
    savedEntry = db
      .prepare(
        `SELECT e.*, c.name as category_name, c.color as category_color, c.icon as category_icon
         FROM time_entries e
         JOIN categories c ON e.category_id = c.id
         WHERE e.id = ?`
      )
      .get(result.lastInsertRowid);
  }

  db.prepare(
    `UPDATE active_timer
     SET is_running = 0, is_paused = 0, started_at_ms = NULL, accumulated_sec = 0, note = ''
     WHERE id = 1`
  ).run();

  const updatedTimer = db.prepare('SELECT * FROM active_timer WHERE id = 1').get();
  res.json({ saved: savedEntry, timer: updatedTimer, discardedTooShort: !discard && totalSec < 5 });
});

// ---------- Daily Notes ----------
apiRouter.get('/notes/:date', (req, res) => {
  const { date } = req.params;
  const row = db.prepare('SELECT * FROM daily_notes WHERE date = ?').get(date);
  res.json(row ?? { date, content: '', mood: 'good', updated_at: null });
});

apiRouter.put('/notes/:date', (req, res) => {
  const { date } = req.params;
  const { content = '', mood = 'good' } = req.body ?? {};
  db.prepare(
    `INSERT INTO daily_notes (date, content, mood, updated_at)
     VALUES (?, ?, ?, datetime('now', 'localtime'))
     ON CONFLICT(date) DO UPDATE SET
       content = excluded.content,
       mood = excluded.mood,
       updated_at = datetime('now', 'localtime')`
  ).run(date, String(content), String(mood));
  const row = db.prepare('SELECT * FROM daily_notes WHERE date = ?').get(date);
  res.json(row);
});

apiRouter.get('/notes', (_req, res) => {
  const rows = db
    .prepare("SELECT * FROM daily_notes WHERE TRIM(content) != '' ORDER BY date DESC LIMIT 30")
    .all();
  res.json(rows);
});

// ---------- Statistics ----------
apiRouter.get('/stats', (req, res) => {
  const range = String(req.query.range || 'week'); // 'day' | 'week' | 'month'
  const baseDateStr = String(req.query.date || formatLocalDate(new Date()));
  const baseDate = new Date(`${baseDateStr}T00:00:00`);

  let startDate = new Date(baseDate);
  let endDate = new Date(baseDate);

  if (range === 'week') {
    startDate.setDate(baseDate.getDate() - 6);
  } else if (range === 'month') {
    startDate.setDate(baseDate.getDate() - 29);
  }

  const startStr = formatLocalDate(startDate);
  const endStr = formatLocalDate(endDate);

  const entries = db
    .prepare(
      `SELECT e.*, c.name as category_name, c.color as category_color
       FROM time_entries e
       JOIN categories c ON e.category_id = c.id
       WHERE e.date >= ? AND e.date <= ?
       ORDER BY e.start_ms ASC`
    )
    .all(startStr, endStr) as unknown as Array<{
    date: string;
    duration_sec: number;
    category_id: number;
    category_name: string;
    category_color: string;
    mode: string;
    start_ms: number;
  }>;

  const totalSec = entries.reduce((sum, e) => sum + e.duration_sec, 0);
  const pomodoroCount = entries.filter((e) => e.mode === 'pomodoro').length;

  // By Category
  const catMap = new Map<
    number,
    { id: number; name: string; color: string; seconds: number; count: number }
  >();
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

  // Daily trend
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

  // Hourly distribution (0..23)
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    minutes: 0,
  }));
  for (const e of entries) {
    const h = new Date(e.start_ms).getHours();
    hourly[h].minutes += Math.round(e.duration_sec / 60);
  }

  res.json({
    range,
    startDate: startStr,
    endDate: endStr,
    totalSeconds: totalSec,
    entriesCount: entries.length,
    pomodoroCount,
    avgDailySeconds: dailyTrend.length > 0 ? Math.round(totalSec / dailyTrend.length) : 0,
    byCategory,
    dailyTrend,
    hourly,
  });
});

// ---------- AI Assistant ----------
apiRouter.get('/ai/settings', (_req, res) => {
  const row = db
    .prepare('SELECT provider, base_url, api_key, model, updated_at FROM ai_settings WHERE id = 1')
    .get() as {
    provider: string;
    base_url: string;
    api_key: string;
    model: string;
    updated_at: string;
  };
  res.json({
    ...row,
    has_api_key: Boolean(row.api_key && row.api_key.trim().length > 0),
    masked_api_key:
      row.api_key && row.api_key.length > 8
        ? `${row.api_key.slice(0, 4)}••••${row.api_key.slice(-4)}`
        : row.api_key
          ? '••••'
          : '',
    presets: FREE_LLM_PRESETS,
  });
});

apiRouter.put('/ai/settings', (req, res) => {
  const { provider, base_url, api_key, model } = req.body ?? {};
  const existing = db
    .prepare('SELECT provider, base_url, api_key, model FROM ai_settings WHERE id = 1')
    .get() as { provider: string; base_url: string; api_key: string; model: string };

  const nextKey = api_key !== undefined ? String(api_key).trim() : existing.api_key;
  db.prepare(
    `UPDATE ai_settings
     SET provider = ?, base_url = ?, api_key = ?, model = ?, updated_at = datetime('now', 'localtime')
     WHERE id = 1`
  ).run(
    provider ?? existing.provider,
    base_url ?? existing.base_url,
    nextKey,
    model ?? existing.model
  );

  res.json({ ok: true });
});

apiRouter.get('/ai/messages', (_req, res) => {
  const rows = db.prepare('SELECT * FROM ai_messages ORDER BY id ASC LIMIT 50').all();
  res.json(rows);
});

apiRouter.delete('/ai/messages', (_req, res) => {
  db.prepare('DELETE FROM ai_messages').run();
  res.json({ ok: true });
});

apiRouter.post('/ai/chat', async (req, res) => {
  const { message, days = 7 } = req.body ?? {};
  const userText = String(message || '').trim();
  if (!userText) {
    res.status(400).json({ error: '请输入问题内容' });
    return;
  }

  const history = db
    .prepare('SELECT role, content FROM ai_messages ORDER BY id ASC LIMIT 20')
    .all() as unknown as Array<{ role: string; content: string }>;

  db.prepare('INSERT INTO ai_messages (role, content) VALUES (?, ?)').run('user', userText);

  const result = await callFreeLlmAssistant(userText, history, Number(days) || 7);

  const inserted = db
    .prepare('INSERT INTO ai_messages (role, content) VALUES (?, ?)')
    .run('assistant', result.reply);

  const assistantMsg = db
    .prepare('SELECT * FROM ai_messages WHERE id = ?')
    .get(inserted.lastInsertRowid);

  res.json({
    message: assistantMsg,
    usedLlm: result.usedLlm,
    provider: result.provider,
    model: result.model,
    warning: result.warning,
  });
});

// ---------- Data Export (JSON / CSV) ----------
apiRouter.get('/export/json', (_req, res) => {
  const categories = db.prepare('SELECT * FROM categories').all();
  const entries = db.prepare('SELECT * FROM time_entries ORDER BY start_ms ASC').all();
  const notes = db.prepare('SELECT * FROM daily_notes ORDER BY date ASC').all();
  res.json({
    exportedAt: new Date().toISOString(),
    categories,
    entries,
    notes,
  });
});
