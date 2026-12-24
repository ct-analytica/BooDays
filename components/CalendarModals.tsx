import React, { useMemo, useState } from 'react';
import {
  View, Text, TouchableOpacity, Modal, TextInput,
  ScrollView, StyleSheet, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useSchedule } from '../context/ScheduleContext';
import { useTz } from '../context/AuthContext';
import { ColorScheme, PIXEL_FONT, BODY_FONT } from '../constants/theme';
import { CalendarEvent } from '../types';
import { localDate, localHHMM, normalizeHHMM } from '../utils/dateUtils';
import { ALL_DAY_REMINDER_TIME, isValidDate, reminderMoment } from '../shared/calendar.js';
import { STICKERS } from '../shared/stickers.js';
import { Sticker } from './Sticker';

const createStyles = (c: ColorScheme) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,0,21,0.85)' },
    box: { backgroundColor: c.bgCard, borderTopWidth: 3, borderLeftWidth: 3, borderRightWidth: 3, borderColor: c.border, padding: 20, paddingBottom: 36 },
    // Goes on the element that scrolls, or the box is cut short of its buttons.
    capped: { flexGrow: 0, maxHeight: '90%' },
    title: { fontFamily: PIXEL_FONT, fontSize: 9, color: c.white, marginBottom: 20, textAlign: 'center', letterSpacing: 2 },
    label: { fontFamily: BODY_FONT, fontSize: 12, color: c.textMuted, marginBottom: 6 },
    input: { backgroundColor: c.bgCardLight, borderWidth: 2, borderColor: c.border, color: c.white, fontFamily: BODY_FONT, fontSize: 13, padding: 10, marginBottom: 16 },
    row: { flexDirection: 'row', gap: 12 },
    col: { flex: 1, minWidth: 0 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    chip: { borderWidth: 2, borderColor: c.border, backgroundColor: c.bgCard, paddingHorizontal: 10, paddingVertical: 8 },
    chipOn: { backgroundColor: c.purple, borderColor: c.purpleLight },
    chipText: { fontFamily: BODY_FONT, fontSize: 12, color: c.text },
    chipTextOn: { color: c.white },
    hint: { fontFamily: BODY_FONT, fontSize: 12, color: c.gold, marginBottom: 12 },
    problem: { fontFamily: BODY_FONT, fontSize: 12, color: c.pinkLight, marginBottom: 12 },
    btns: { flexDirection: 'row', gap: 12, marginTop: 4 },
    btn: { flex: 1, borderWidth: 2, paddingVertical: 12, alignItems: 'center' },
    primary: { backgroundColor: c.purple, borderColor: c.purpleLight },
    secondary: { backgroundColor: c.bgCardLight, borderColor: c.border },
    primaryText: { fontFamily: BODY_FONT, fontSize: 13, color: c.white },
    secondaryText: { fontFamily: BODY_FONT, fontSize: 13, color: c.text },
    stickers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingBottom: 16 },
    sticker: { borderWidth: 2, borderColor: c.border, padding: 6 },
    stickerOn: { borderColor: c.gold, backgroundColor: c.bgCardLight },
  });

// ─── event ───────────────────────────────────────────────────────────────────

const TIMED_REMINDERS: [number | null, string][] = [
  [null, 'none'], [0, 'at the time'], [10, '10 min before'],
  [60, '1 hour before'], [1440, '1 day before'], [10080, '1 week before'],
];
const ALL_DAY_REMINDERS: [number | null, string][] = [
  [null, 'none'], [0, 'that morning'], [1440, 'the day before'], [10080, 'a week before'],
];

interface EventModalProps {
  /** The event to edit, or null to add one. */
  event: CalendarEvent | null;
  /** The day a new event starts on. */
  date: string;
  onSave: (event: CalendarEvent) => void;
  onClose: () => void;
}

