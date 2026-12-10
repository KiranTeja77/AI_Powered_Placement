import { createContext, useContext } from 'react'

/** The choice a person made. Light is the default; there is no "follow the system" option. */
export type ThemePreference = 'light' | 'dark'

export interface ThemeContextValue {
  preference: ThemePreference
  resolved: ThemePreference
  setPreference: (value: ThemePreference) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
