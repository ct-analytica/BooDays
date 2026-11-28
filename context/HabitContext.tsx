import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Habit, DailyRecord } from '../types';
import { getToday } from '../utils/dateUtils';
import { api } from '../utils/api';
import { readCache, writeCache } from '../utils/cache';
import { useAuth } from './AuthContext';

interface HabitCtx {
  pool: Habit[];
  todayRecord: DailyRecord | null;
  history: DailyRecord[];
  error: string | null;
  addHabit: (name: string) => Promise<void>;
  removeHabit: (id: string) => Promise<void>;
  setTodaySelected: (ids: string[]) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
}

const HabitContext = createContext<HabitCtx>({} as HabitCtx);

const upsertHistory = (history: DailyRecord[], record: DailyRecord): DailyRecord[] => {
  const idx = history.findIndex((r) => r.date === record.date);
  return idx >= 0 ? history.map((r, i) => (i === idx ? record : r)) : [record, ...history];
};

export const HabitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [pool, setPool] = useState<Habit[]>([]);
  const [history, setHistory] = useState<DailyRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const today = getToday(user?.tz || 'America/New_York');
  const todayRecord = history.find((r) => r.date === today) ?? null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      const cached = await readCache<{ habits: Habit[]; records: DailyRecord[] }>(
        user.id,
        'habits'
      );
      if (cached && !cancelled) {
        setPool(cached.habits);
        setHistory(cached.records);
      }

      try {
        const fresh = await api.getHabits();
        if (cancelled) return;
        setPool(fresh.habits);
        setHistory(fresh.records);
        await writeCache(user.id, 'habits', { habits: fresh.habits, records: fresh.records });
        setError(null);
      } catch {
        if (!cancelled && !cached) setError('Could not reach the server.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  const persistPool = useCallback(
    async (next: Habit[]) => {
      if (!user) return;
      const previous = pool;
      setPool(next);
      try {
        await api.putHabits(next);
        await writeCache(user.id, 'habits', { habits: next, records: history });
        setError(null);
      } catch (err: any) {
        setPool(previous);
        setError(err?.message ?? 'Could not save.');
      }
    },
    [user, pool, history]
  );

  const persistRecord = useCallback(
    async (record: DailyRecord) => {
      if (!user) return;
      const previous = history;
      const next = upsertHistory(history, record);
      setHistory(next);
      try {
        await api.putRecord(record);
        await writeCache(user.id, 'habits', { habits: pool, records: next });
        setError(null);
      } catch (err: any) {
        setHistory(previous);
        setError(err?.message ?? 'Could not save.');
      }
    },
    [user, history, pool]
  );

  const addHabit = useCallback(
    (name: string) => persistPool([...pool, { id: Date.now().toString(), name: name.trim() }]),
    [pool, persistPool]
  );

  const removeHabit = useCallback(
    (id: string) => persistPool(pool.filter((h) => h.id !== id)),
    [pool, persistPool]
  );

  const setTodaySelected = useCallback(
    (ids: string[]) =>
      persistRecord({
        date: today,
        selectedIds: ids,
        // Drop completions for habits that are no longer selected.
        completedIds: todayRecord?.completedIds.filter((c) => ids.includes(c)) ?? [],
      }),
    [today, todayRecord, persistRecord]
  );

  const toggleComplete = useCallback(
    (id: string) => {
      if (!todayRecord) return Promise.resolve();
      const completedIds = todayRecord.completedIds.includes(id)
        ? todayRecord.completedIds.filter((c) => c !== id)
        : [...todayRecord.completedIds, id];
      return persistRecord({ ...todayRecord, completedIds });
    },
    [todayRecord, persistRecord]
  );

  return (
    <HabitContext.Provider
      value={{
        pool,
        todayRecord,
        history,
        error,
        addHabit,
        removeHabit,
        setTodaySelected,
        toggleComplete,
      }}
    >
      {children}
    </HabitContext.Provider>
  );
};

export const useHabits = () => useContext(HabitContext);