/** Mounted only while open, so its fields always start from the props. */
export const EventModal: React.FC<EventModalProps> = ({ event, date, onSave, onClose }) => {
  const { colors } = useTheme();
  const { pushDevices } = useSchedule();
  const tz = useTz();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [title, setTitle] = useState(event?.title ?? '');
  const [dateInput, setDateInput] = useState(event?.date ?? date);
  const [timeInput, setTimeInput] = useState(event?.time ?? '');
  const [remindInput, setRemind] = useState<number | null>(event?.remind ?? null);
  const [problem, setProblem] = useState<string | null>(null);

  const allDay = !timeInput.trim();
  const options = allDay ? ALL_DAY_REMINDERS : TIMED_REMINDERS;
  // "10 min before" means nothing once the time is cleared, so fall back to the
  // closest choice that is still offered.
  const remind = options.some(([v]) => v === remindInput) ? remindInput : 0;

  const time = allDay ? null : normalizeHHMM(timeInput);
  const cleanDate = dateInput.trim();

  const hint = (() => {
    if (remind === null) return null;
    // Any one of the account's devices is enough: that is where it will arrive.
    if (pushDevices === 0) {
      return "No device is set up for reminders yet. Turn them on under TODAY'S PLAN.";
    }
    if (!isValidDate(cleanDate) || (!allDay && !time)) return null;
    const due = reminderMoment({ date: cleanDate, time, remind });
    const now = `${localDate(tz).date} ${localHHMM(tz)}`;
    if (due && `${due.date} ${due.time}` <= now) return 'That reminder time has already passed.';
    return allDay ? `All-day reminders arrive at ${ALL_DAY_REMINDER_TIME}.` : null;
  })();

  const handleSave = () => {
    if (!title.trim()) return setProblem('Give the event a name.');
    if (!isValidDate(cleanDate)) return setProblem('The date should look like 2027-02-01.');
    if (!allDay && !time) return setProblem('The time should look like 14:30.');
    onSave({
      id: event?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: cleanDate,
      time,
      title: title.trim(),
      remind,
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <ScrollView style={styles.capped} contentContainerStyle={styles.box} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{event ? 'EDIT EVENT' : 'NEW EVENT'}</Text>

          <Text style={styles.label}>EVENT</Text>
          <TextInput style={styles.input} placeholder="e.g. full moon picnic" placeholderTextColor={colors.textMuted}
            accessibilityLabel="Event name" value={title} onChangeText={setTitle} maxLength={80} />

          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>DATE (YYYY-MM-DD)</Text>
              <TextInput style={styles.input} accessibilityLabel="Date" value={dateInput} onChangeText={setDateInput}
                keyboardType="numbers-and-punctuation" maxLength={10} />
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>TIME (OPTIONAL)</Text>
              <TextInput style={styles.input} placeholder="all day" placeholderTextColor={colors.textMuted}
                accessibilityLabel="Time" value={timeInput} onChangeText={setTimeInput}
                keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
          </View>

          <Text style={styles.label}>REMINDER</Text>
          <View style={styles.chips}>
            {options.map(([value, label]) => {
              const on = value === remind;
              return (
                <TouchableOpacity key={label} style={[styles.chip, on && styles.chipOn]} onPress={() => setRemind(value)}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {hint && <Text style={styles.hint}>{hint}</Text>}
          {problem && <Text style={styles.problem}>{problem}</Text>}

          <View style={styles.btns}>
            <TouchableOpacity style={[styles.btn, styles.primary]} onPress={handleSave}>
              <Text style={styles.primaryText}>SAVE</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.secondary]} onPress={onClose}>
              <Text style={styles.secondaryText}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ─── sticker ─────────────────────────────────────────────────────────────────

interface StickerModalProps {
  current: string | null;
  onPick: (sticker: string | null) => void;
  onClose: () => void;
}

export const StickerModal: React.FC<StickerModalProps> = ({ current, onPick, onClose }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.box, styles.capped]}>
          <Text style={styles.title}>PICK A STICKER</Text>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.stickers}>
              {STICKERS.map(s => (
                <TouchableOpacity key={s.id} style={[styles.sticker, s.id === current && styles.stickerOn]}
                  onPress={() => onPick(s.id)} accessibilityRole="button" accessibilityLabel={`${s.label} sticker`}>
                  <Sticker id={s.id} />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
          <View style={styles.btns}>
            {current && (
              <TouchableOpacity style={[styles.btn, styles.secondary]} onPress={() => onPick(null)}>
                <Text style={styles.secondaryText}>PEEL OFF</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.btn, styles.secondary]} onPress={onClose}>
              <Text style={styles.secondaryText}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
