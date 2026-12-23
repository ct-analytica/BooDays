import React, { useMemo } from 'react';
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, SafeAreaView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts, PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p';
import { PixelifySans_400Regular } from '@expo-google-fonts/pixelify-sans';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ScheduleProvider } from './context/ScheduleContext';
import { CalendarProvider } from './context/CalendarContext';
import { HabitProvider } from './context/HabitContext';
import { COLORS, ColorScheme, PIXEL_FONT, BODY_FONT, SECTION_COLORS } from './constants/theme';

import { Clock }         from './components/Clock';
import { PomodoroTimer } from './components/PomodoroTimer';
import { Itinerary }     from './components/Itinerary';
import { Calendar }      from './components/Calendar';
import { HabitTracker }  from './components/HabitTracker';
import { UpNext }        from './components/UpNext';
import { DayProgress }   from './components/DayProgress';
import { MoonPhase }     from './components/MoonPhase';
import { LoginScreen }   from './components/LoginScreen';
import { Sprite } from './components/Sprite';
import { ensurePixelRendering } from './utils/pixelRendering';

/**
 * Injects the crisp-scaling rule at import time, before React renders anything.
 *
 * Called here rather than from inside a component: as a render-time side effect
 * it ran on every render, and from an effect it would land one painted frame
 * too late, which in the dev server means a visible flash of bilinear-smoothed
 * sprites. Import time is before first paint and happens exactly once.
 */
ensurePixelRendering();

// ─── shared sub-components ────────────────────────────────────────────────────

const PixelDivider: React.FC<{ color: string }> = ({ color }) => (
  <View style={{ flexDirection: 'row', height: 4, overflow: 'hidden' }}>
    {Array.from({ length: 20 }).map((_, i) => (
      <View key={i} style={{ flex: 1, marginHorizontal: 1, backgroundColor: color, opacity: i % 2 === 0 ? 1 : 0.35 }} />
    ))}
  </View>
);

// ─── styles ───────────────────────────────────────────────────────────────────

const createStyles = (c: ColorScheme) =>
  StyleSheet.create({
    safe:    { flex: 1, backgroundColor: c.bg },
    scroll:  { flex: 1 },
    content: { paddingHorizontal: 16, paddingVertical: 24, gap: 14 },
    // header
    header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    headerCenter: { alignItems: 'center' },
    appTitle: {
      fontFamily: PIXEL_FONT, fontSize: 22, color: c.pink, letterSpacing: 4,
      textShadowColor: c.purple, textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 0,
    },
    appSub: { fontFamily: PIXEL_FONT, fontSize: 10, color: c.purpleLight, letterSpacing: 6, marginTop: 4 },
    spritesRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', paddingVertical: 4 },
    // account row
    controlRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    userText: { fontFamily: BODY_FONT, fontSize: 11, color: c.textMuted, letterSpacing: 0 },
    signOutText: { fontFamily: BODY_FONT, fontSize: 11, color: c.purpleLight, letterSpacing: 0 },
    // info row (moon + progress)
    infoCard: { backgroundColor: c.bgCard, borderWidth: 3, borderColor: c.borderAccent, padding: 12, gap: 10 },
    infoRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    infoRight: { flex: 1 },
    // section cards
    card:         { backgroundColor: c.bgCard, borderWidth: 3, padding: 16 },
    // Seven columns need every pixel a phone has, so this card pads less.
    calendarCard: { paddingHorizontal: 8 },
    sectionLabel: { fontFamily: PIXEL_FONT, fontSize: 7, color: c.textMuted, letterSpacing: 3, textAlign: 'center', marginBottom: 4 },
    /**
     * Footer. The band is not decoration: the cat sprites are near-black forest
     * animals (their dominant body colour is #252316) drawn for a light,
     * daylit background. On the page background they sit at 1.01:1 — not dim,
     * *invisible*. Standing them on a lit verge takes them to ~4:1.
     */
    footer: {
      flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end',
      backgroundColor: c.tealDark,
      borderTopWidth: 2, borderTopColor: c.teal,
      paddingTop: 6, paddingHorizontal: 12,
      marginTop: 4,
    },
    footerText: { fontFamily: BODY_FONT, fontSize: 13, color: c.black, marginBottom: 4 },
  });

