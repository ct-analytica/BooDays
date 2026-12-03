import React, { useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ColorScheme, PIXEL_FONT, BODY_FONT } from '../constants/theme';
import { Sprite } from './Sprite';

const createStyles = (c: ColorScheme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
    header: { alignItems: 'center', gap: 8 },
    title: {
      fontFamily: PIXEL_FONT, fontSize: 22, color: c.pink, letterSpacing: 4,
      textShadowColor: c.purple, textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 0,
    },
    sub: { fontFamily: PIXEL_FONT, fontSize: 10, color: c.purpleLight, letterSpacing: 6 },
    sprites: { flexDirection: 'row', justifyContent: 'center', gap: 24, paddingVertical: 8 },

    card: { backgroundColor: c.bgCard, borderWidth: 3, borderColor: c.border, padding: 20, gap: 12 },
    label: { fontFamily: BODY_FONT, fontSize: 12, color: c.textMuted, marginBottom: 6 },
    input: {
      backgroundColor: c.bgCardLight, borderWidth: 2, borderColor: c.border, color: c.white,
      fontFamily: PIXEL_FONT, fontSize: 9, padding: 10,
    },
    submit: {
      backgroundColor: c.purple, borderWidth: 2, borderColor: c.purpleLight,
      paddingVertical: 14, alignItems: 'center', marginTop: 4,
    },
    submitText: { fontFamily: BODY_FONT, fontSize: 13, color: c.white, letterSpacing: 0 },
    toggle: { alignItems: 'center', paddingVertical: 10 },
    toggleText: { fontFamily: BODY_FONT, fontSize: 11, color: c.purpleLight, letterSpacing: 0 },

    notice: { borderWidth: 2, borderColor: c.pink, backgroundColor: c.bgCardLight, padding: 10 },
    noticeText: { fontFamily: BODY_FONT, fontSize: 11, color: c.pinkLight, lineHeight: 12 },
    hint: { fontFamily: BODY_FONT, fontSize: 11, color: c.textMuted, textAlign: 'center', lineHeight: 12 },
  });

const MESSAGES: Record<string, string> = {
  bad_credentials: 'Wrong username or password.',
  bad_signup_code: 'That signup code is not right.',
  username_taken: 'That username is already in use.',
  password_too_short: 'Password needs at least 8 characters.',
  bad_username: 'Use 2-32 letters, numbers, dot, dash or underscore.',
  registration_disabled: 'The server has no signup code set.',
  network_unreachable: 'Cannot reach the server. Is Tailscale on?',
};

export const LoginScreen: React.FC = () => {
  const { colors } = useTheme();
  const { login, register, registrationOpen, offline } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(username.trim(), password);
      else await register(username.trim(), password, code.trim());
    } catch (err: any) {
      setError(MESSAGES[err?.code] ?? 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const canSubmit =
    username.trim().length >= 2 &&
    password.length >= 1 &&
    (mode === 'login' || code.trim().length > 0);

  return (
    <KeyboardAvoidingView
      style={styles.safe}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>BOO</Text>
          <Text style={styles.sub}>DAYS</Text>
        </View>

        <View style={styles.sprites}>
          <Sprite name="ghosts" scale={3} fps={3} />
          <Sprite name="lanternPaper" scale={2} fps={6} />
          <Sprite name="slimes" scale={3} fps={4} />
        </View>

        {offline && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Server unreachable. If you are away from home, turn Tailscale on.
            </Text>
          </View>
        )}

        {error && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <View>
            <Text style={styles.label}>USERNAME</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="boo"
              placeholderTextColor={colors.textMuted}
              maxLength={32}
            />
          </View>

          <View>
            <Text style={styles.label}>PASSWORD</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          {mode === 'register' && (
            <View>
              <Text style={styles.label}>SIGNUP CODE</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={setCode}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="from the server .env"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          )}

          <TouchableOpacity
            style={[styles.submit, { opacity: canSubmit && !busy ? 1 : 0.5 }]}
            onPress={submit}
            disabled={!canSubmit || busy}
          >
            {busy ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.submitText}>
                {mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {registrationOpen && (
          <TouchableOpacity
            style={styles.toggle}
            onPress={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
            }}
          >
            <Text style={styles.toggleText}>
              {mode === 'login' ? 'NEED AN ACCOUNT?' : 'ALREADY HAVE ONE?'}
            </Text>
          </TouchableOpacity>
        )}

        {mode === 'login' && !registrationOpen && (
          <Text style={styles.hint}>
            Accounts are created with the signup code from the server .env
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
