import { Activity } from 'lucide-react'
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
import { SIGN_IN_DAYS, useSignInActivity } from '../queries'
import { formatDay } from './chart-data'

export function SignInChart() {
  const q = useSignInActivity()
  const points = (q.data ?? []).map((d) => ({ label: formatDay(d.day), users: d.users }))
  const total = points.reduce((n, p) => n + p.users, 0)

  return (
    <ChartCard
      title="Sign-in activity"
      icon={Activity}
      tone="teal"
      description="Different people who signed in each day."
      period={`Last ${SIGN_IN_DAYS} days`}
      dataCount={total}
      loading={q.isLoading}
      error={q.isError}
      onRetry={() => void q.refetch()}
      emptyTitle="No sign-ins yet"
      emptyDescription="Successful sign-ins are counted from now on and appear here by day."
    >
      <div
        role="img"
        aria-label={`People signing in each day over the last ${SIGN_IN_DAYS} days`}
        className="h-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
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
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickCount={MAX_Y_TICKS}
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
            <Line
              type="monotone"
              dataKey="users"
              name="People"
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
