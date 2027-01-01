import { TrendingUp } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard } from '@/components/ChartCard'
import { ChartTooltip } from '@/components/chart/ChartTooltip'
import { AXIS_LINE, AXIS_TICK, GRID_STROKE, MAX_Y_TICKS } from '@/components/chart/chart-style'
import type { TopicProgress } from '@/lib/api/assessment-types'

const MAX_SERIES = 6

interface TopicTrendChartProps {
  topics: TopicProgress[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
}

/** Score per topic across a student's attempts, oldest on the left. One line per topic. */
export function TopicTrendChart({ topics, loading, error, onRetry }: TopicTrendChartProps) {
  const shown = [...topics]
    .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
    .slice(0, MAX_SERIES)
  const longest = shown.reduce((n, t) => Math.max(n, t.history.length), 0)
  const rows = Array.from({ length: longest }, (_, i) => {
    const row: Record<string, string | number | null> = { label: `Attempt ${i + 1}` }
    for (const t of shown) row[t.topic] = t.history[i]?.percent ?? null
    return row
  })
  const legend = shown.map((t, i) => ({
    label: t.topic,
    color: `var(--chart-${(i % MAX_SERIES) + 1})`,
  }))

  return (
    <ChartCard
      title="Score trend by topic"
      icon={TrendingUp}
      tone="teal"
      description="Percent correct in each topic, attempt by attempt."
      period={longest > 0 ? `${longest} attempt${longest === 1 ? '' : 's'}` : undefined}
      dataCount={longest}
      loading={loading}
      error={error}
      onRetry={onRetry}
      emptyTitle="No trend to show yet"
      emptyDescription="Once you finish an assessment, each topic is plotted here so you can see whether it is improving."
      legend={legend}
    >
      <div
        role="img"
        aria-label={`Percent correct per topic across ${longest} attempts`}
        className="h-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={rows}
            margin={{ top: 4, right: 8, bottom: 0, left: -12 }}
            accessibilityLayer={false}
          >
            <CartesianGrid stroke={GRID_STROKE} vertical={false} />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              axisLine={AXIS_LINE}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={32}
            />
            <YAxis
              domain={[0, 100]}
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickCount={MAX_Y_TICKS}
              unit="%"
            />
            <Tooltip
              cursor={{ stroke: 'var(--border)' }}
              content={(p) => (
                <ChartTooltip
                  active={p.active}
                  title={p.label as string | undefined}
                  payload={p.payload}
                />
              )}
            />
            {shown.map((t, i) => (
              <Line
                key={t.topic}
                type="monotone"
                dataKey={t.topic}
                stroke={`var(--chart-${(i % MAX_SERIES) + 1})`}
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
