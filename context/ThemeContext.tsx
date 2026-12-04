import React, { createContext, useContext } from 'react';
import { ColorScheme, COLORS } from '../constants/theme';

interface ThemeContextValue {
  colors: ColorScheme;
}

/**
 * One palette, no toggle. This is deliberately a constant context rather than
 * state: the MYSTIC/OCTOBER switch was removed along with its server-side
 * `settings.palette` storage, so there is nothing left to vary at runtime.
 * Kept as a context so the ~40 `useTheme()` call sites stay untouched and a
 * future theme can be reintroduced in one file.
 */
const ThemeContext = createContext<ThemeContextValue>({ colors: COLORS });

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemeContext.Provider value={{ colors: COLORS }}>{children}</ThemeContext.Provider>
);

export const useTheme = () => useContext(ThemeContext);
