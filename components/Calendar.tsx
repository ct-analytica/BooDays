import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useCalendar } from '../context/CalendarContext';
import { useTz } from '../context/AuthContext';
import { ColorScheme, PIXEL_FONT, BODY_FONT } from '../constants/theme';
import { CalendarEvent } from '../types';
import { getToday } from '../utils/dateUtils';
import { confirmDestructive } from '../utils/confirm';
import { monthGrid } from '../shared/calendar.js';
import { sabbatsForYear } from '../shared/sabbats.js';
import { getSticker } from '../shared/stickers.js';
import { Sticker } from './Sticker';
import { EventModal, StickerModal } from './CalendarModals';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY',
  'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

const createStyles = (c: ColorScheme) =>
  StyleSheet.create({
    title: { fontFamily: PIXEL_FONT, fontSize: 9, color: c.purplePale, letterSpacing: 3, textAlign: 'center', marginBottom: 12 },
    // month header
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    navBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    navText: { fontFamily: BODY_FONT, fontSize: 18, color: c.purplePale },
    month: { fontFamily: BODY_FONT, fontSize: 16, color: c.white },
    // grid
    week: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', fontFamily: BODY_FONT, fontSize: 11, color: c.textMuted, marginBottom: 4 },
    cell: { flex: 1, minHeight: 58, borderWidth: 2, borderColor: c.bgCardLight, margin: 1, alignItems: 'center' },
    blank: { borderColor: 'transparent' },
    sabbat: { borderColor: c.gold },
    selected: { borderColor: c.white, backgroundColor: c.bgCardLight },
    cellTop: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', paddingRight: 3 },
    day: { fontFamily: BODY_FONT, fontSize: 12, color: c.text, paddingHorizontal: 3, paddingVertical: 1 },
    dayToday: { backgroundColor: c.purple, color: c.white },
    eventDot: { width: 6, height: 6, backgroundColor: c.teal },
    sticker: { flex: 1, justifyContent: 'center' },
    // selected day
    panel: { marginTop: 12, paddingHorizontal: 8 },
    panelDate: { fontFamily: BODY_FONT, fontSize: 14, color: c.gold, marginBottom: 6 },
    sabbatRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.bg, borderWidth: 2, borderColor: c.gold, padding: 8, marginBottom: 6 },
    sabbatText: { flex: 1 },
    sabbatName: { fontFamily: BODY_FONT, fontSize: 14, color: c.gold },
    sabbatBlurb: { fontFamily: BODY_FONT, fontSize: 12, color: c.text },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.bgCardLight },
    rowTime: { fontFamily: BODY_FONT, fontSize: 13, color: c.pink, width: 50 },
    rowTitle: { fontFamily: BODY_FONT, fontSize: 12, color: c.text, flex: 1, marginHorizontal: 8 },
    rowBell: { fontFamily: BODY_FONT, fontSize: 11, color: c.textMuted, marginRight: 8 },
    rowBtn: { padding: 6 },
    editText: { fontSize: 14, color: c.purpleLight },
    deleteText: { fontSize: 14, color: c.pink },
    empty: { fontFamily: BODY_FONT, fontSize: 12, color: c.textMuted, paddingVertical: 8 },
    error: { fontFamily: BODY_FONT, fontSize: 12, color: c.pinkLight, paddingVertical: 8 },
    btns: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 12 },
    btn: { paddingHorizontal: 14, paddingVertical: 10, borderWidth: 2, borderColor: c.teal, backgroundColor: c.bgCard },
    btnText: { fontFamily: BODY_FONT, fontSize: 13, color: c.teal },
    btnSticker: { borderColor: c.gold },
    btnStickerText: { color: c.gold },
  });

const longDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric',
  });
};

