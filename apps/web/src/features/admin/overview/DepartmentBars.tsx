import { Building2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard } from '@/components/ChartCard'
import { ChartTooltip } from '@/components/chart/ChartTooltip'
import { AXIS_LINE, AXIS_TICK, GRID_STROKE, MAX_Y_TICKS } from '@/components/chart/chart-style'
import { departmentShortName } from '@/lib/person'
import { useStudentsByDepartment } from '../queries'

export function DepartmentBars() {
  const q = useStudentsByDepartment()
  const rows = (q.data ?? []).map((d) => ({
    name: departmentShortName(d.code),
    full: d.name,
    students: d.students,
  }))
  const total = rows.reduce((n, r) => n + r.students, 0)

  return (
    <ChartCard
      title="Students by department"
      icon={Building2}
      tone="teal"
      description="Registered students, most first."
      dataCount={rows.length}
      loading={q.isLoading}
      error={q.isError}
      onRetry={() => void q.refetch()}
      emptyTitle="No students yet"
      emptyDescription="Students appear here by department once they register."
    >
      <div
        role="img"
        aria-label={`Students by department: ${rows.map((r) => `${r.name} ${r.students}`).join(', ')}, ${total} in total`}
        className="h-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <CartesianGrid stroke={GRID_STROKE} horizontal={false} vertical={false} />
            <XAxis
              type="number"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickCount={MAX_Y_TICKS}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={AXIS_TICK}
              axisLine={AXIS_LINE}
              tickLine={false}
              width={56}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-muted)' }}
              content={(p) => (
                <ChartTooltip
                  active={p.active}
                  title={p.payload?.[0]?.payload?.full as string | undefined}
                  payload={p.payload}
                />
              )}
            />
            <Bar
              dataKey="students"
              name="Students"
              fill="var(--chart-1)"
              radius={[0, 4, 4, 0]}
              barSize={14}
              isAnimationActive={false}
            >
              {/* The largest department is the highlighted bar. */}
              {rows.map((row, i) => (
                <Cell key={row.name} fill={i === 0 ? 'var(--accent)' : 'var(--chart-1)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  )
}
