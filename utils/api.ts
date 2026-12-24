/**
 * Thin client for the BooDays server.
 *
 * Auth rides on an httpOnly session cookie, so there is no token to manage here —
 * every request just needs to carry credentials. A 401 means the session lapsed,
 * which AuthContext turns into a bounce back to the login screen.
 */

import { Entry, Habit, DailyRecord, CalendarEvent, StickerMap } from '../types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    // Offline, or the VPN is down. Callers fall back to their local cache.
    throw new ApiError(0, 'network_unreachable');
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const body = text ? safeJson(text) : null;

  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `http_${res.status}`, body?.error);
  }
  return body as T;
};

const safeJson = (text: string): any => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const body = (data: unknown) => JSON.stringify(data);

// ─── types ───────────────────────────────────────────────────────────────────

export interface User {
  id: number;
  username: string;
  tz: string;
  is_admin: number;
}

export interface SchedulePayload {
  weekday: Entry[];
  weekend: Entry[];
}

export interface CalendarPayload {
  events: CalendarEvent[];
  stickers: StickerMap;
}

// ─── auth ────────────────────────────────────────────────────────────────────

export const api = {
  me: () => request<{ user: User | null; registrationOpen: boolean }>('/auth/me'),

  login: (username: string, password: string) =>
    request<{ user: User }>('/auth/login', {
      method: 'POST',
      body: body({ username, password }),
    }),

  register: (username: string, password: string, code: string, tz?: string) =>
    request<{ user: User }>('/auth/register', {
      method: 'POST',
      body: body({ username, password, code, tz }),
    }),

  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),

  // ─── data ──────────────────────────────────────────────────────────────────

  getSchedule: () => request<SchedulePayload>('/schedule'),

  putSchedule: (dayType: 'weekday' | 'weekend', entries: Entry[]) =>
    request<SchedulePayload>('/schedule', {
      method: 'PUT',
      body: body({ dayType, entries }),
    }),

  getHabits: () =>
    request<{ habits: Habit[]; records: DailyRecord[]; today: string }>('/habits'),

  putHabits: (habits: Habit[]) =>
    request<{ habits: Habit[] }>('/habits', { method: 'PUT', body: body({ habits }) }),

  putRecord: (record: DailyRecord) =>
    request<{ records: DailyRecord[] }>('/records', {
      method: 'PUT',
      body: body({ record }),
    }),

  getCalendar: () => request<CalendarPayload>('/calendar'),

  putEvent: (event: CalendarEvent) =>
    request<{ event: CalendarEvent }>(`/calendar/events/${encodeURIComponent(event.id)}`, {
      method: 'PUT',
      body: body({ event }),
    }),

  deleteEvent: (id: string) =>
    request<{ ok: true }>(`/calendar/events/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /** `null` removes the day's sticker. */
  putSticker: (date: string, sticker: string | null) =>
    request<{ date: string; sticker: string | null }>(`/calendar/stickers/${date}`, {
      method: 'PUT',
      body: body({ sticker }),
    }),

  // ─── push ──────────────────────────────────────────────────────────────────

  pushKey: () => request<{ key: string | null; configured: boolean }>('/push/key'),

  pushStatus: () => request<{ configured: boolean; devices: number }>('/push/status'),

  pushSubscribe: (subscription: unknown) =>
    request<{ devices: number }>('/push/subscribe', {
      method: 'POST',
      body: body({ subscription }),
    }),

  pushUnsubscribe: (endpoint: string) =>
    request<{ devices: number }>('/push/subscribe', {
      method: 'DELETE',
      body: body({ endpoint }),
    }),

  pushTest: () =>
    request<{ sent: number; failed: number; pruned: number }>('/push/test', {
      method: 'POST',
    }),
};
