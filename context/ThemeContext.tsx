import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ColorScheme,
  PaletteName,
  PURPLE_COLORS,
  OCTOBER_COLORS,
} from '../constants/theme';
import { api } from '../utils/api';
import { useAuth } from './AuthContext';

interface ThemeContextValue {
  palette: PaletteName;
  colors: ColorScheme;
  togglePalette: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  palette: 'purple',
  colors: PURPLE_COLORS,
  togglePalette: () => {},
});

// Not namespaced per user: this is only what the login screen should look like
// before we know who is signing in.
const PALETTE_KEY = '@boodays_palette';

const paletteMap: Record<PaletteName, ColorScheme> = {
  purple: PURPLE_COLORS,
  october: OCTOBER_COLORS,
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [palette, setPalette] = useState<PaletteName>('purple');

  // Pre-auth: whatever this browser last used.
  useEffect(() => {
    AsyncStorage.getItem(PALETTE_KEY).then((stored) => {
      if (stored === 'purple' || stored === 'october') setPalette(stored);
    });
  }, []);

  // Post-auth: the account's own choice wins, so it follows you between devices.
  useEffect(() => {
    if (!user) return;
    api
      .getSettings()
      .then(({ palette: p }) => {
        if (p === 'purple' || p === 'october') {
          setPalette(p);
          void AsyncStorage.setItem(PALETTE_KEY, p);
        }
      })
      .catch(() => {});
  }, [user]);

  const togglePalette = () => {
    setPalette((prev) => {
      const next: PaletteName = prev === 'purple' ? 'october' : 'purple';
      void AsyncStorage.setItem(PALETTE_KEY, next);
      if (user) void api.putSettings(next).catch(() => {});
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ palette, colors: paletteMap[palette], togglePalette }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
