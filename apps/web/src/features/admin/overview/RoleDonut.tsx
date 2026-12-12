import { Users } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ChartCard } from '@/components/ChartCard'
import { ChartTooltip } from '@/components/chart/ChartTooltip'
import type { AdminOverview } from '@/lib/api/admin-types'
import { ROLE_SERIES } from './chart-data'

/** Accounts by role as a donut with the total in the middle, and the numbers beside it. */
export function RoleDonut({
  overview,
  loading,
  error,
  onRetry,
}: {
  overview?: AdminOverview
  loading: boolean
  error: boolean
  onRetry: () => void
}) {
  const rows = ROLE_SERIES.map((s) => ({
    id: s.role,
    label: s.label,
    color: s.color,
    count: overview?.usersByRole.find((r) => r.role === s.role)?.total ?? 0,
  }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  const pct = (n: number) => (total === 0 ? '0%' : `${Math.round((n / total) * 100)}%`)

  return (
    <ChartCard
      title="Users by role"
      icon={Users}
      tone="primary"
      description="Every account, whether active or not."
      dataCount={total}
      loading={loading}
      error={error}
      onRetry={onRetry}
      emptyTitle="No accounts"
      emptyDescription="Accounts appear here as people register or are invited."
    >
      <div className="flex h-full items-center gap-4">
        <div
          role="img"
          aria-label={`${total} accounts by role`}
          className="relative aspect-square h-full max-w-[50%] shrink-0"
        >
          <div className="h-full w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false} tabIndex={-1}>
                <Pie
                  data={rows.filter((r) => r.count > 0)}
                  dataKey="count"
                  nameKey="label"
                  innerRadius="64%"
                  outerRadius="100%"
                  paddingAngle={1}
                  stroke="var(--surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {rows
                    .filter((r) => r.count > 0)
                    .map((r) => (
                      <Cell key={r.id} fill={r.color} />
                    ))}
                </Pie>
                <Tooltip
                  content={(p) => (
                    <ChartTooltip
                      active={p.active}
                      payload={p.payload?.map((x) => ({
                        name: x.name,
                        value: x.value as number,
                        color: x.payload?.color as string,
                      }))}
                    />
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[24px] leading-none font-semibold text-text tabular-nums">
              {total}
            </span>
            <span className="mt-1 text-sm text-text-muted">Total</span>
          </div>
        </div>
        <table className="min-w-0 flex-1 text-base">
          <caption className="sr-only">Accounts by role</caption>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="py-1 text-left font-normal text-text">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: r.color }}
                    />
                    {r.label}
                  </span>
                </th>
                <td className="py-1 pl-2 text-right font-medium tabular-nums">{r.count}</td>
                <td className="py-1 pl-3 text-right text-text-muted tabular-nums">
                  {pct(r.count)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  )
}
