export type Band = 'danger' | 'warning' | 'success'

/** Below 50 is red, 50 to 74 amber, 75 and up green. */
export function bandFor(value: number): Band {
  if (value < 50) return 'danger'
  if (value < 75) return 'warning'
  return 'success'
}
