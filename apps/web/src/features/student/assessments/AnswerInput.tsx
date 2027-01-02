import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import type { TakeQuestion } from '@/lib/api/assessment-types'

interface AnswerInputProps {
  question: TakeQuestion
  values: string[]
  onChange: (values: string[]) => void
}

/** The control that fits the question's type. Values are always a list: the chosen texts or what was typed. */
export function AnswerInput({ question, values, onChange }: AnswerInputProps) {
  const promptId = `prompt-${question.id}`

  if (question.type === 'mcq_multi') {
    return (
      <div role="group" aria-labelledby={promptId} className="space-y-2">
        <p className="text-sm text-text-muted">Choose every option that is correct.</p>
        {question.options.map((option, i) => {
          const id = `option-${question.id}-${i}`
          return (
            <div key={option} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={values.includes(option)}
                onCheckedChange={(on) =>
                  onChange(on === true ? [...values, option] : values.filter((v) => v !== option))
                }
              />
              <Label htmlFor={id} className="font-normal">
                {option}
              </Label>
            </div>
          )
        })}
      </div>
    )
  }
  if (question.type === 'numeric') {
    return (
      <div className="grid max-w-xs gap-1.5">
        <Label htmlFor={`number-${question.id}`}>Your answer (a number)</Label>
        <Input
          id={`number-${question.id}`}
          inputMode="decimal"
          autoComplete="off"
          value={values[0] ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? [] : [e.target.value])}
        />
      </div>
    )
  }
  if (question.type === 'coding') {
    return question.problemId ? (
      <div data-allow-clipboard className="grid gap-2 text-sm text-text">
        <p>
          Solve <span className="font-medium">{question.problemTitle}</span> in the code editor.
          Your marks follow the share of its tests you pass, using your best submission made during
          this attempt.
        </p>
        <a
          href={`/s/practice/coding/${question.problemId}`}
          target="_blank"
          rel="noreferrer"
          className="w-fit text-primary underline-offset-2 hover:underline"
        >
          Open the problem in a new tab
        </a>
      </div>
    ) : (
      <p className="text-sm text-text-muted">A teacher marks this question after you submit.</p>
    )
  }
  if (question.type === 'short_answer') {
    return (
      <div className="grid gap-1.5">
        <Label htmlFor={`text-${question.id}`}>Your answer</Label>
        <Textarea
          id={`text-${question.id}`}
          maxLength={2000}
          value={values[0] ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? [] : [e.target.value])}
        />
        <p className="text-sm text-text-muted">A teacher marks this answer after you submit.</p>
      </div>
    )
  }
  return (
    <RadioGroup
      aria-labelledby={promptId}
      value={values[0] ?? ''}
      onValueChange={(value) => onChange([value])}
    >
      {question.options.map((option, i) => {
        const id = `option-${question.id}-${i}`
        return (
          <div key={option} className="flex items-center gap-2">
            <RadioGroupItem id={id} value={option} />
            <Label htmlFor={id} className="font-normal">
              {option}
            </Label>
          </div>
        )
      })}
    </RadioGroup>
  )
}
