import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { Entry } from '../types';
import { isWeekend } from '../utils/dateUtils';
import { api } from '../utils/api';
import { readCache, writeCache } from '../utils/cache';
import { useAuth } from './AuthContext';
import { getPushState, subscribe, unsubscribe, PushState } from '../utils/push';

interface ScheduleCtx {
  weekdayEntries: Entry[];
  weekendEntries: Entry[];
  todayEntries: Entry[];
  isWeekend: boolean;
  loading: boolean;
  /** Last write error, surfaced so a failed save isn't silent. */
  error: string | null;

  pushState: PushState;
  pushDevices: number;
  enablePush: () => Promise<void>;
  disablePush: () => Promise<void>;
  sendTestPush: () => Promise<string>;

  saveWeekday: (entries: Entry[]) => Promise<void>;
  saveWeekend: (entries: Entry[]) => Promise<void>;
}

const ScheduleContext = createContext<ScheduleCtx>({} as ScheduleCtx);

export const ScheduleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [weekdayEntries, setWeekday] = useState<Entry[]>([]);
  const [weekendEntries, setWeekend] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pushState, setPushState] = useState<PushState>('default');
  const [pushDevices, setPushDevices] = useState(0);

  const weekend = isWeekend(user?.tz || 'America/New_York');
  const todayEntries = weekend ? weekendEntries : weekdayEntries;

  const weRef = useRef(weekendEntries);
  const wdRef = useRef(weekdayEntries);
  wdRef.current = weekdayEntries;
  weRef.current = weekendEntries;

  // ─── load ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      // Paint from cache first so there's no empty flash on a slow link.
      const cached = await readCache<{ weekday: Entry[]; weekend: Entry[] }>(user.id, 'schedule');
      if (cached && !cancelled) {
        setWeekday(cached.weekday);
        setWeekend(cached.weekend);
      }

      try {
        const fresh = await api.getSchedule();
        if (cancelled) return;
        setWeekday(fresh.weekday);
        setWeekend(fresh.weekend);
        await writeCache(user.id, 'schedule', fresh);
        setError(null);
      } catch {
        if (!cancelled && !cached) setError('Could not reach the server.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // ─── push status ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    setPushState(getPushState());
    api
      .pushStatus()
      .then(({ devices }) => setPushDevices(devices))
      .catch(() => {});
  }, [user]);

  const enablePush = useCallback(async () => {
    const result = await subscribe();
    setPushState(getPushState());
    if (!result.ok) {
      setError(
        result.reason === 'needs-install'
          ? 'Add BOO DAYS to your home screen first, then open it from there.'
          : result.reason === 'server-missing-vapid'
            ? 'Server has no VAPID keys configured.'
            : 'Notifications were not allowed.'
      );
      return;
    }
    setError(null);
    const { devices } = await api.pushStatus().catch(() => ({ devices: 0, configured: true }));
    setPushDevices(devices);
  }, []);

  const disablePush = useCallback(async () => {
    await unsubscribe();
    setPushState(getPushState());
    const { devices } = await api.pushStatus().catch(() => ({ devices: 0, configured: true }));
    setPushDevices(devices);
  }, []);

  const sendTestPush = useCallback(async (): Promise<string> => {
    try {
      const { sent, failed } = await api.pushTest();
      if (sent > 0) return `Sent to ${sent} device${sent === 1 ? '' : 's'}.`;
      return failed > 0 ? 'Send failed — check the server log.' : 'No devices registered yet.';
    } catch (err: any) {
      if (err?.code === 'no_subscriptions') return 'This device is not registered yet.';
      if (err?.code === 'push_not_configured') return 'Server has no VAPID keys.';
      return 'Could not reach the server.';
    }
  }, []);

  // ─── save ──────────────────────────────────────────────────────────────────

  /**
   * Optimistic: the list updates immediately, then reverts if the server rejects
   * it. Without the revert a bad time string would appear saved but never fire.
   */
  const save = useCallback(
    async (dayType: 'weekday' | 'weekend', entries: Entry[]) => {
      if (!user) return;
      const setLocal = dayType === 'weekday' ? setWeekday : setWeekend;
      const previous = dayType === 'weekday' ? wdRef.current : weRef.current;

      setLocal(entries);
      try {
        const fresh = await api.putSchedule(dayType, entries);
        setWeekday(fresh.weekday);
        setWeekend(fresh.weekend);
        await writeCache(user.id, 'schedule', fresh);
        setError(null);
      } catch (err: any) {
        setLocal(previous);
        setError(err?.message ?? 'Could not save.');
      }
    },
    [user]
  );

  const saveWeekday = useCallback((entries: Entry[]) => save('weekday', entries), [save]);
  const saveWeekend = useCallback((entries: Entry[]) => save('weekend', entries), [save]);

  return (
    <ScheduleContext.Provider
      value={{
        weekdayEntries,
        weekendEntries,
        todayEntries,
        isWeekend: weekend,
        loading,
        error,
        pushState,
        pushDevices,
        enablePush,
        disablePush,
        sendTestPush,
        saveWeekday,
        saveWeekend,
      }}
    >
      {children}
    </ScheduleContext.Provider>
  );
};

export const useSchedule = () => useContext(ScheduleContext);
