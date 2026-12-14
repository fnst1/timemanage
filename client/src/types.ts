export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  sort_order: number;
  archived: number;
}

export interface TimeEntry {
  id: number;
  title: string;
  category_id: number;
  category_name: string;
  category_color: string;
  category_icon: string;
  date: string;
  start_ms: number;
  end_ms: number;
  duration_sec: number;
  mode: 'stopwatch' | 'pomodoro' | 'manual';
  note: string;
}

export interface ActiveTimer {
  id: number;
  is_running: number;
  is_paused: number;
  title: string;
  category_id: number;
  mode: 'stopwatch' | 'pomodoro';
  pomodoro_minutes: number;
  started_at_ms: number | null;
  accumulated_sec: number;
  note: string;
}

export interface DailyNote {
  date: string;
  content: string;
  mood: 'great' | 'good' | 'neutral' | 'tired' | 'distracted';
  updated_at: string | null;
}

export interface StatsResponse {
  range: string;
  startDate: string;
  endDate: string;
  totalSeconds: number;
  entriesCount: number;
  pomodoroCount: number;
  avgDailySeconds: number;
  byCategory: Array<{
    id: number;
    name: string;
    color: string;
    seconds: number;
    count: number;
  }>;
  dailyTrend: Array<{
    date: string;
    label: string;
    minutes: number;
    hours: number;
  }>;
  hourly: Array<{
    hour: number;
    label: string;
    minutes: number;
  }>;
}

export interface PresetProvider {
  id: string;
  name: string;
  base_url: string;
  default_model: string;
  free_tier_hint: string;
}

export interface AiSettingsResponse {
  provider: string;
  base_url: string;
  model: string;
  has_api_key: boolean;
  masked_api_key: string;
  presets: PresetProvider[];
}

export interface AiMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}