// ─── inner app (needs theme + auth context) ──────────────────────────────────

const Inner: React.FC = () => {
  const { colors } = useTheme();
  const { user, logout } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <Sprite name="lanternHouse" scale={2} fps={6} />
          <View style={styles.headerCenter}>
            <Text style={styles.appTitle}>BOO</Text>
            <Text style={styles.appSub}>DAYS</Text>
          </View>
          <Sprite name="lanternHouse" scale={2} fps={6} offset={12} />
        </View>

        {/* Sprite row */}
        <View style={styles.spritesRow}>
          <Sprite name="ghosts" scale={2} fps={3} />
          <Sprite name="pumpkins" scale={2} playing={false} frameIndex={0} />
          <Sprite name="scarecrow" scale={2} fps={4} />
          <Sprite name="pumpkins" scale={2} playing={false} frameIndex={5} />
          <Sprite name="slimes" scale={2} fps={4} />
        </View>

        {/* Account */}
        <View style={styles.controlRow}>
          <Text style={styles.userText}>{user?.username.toUpperCase()}</Text>
          <TouchableOpacity onPress={logout}>
            <Text style={styles.signOutText}>SIGN OUT</Text>
          </TouchableOpacity>
        </View>

        {/* ── Up Next banner ── */}
        <UpNext />

        <PixelDivider color={colors.border} />

        {/* ── Moon phase + Day progress ── */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <MoonPhase />
            <View style={styles.infoRight}>
              <DayProgress />
            </View>
          </View>
        </View>

        <PixelDivider color={colors.border} />

        {/* ── Clock ── */}
        <View style={[styles.card, { borderColor: SECTION_COLORS.time }]}>
          <Text style={styles.sectionLabel}>* TIME *</Text>
          <Clock />
        </View>

        <PixelDivider color={colors.border} />

        {/* ── Pomodoro ── */}
        <View style={[styles.card, { borderColor: SECTION_COLORS.pomodoro }]}>
          <Text style={styles.sectionLabel}>* POMODORO *</Text>
          <PomodoroTimer />
        </View>

        <PixelDivider color={colors.border} />

        {/* ── Schedule ── */}
        <View style={[styles.card, { borderColor: SECTION_COLORS.schedule }]}>
          <Itinerary />
        </View>

        <PixelDivider color={colors.border} />

        {/* ── Calendar ── */}
        <View style={[styles.card, styles.calendarCard, { borderColor: SECTION_COLORS.calendar }]}>
          <Calendar />
        </View>

        <PixelDivider color={colors.border} />

        {/* ── Habit tracker ── */}
        <View style={[styles.card, { borderColor: SECTION_COLORS.habits }]}>
          <HabitTracker />
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Sprite name="crittersA" scale={2} fps={5} />
          <Text style={styles.footerText}>( ˶ˆ꒳ˆ˵ )</Text>
          <Sprite name="crittersB" scale={2} fps={5} />
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

/**
 * Auth gate. The data providers only mount once there is a user, so they never
 * have to reason about a null account — and one user's state can't leak into the
 * next after a sign-out, because they unmount with it.
 */
const Gate: React.FC = () => {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!user) return <LoginScreen />;

  return (
    <ScheduleProvider>
      <CalendarProvider>
        <HabitProvider>
          <Inner />
        </HabitProvider>
      </CalendarProvider>
    </ScheduleProvider>
  );
};

// ─── root ─────────────────────────────────────────────────────────────────────

export default function App() {
  const [fontsLoaded] = useFonts({ PressStart2P_400Regular, PixelifySans_400Regular });
  // COLORS.bg, not a literal: this placeholder is the first thing drawn, and a
  // hard-coded hex here kept painting the pre-redesign purple for a beat.
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;

  return (
    <AuthProvider>
      <ThemeProvider>
        <Gate />
      </ThemeProvider>
    </AuthProvider>
  );
}
