import { Code, ExternalLink } from 'lucide-react'
import { Section } from '@/components/Section'
import { StatusBadge } from '@/components/StatusBadge'
import type { ProblemDetail } from '@/lib/api/coding-types'
import { DIFFICULTY_TONE, cap, topicLabel } from './labels'

/**
 * Statements are wrapped at about 100 columns in their source. Join those lines so the browser wraps
 * them, but keep a line break after a bold label such as **Input** and before a list item.
 */
function unwrap(block: string): string {
  const lines = block.split('\n')
  return lines.reduce((out, line, i) => {
    if (i === 0) return line
    const previous = lines[i - 1]!
    const keep = /^\*\*[^*]+\*\*$/.test(previous.trim()) || /^\s*([-*]|\d+\.)\s/.test(line)
    return out + (keep ? '\n' : ' ') + line
  }, '')
}

/** Bold and code spans are the only markdown the statements use. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`'))
      return (
        <code key={i} className="rounded-sm bg-surface-muted px-1 font-mono text-sm">
          {part.slice(1, -1)}
        </code>
      )
    return part
  })
}

export function ProblemStatement({ problem }: { problem: ProblemDetail }) {
  return (
    <Section
      title="Problem"
      icon={Code}
      tone="primary"
      action={
        <StatusBadge tone={DIFFICULTY_TONE[problem.difficulty]} label={cap(problem.difficulty)} />
      }
    >
      <div className="space-y-4 p-4">
        <p className="text-sm text-text-muted">{problem.topics.map(topicLabel).join(' · ')}</p>
        <div className="space-y-2 text-base text-text">
          {problem.statement.split(/\n{2,}/).map((block, i) => (
            <p key={i} className="whitespace-pre-line">
              {inline(unwrap(block))}
            </p>
          ))}
        </div>
        {problem.constraints.length > 0 && (
          <div>
            <h3 className="text-base font-medium text-text">Constraints</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-sm text-text">
              {problem.constraints.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {problem.sampleTests.map((t) => (
          <div key={t.position} className="rounded-md border border-border">
            <h3 className="border-b border-border bg-surface-muted px-3 py-1.5 text-sm font-medium text-text">
              Sample {t.position}
            </h3>
            <div className="grid gap-3 p-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-text-muted">Input</p>
                <pre className="mt-1 overflow-x-auto font-mono text-sm text-text">{t.input}</pre>
              </div>
              <div>
                <p className="text-xs text-text-muted">Expected output</p>
                <pre className="mt-1 overflow-x-auto font-mono text-sm text-text">
                  {t.expectedOutput}
                </pre>
              </div>
            </div>
            {t.explanation && <p className="px-3 pb-3 text-sm text-text-muted">{t.explanation}</p>}
          </div>
        ))}
        {problem.similarUrl && (
          <a
            href={problem.similarUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            Similar practice on another site
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </Section>
  )
}
