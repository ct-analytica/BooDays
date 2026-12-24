import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { CalendarEvent, StickerMap } from '../types';
import { api, CalendarPayload } from '../utils/api';
import { readCache, writeCache } from '../utils/cache';
import { useAuth } from './AuthContext';

interface CalendarCtx {
  events: CalendarEvent[];
  stickers: StickerMap;
  /** Last load or save error, surfaced so a failed save isn't silent. */
  error: string | null;

  /** Adds the event, or replaces the one with the same id. */
  saveEvent: (event: CalendarEvent) => Promise<void>;
  removeEvent: (id: string) => Promise<void>;
  /** One sticker per day; `null` peels it off. */
  setSticker: (date: string, sticker: string | null) => Promise<void>;
}

const CalendarContext = createContext<CalendarCtx>({} as CalendarCtx);

const EMPTY: CalendarPayload = { events: [], stickers: {} };

/** Swaps one event in or out. All-day events ('' sorts first) lead their day. */
const withEvent = (data: CalendarPayload, id: string, next: CalendarEvent | null): CalendarPayload => {
  const events = data.events.filter(e => e.id !== id);
  if (next) events.push(next);
  events.sort((a, b) =>
    `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`)
  );
  return { ...data, events };
};

const withSticker = (data: CalendarPayload, date: string, next: string | null): CalendarPayload => {
  const stickers = { ...data.stickers };
  if (next) stickers[date] = next;
  else delete stickers[date];
  return { ...data, stickers };
};

export const CalendarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [data, setData] = useState<CalendarPayload>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  // The ref is the latest value even between renders, so two quick taps build
  // on each other instead of both starting from the same stale state.
  const dataRef = useRef(data);
  const apply = useCallback((next: CalendarPayload) => {
    dataRef.current = next;
    setData(next);
  }, []);

  // ─── load ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      const cached = await readCache<CalendarPayload>(user.id, 'calendar');
      if (cached && !cancelled) apply(cached);

      try {
        const fresh = await api.getCalendar();
        if (cancelled) return;
        apply(fresh);
        await writeCache(user.id, 'calendar', fresh);
        setError(null);
      } catch {
        if (!cancelled && !cached) setError('Could not reach the server.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, apply]);

  // ─── save ──────────────────────────────────────────────────────────────────

  /**
   * Optimistic: the change shows immediately, and is undone if the server
   * rejects it. `undo` reverts only the item that failed, so it can't take a
   * different edit made in the meantime down with it.
   */
  const commit = useCallback(
    async (
      change: (d: CalendarPayload) => CalendarPayload,
      undo: (d: CalendarPayload) => CalendarPayload,
      send: () => Promise<unknown>
    ) => {
      if (!user) return;
      apply(change(dataRef.current));
      try {
        await send();
        await writeCache(user.id, 'calendar', dataRef.current);
        setError(null);
      } catch (err: any) {
        apply(undo(dataRef.current));
        setError(err?.status === 0 ? 'Could not reach the server.' : err?.message ?? 'Could not save.');
      }
    },
    [user, apply]
  );

  const saveEvent = useCallback((event: CalendarEvent) => {
    const before = dataRef.current.events.find(e => e.id === event.id) ?? null;
    return commit(
      d => withEvent(d, event.id, event),
      d => withEvent(d, event.id, before),
      () => api.putEvent(event)
    );
  }, [commit]);

  const removeEvent = useCallback((id: string) => {
    const before = dataRef.current.events.find(e => e.id === id) ?? null;
    return commit(
      d => withEvent(d, id, null),
      d => withEvent(d, id, before),
      () => api.deleteEvent(id)
    );
  }, [commit]);

  const setSticker = useCallback((date: string, sticker: string | null) => {
    const before = dataRef.current.stickers[date] ?? null;
    return commit(
      d => withSticker(d, date, sticker),
      d => withSticker(d, date, before),
      () => api.putSticker(date, sticker)
    );
  }, [commit]);

  return (
    <CalendarContext.Provider
      value={{ events: data.events, stickers: data.stickers, error, saveEvent, removeEvent, setSticker }}
    >
      {children}
    </CalendarContext.Provider>
  );
};

export const useCalendar = () => useContext(CalendarContext);
