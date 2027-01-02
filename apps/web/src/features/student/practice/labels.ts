import type { StatusTone } from '@/components/StatusBadge'
import type { CodeLanguage, Difficulty, VerdictCode } from '@/lib/api/coding-types'

export const DIFFICULTY_TONE: Record<Difficulty, StatusTone> = {
  easy: 'success',
  medium: 'warning',
  hard: 'danger',
}

export const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const TOPIC_NAMES: Record<string, string> = {
  dp: 'Dynamic programming',
  'two-pointers': 'Two pointers',
  'binary-search': 'Binary search',
}
export const topicLabel = (topic: string) => TOPIC_NAMES[topic] ?? cap(topic.replace(/-/g, ' '))

export const VERDICT: Record<VerdictCode, { label: string; tone: StatusTone }> = {
  accepted: { label: 'Accepted', tone: 'success' },
  wrong_answer: { label: 'Wrong answer', tone: 'danger' },
  time_limit: { label: 'Time limit exceeded', tone: 'warning' },
  runtime_error: { label: 'Runtime error', tone: 'danger' },
  compile_error: { label: 'Compile error', tone: 'danger' },
}

export const LANGUAGES: { value: CodeLanguage; label: string }[] = [
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
  { value: 'javascript', label: 'JavaScript' },
]

export function languageLabel(language: CodeLanguage): string {
  return LANGUAGES.find((l) => l.value === language)?.label ?? language
}
