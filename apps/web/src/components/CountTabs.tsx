import type { ReactNode } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export interface CountTab {
  value: string
  label: string
  /** Leave out while the count is unknown; nothing is shown instead of a made-up number. */
  count?: number
}

/**
 * The tab bar under a list page's title: "All 134 · Students 128 · Faculty 4". The list below is
 * the tab's content, so the tabs and the list are linked for screen readers.
 */
export function CountTabs({
  label,
  tabs,
  value,
  onChange,
  children,
}: {
  label: string
  tabs: CountTab[]
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <Tabs value={value} onValueChange={onChange}>
      <TabsList aria-label={label} className="gap-5 overflow-x-auto">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="whitespace-nowrap">
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 text-sm font-normal text-text-muted tabular-nums">
                {tab.count}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={value} className="pt-4">
        {children}
      </TabsContent>
    </Tabs>
  )
}
