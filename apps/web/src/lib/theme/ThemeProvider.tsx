import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ThemeContext, type ThemePreference } from './theme-context'

const STORAGE_KEY = 'theme'

function readPreference(): ThemePreference {
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'dark') return 'dark'
  } catch {
    /* storage unavailable: stay light */
  }
  return 'light'
}

/** Dark mode is a class on <html>. The default is light, whatever the system setting is. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', preference === 'dark')
  }, [preference])

  const setPreference = useCallback((value: ThemePreference) => {
    setPreferenceState(value)
    try {
      localStorage.setItem(STORAGE_KEY, value)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(
    () => ({ preference, resolved: preference, setPreference }),
    [preference, setPreference],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
