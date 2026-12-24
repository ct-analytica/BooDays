import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useSchedule } from '../context/ScheduleContext';
import { useCalendar } from '../context/CalendarContext';
import { CalendarEvent } from '../types';
import { ColorScheme, PIXEL_FONT, BODY_FONT } from '../constants/theme';
import { getMinutesOfDay, getToday, normalizeHHMM } from '../utils/dateUtils';
import { useTz } from '../context/AuthContext';

const getUpNext = (
  entries: { time: string; label: string }[],
  events: CalendarEvent[],
  tz: string
) => {
  const nowMins = getMinutesOfDay(tz);
  const today = getToday(tz);
  // Today's calendar events count too, or this would say "all done" with a
  // dentist appointment still to come. All-day events have no time to count to.
  const dated = events.flatMap(e =>
    e.date === today && e.time ? [{ time: e.time, label: e.title }] : []
  );
  const sorted = [...entries, ...dated]
    .map(e => {
      // Times are canonicalised server-side on save, but normalise defensively
      // so a stray '7:30' sorts correctly rather than silently becoming NaN.
      const hhmm = normalizeHHMM(e.time);
      if (!hhmm) return null;
      const [h, m] = hhmm.split(':').map(Number);
      return { label: e.label, mins: h * 60 + m };
    })
    .filter((e): e is { label: string; mins: number } => e !== null)
    .filter(e => e.mins > nowMins)
    .sort((a, b) => a.mins - b.mins);

  if (!sorted.length) return null;
  const away = sorted[0].mins - nowMins;
  return { label: sorted[0].label, away };
};

const fmtCountdown = (mins: number): string => {
  if (mins < 1) return 'now!';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const createStyles = (c: ColorScheme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.bgCard,
      borderWidth: 2,
      borderColor: c.borderAccent,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 10,
    },
    arrow: { fontFamily: BODY_FONT, fontSize: 13, color: c.gold },
    label: { fontFamily: BODY_FONT, fontSize: 12, color: c.text, flex: 1 },
    time: { fontFamily: BODY_FONT, fontSize: 13, color: c.gold },
    done: { fontFamily: BODY_FONT, fontSize: 12, color: c.teal, textAlign: 'center', paddingVertical: 6 },
  });

export const UpNext: React.FC = () => {
  const { colors } = useTheme();
  const { todayEntries } = useSchedule();
  const { events } = useCalendar();
  const tz = useTz();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [info, setInfo] = useState(() => getUpNext(todayEntries, events, tz));

  useEffect(() => {
    setInfo(getUpNext(todayEntries, events, tz));
    const id = setInterval(() => setInfo(getUpNext(todayEntries, events, tz)), 30_000);
    return () => clearInterval(id);
  }, [todayEntries, events, tz]);

  if (!info) {
    return <Text style={styles.done}>✦ ALL DONE FOR TODAY ✦</Text>;
  }

  return (
    <View style={styles.row}>
      <Text style={styles.arrow}>▶</Text>
      <Text style={styles.label} numberOfLines={1}>{info.label}</Text>
      <Text style={styles.time}>in {fmtCountdown(info.away)}</Text>
    </View>
  );
};
