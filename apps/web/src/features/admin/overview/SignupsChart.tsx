import { UserPlus } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartCard } from '@/components/ChartCard'
import { ChartTooltip } from '@/components/chart/ChartTooltip'
import { AXIS_LINE, AXIS_TICK, GRID_STROKE, MAX_Y_TICKS } from '@/components/chart/chart-style'
import type { SignupWeek } from '@/lib/api/admin-types'
import { SIGNUP_WEEKS, useSignups } from '../queries'
import { formatDay, ROLE_SERIES } from './chart-data'

interface Point {
  label: string
  [role: string]: number | string
}

interface SegmentProps {
  x?: number
  y?: number
  width?: number
  height?: number
  fill?: string
  payload?: Point
  role: string
}

/** A bar segment; only the highest non-empty one in a stack gets the 4 px rounded top. */
function Segment({ x = 0, y = 0, width = 0, height = 0, fill, payload, role }: SegmentProps) {
  if (height <= 0) return null
  const top = [...ROLE_SERIES].reverse().find((s) => Number(payload?.[s.role]) > 0)?.role === role
  const r = top ? Math.min(4, width / 2, height) : 0
  const d = `M${x},${y + height} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + height} Z`
  return <path d={d} fill={fill} />
}

export function SignupsChart() {
  const q = useSignups()
  const weeks: SignupWeek[] = q.data ?? []
  const points: Point[] = weeks.map((w) => ({ label: formatDay(w.week), ...w.counts }))
  const total = weeks.reduce((n, w) => n + Object.values(w.counts).reduce((a, b) => a + b, 0), 0)

  return (
    <ChartCard
      title="New accounts"
      icon={UserPlus}
      tone="primary"
      description="Accounts created each week, by role."
      period={`Last ${SIGNUP_WEEKS} weeks`}
      dataCount={total}
      loading={q.isLoading}
      error={q.isError}
      onRetry={() => void q.refetch()}
      emptyTitle="No new accounts"
      emptyDescription="Accounts created in the last 12 weeks appear here, week by week."
      legend={ROLE_SERIES.map((s) => ({ label: s.label, color: s.color }))}
    >
      <div
        role="img"
        aria-label={`New accounts per week for the last ${SIGNUP_WEEKS} weeks, ${total} in total`}
        className="h-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            margin={{ top: 4, right: 4, bottom: 0, left: -12 }}
            accessibilityLayer={false}
          >
            <CartesianGrid stroke={GRID_STROKE} vertical={false} />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              axisLine={AXIS_LINE}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickCount={MAX_Y_TICKS}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-muted)' }}
              content={(p) => (
                <ChartTooltip
                  active={p.active}
                  title={p.label ? `Week of ${String(p.label)}` : undefined}
                  payload={p.payload}
                />
              )}
            />
            {ROLE_SERIES.map((s) => (
              <Bar
                key={s.role}
                dataKey={s.role}
                name={s.label}
                stackId="roles"
                fill={s.color}
                isAnimationActive={false}
                shape={(props: unknown) => <Segment {...(props as SegmentProps)} role={s.role} />}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
