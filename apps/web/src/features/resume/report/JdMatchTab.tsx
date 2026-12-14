import { Briefcase, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, describeError } from '@/lib/api/errors'
import { formatRelative } from '@/lib/format'
import { MAX_JD, MIN_JD } from '@/lib/api/resume-types'
import { cn } from '@/lib/utils'
import { formatPercent } from '../format'
import { useCreateJdMatch, useDeleteJdMatch, useJdMatch, useJdMatches } from '../queries'
import { JdMatchResult } from './JdMatchResult'

const UNAVAILABLE = 'Matching is temporarily unavailable. Your text is still here, so try again.'

/** Paste a job description, see how the resume measures up, and reopen earlier matches. */
export function JdMatchTab({ analysisId }: { analysisId: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const history = useJdMatches(analysisId)
  const create = useCreateJdMatch(analysisId)
  const remove = useDeleteJdMatch(analysisId)
  const open = useJdMatch(analysisId, openId)

  const length = text.trim().length
  const tooShort = length < MIN_JD
  const hint =
    length === 0
      ? `Paste ${MIN_JD} to ${MAX_JD.toLocaleString('en-IN')} characters.`
      : tooShort
        ? `${(MIN_JD - length).toLocaleString('en-IN')} more characters needed.`
        : `${text.length.toLocaleString('en-IN')} of ${MAX_JD.toLocaleString('en-IN')} characters.`

  const submit = async () => {
    setError(null)
    try {
      const saved = await create.mutateAsync(text)
      setOpenId(saved.id)
    } catch (e) {
      setError(e instanceof ApiError && e.status === 503 ? UNAVAILABLE : describeError(e))
    }
  }

  const drop = async (id: string) => {
    await remove.mutateAsync(id)
    if (openId === id) setOpenId(null)
    toast('Job match deleted')
  }

  const items = history.data ?? []
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="jd-text">Job description</Label>
        <Textarea
          id="jd-text"
          rows={8}
          value={text}
          maxLength={MAX_JD}
          disabled={create.isPending}
          placeholder="Paste the job description here"
          aria-describedby="jd-hint"
          className="min-h-[160px] resize-y p-3"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="jd-hint" className="text-sm text-text-muted">
            {hint}
          </p>
          <Button
            type="button"
            disabled={tooShort || create.isPending}
            onClick={() => void submit()}
          >
            {create.isPending ? 'Matching…' : 'Match job description'}
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>

      {open.data && <JdMatchResult match={open.data} />}
      {openId !== null && open.isPending && (
        <p role="status" className="text-sm text-text-muted">
          Loading the match…
        </p>
      )}

      <section aria-label="Earlier matches" className="space-y-2">
        <h3 className="text-md font-semibold text-text">Earlier matches</h3>
        {items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No job matches yet"
            description="Each job description you match against this resume is saved here."
          />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {items.map((m) => (
              <li
                key={m.id}
                className={cn(
                  'flex items-center gap-2 px-3 py-2',
                  m.id === openId && 'bg-primary-subtle',
                )}
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setOpenId(m.id)}
                    className="block w-full text-left"
                    aria-label={`Open match: ${m.preview || 'Job description'}`}
                  >
                    <span className="block truncate text-base text-text">
                      {m.preview || 'Job description'}
                    </span>
                  </button>
                  <p className="text-sm text-text-muted">
                    {formatPercent(m.matchPercent)} match · {m.matched} matched, {m.partial}{' '}
                    partial, {m.missing} missing · {formatRelative(m.createdAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete match: ${m.preview || 'Job description'}`}
                  onClick={() => void drop(m.id)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
