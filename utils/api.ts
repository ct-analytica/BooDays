/**
 * Thin client for the BooDays server.
 *
 * Auth rides on an httpOnly session cookie, so there is no token to manage here —
 * every request just needs to carry credentials. A 401 means the session lapsed,
 * which AuthContext turns into a bounce back to the login screen.
 */

import { Entry, Habit, DailyRecord } from '../types';
import { PaletteName } from '../constants/theme';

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
    // Offline, or the tailnet is down. Callers fall back to their local cache.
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

  getSettings: () => request<{ palette: PaletteName; tz: string }>('/settings'),

  putSettings: (palette: PaletteName) =>
    request<{ palette: PaletteName }>('/settings', {
      method: 'PUT',
      body: body({ palette }),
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

  importLocal: (payload: {
    weekday?: Entry[];
    weekend?: Entry[];
    habits?: Habit[];
    records?: DailyRecord[];
    palette?: PaletteName;
  }) => request<{ ok: true }>('/import', { method: 'POST', body: body(payload) }),
};