export const Calendar: React.FC = () => {
  const { colors } = useTheme();
  const { events, stickers, error, saveEvent, removeEvent, setSticker } = useCalendar();
  const tz = useTz();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [today, setToday] = useState(() => getToday(tz));
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState(() => {
    const [year, month] = today.split('-').map(Number);
    return { year, month };
  });
  /** null = closed, 'new' = adding, otherwise the event being edited. */
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);

  // An installed app stays open for days, so "today" has to move by itself.
  useEffect(() => {
    setToday(getToday(tz));
    const id = setInterval(() => setToday(getToday(tz)), 30_000);
    return () => clearInterval(id);
  }, [tz]);

  const weeks = useMemo(() => monthGrid(view.year, view.month), [view]);
  const sabbats = useMemo(
    () => new Map(sabbatsForYear(view.year, tz).map(s => [s.date, s])),
    [view.year, tz]
  );
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach(e => map.set(e.date, [...(map.get(e.date) ?? []), e]));
    return map;
  }, [events]);

  /** Selects a day and turns to its month, so the panel always matches the grid. */
  const goTo = (date: string) => {
    const [year, month] = date.split('-').map(Number);
    setView({ year, month });
    setSelected(date);
  };

  const turnPage = (step: 1 | -1) => {
    const index = view.year * 12 + (view.month - 1) + step;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    goTo(today.startsWith(prefix) ? today : `${prefix}-01`);
  };

  const dayEvents = eventsByDate.get(selected) ?? [];
  const sabbat = sabbats.get(selected);

  const describe = (date: string) => {
    const count = eventsByDate.get(date)?.length ?? 0;
    const placed = stickers[date] && getSticker(stickers[date]);
    return [
      longDate(date),
      date === today && 'today',
      sabbats.get(date)?.name,
      count > 0 && `${count} event${count === 1 ? '' : 's'}`,
      placed && `${placed.label} sticker`,
    ].filter(Boolean).join(', ');
  };

  return (
    <View>
      <Text style={styles.title}>CALENDAR</Text>

      <View style={styles.header}>
        <TouchableOpacity style={styles.navBtn} onPress={() => turnPage(-1)} accessibilityRole="button" accessibilityLabel="Previous month">
          <Text style={styles.navText}>◀</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => goTo(today)} accessibilityRole="button" accessibilityHint="Goes back to today">
          <Text style={styles.month}>{MONTHS[view.month - 1]} {view.year}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navBtn} onPress={() => turnPage(1)} accessibilityRole="button" accessibilityLabel="Next month">
          <Text style={styles.navText}>▶</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map(d => <Text key={d} style={styles.weekday}>{d}</Text>)}
      </View>

      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((date, i) => {
            if (!date) return <View key={i} style={[styles.cell, styles.blank]} />;
            // A placed sticker wins; a bare sabbat shows its own symbol.
            const art = stickers[date] ?? sabbats.get(date)?.sticker;
            return (
              <TouchableOpacity
                key={date}
                style={[styles.cell, sabbats.has(date) && styles.sabbat, date === selected && styles.selected]}
                onPress={() => setSelected(date)}
                accessibilityRole="button"
                accessibilityLabel={describe(date)}
              >
                <View style={styles.cellTop}>
                  <Text style={[styles.day, date === today && styles.dayToday]}>{Number(date.slice(8))}</Text>
                  {eventsByDate.has(date) && <View style={styles.eventDot} />}
                </View>
                {art && <View style={styles.sticker}><Sticker id={art} /></View>}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      <View style={styles.panel}>
        <Text style={styles.panelDate}>{longDate(selected)}</Text>

        {sabbat && (
          <View style={styles.sabbatRow}>
            <Sticker id={sabbat.sticker} />
            <View style={styles.sabbatText}>
              <Text style={styles.sabbatName}>
                {sabbat.name}{sabbat.event && ` · ${sabbat.event} at ${sabbat.time}`}
              </Text>
              <Text style={styles.sabbatBlurb}>{sabbat.blurb}</Text>
            </View>
          </View>
        )}

        {dayEvents.map(e => (
          <View key={e.id} style={styles.row}>
            <Text style={styles.rowTime}>{e.time ?? 'all day'}</Text>
            <Text style={styles.rowTitle} numberOfLines={2}>{e.title}</Text>
            {e.remind !== null && <Text style={styles.rowBell}>reminder on</Text>}
            <TouchableOpacity style={styles.rowBtn} onPress={() => setEditing(e)} accessibilityRole="button" accessibilityLabel={`Edit ${e.title}`}>
              <Text style={styles.editText}>✎</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.rowBtn}
              onPress={() => confirmDestructive('Delete?', `Remove "${e.title}"?`, () => removeEvent(e.id))}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${e.title}`}
            >
              <Text style={styles.deleteText}>✕</Text>
            </TouchableOpacity>
          </View>
        ))}

        {dayEvents.length === 0 && <Text style={styles.empty}>Nothing planned.</Text>}
        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.btns}>
          <TouchableOpacity style={styles.btn} onPress={() => setEditing('new')}>
            <Text style={styles.btnText}>+ ADD EVENT</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.btn, styles.btnSticker]} onPress={() => setStickerOpen(true)}>
            <Text style={[styles.btnText, styles.btnStickerText]}>STICKER</Text>
          </TouchableOpacity>
        </View>
      </View>

      {editing && (
        <EventModal
          event={editing === 'new' ? null : editing}
          date={selected}
          onClose={() => setEditing(null)}
          onSave={event => {
            void saveEvent(event);
            setEditing(null);
            goTo(event.date);
          }}
        />
      )}
      {stickerOpen && (
        <StickerModal
          current={stickers[selected] ?? null}
          onClose={() => setStickerOpen(false)}
          onPick={sticker => {
            void setSticker(selected, sticker);
            setStickerOpen(false);
          }}
        />
      )}
    </View>
  );
};
