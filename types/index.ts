export interface Entry {
  id: string;
  time: string;
  label: string;
}

export interface Habit {
  id: string;
  name: string;
}

export interface DailyRecord {
  date: string;          // 'YYYY-MM-DD' in EST
  selectedIds: string[]; // which habits the user chose to focus on
  completedIds: string[]; // which were checked off
}

export interface CalendarEvent {
  id: string;
  date: string;          // 'YYYY-MM-DD'
  time: string | null;   // 'HH:MM', or null for an all-day event
  title: string;
  remind: number | null; // minutes before the event, or null for no reminder
}

/** One sticker per day, keyed by 'YYYY-MM-DD'. */
export type StickerMap = Record<string, string>;
