/** The colours a block can carry. Primary is the default; the others tell categories apart. */
export type Tone = 'primary' | 'accent' | 'teal' | 'violet' | 'success' | 'danger'

/** Tinted background with the matching text colour, for icon chips. */
export const CHIP: Record<Tone, string> = {
  primary: 'bg-primary-subtle text-primary-text',
  accent: 'bg-accent-subtle text-accent-text',
  teal: 'bg-teal-subtle text-teal-text',
  violet: 'bg-violet-subtle text-violet-text',
  success: 'bg-success-subtle text-success-text',
  danger: 'bg-danger-subtle text-danger-text',
}
