import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AnalysisDetail } from '@/lib/api/resume-types'
import { SkillsPanel } from '../SkillsPanel'
import { SuggestionsPanel } from '../SuggestionsPanel'
import type { SkillEditing } from '../useSkillEdits'
import { CategoryBars } from './CategoryBars'
import { GapsTab } from './GapsTab'
import { JdMatchTab } from './JdMatchTab'
import { QualityTab } from './QualityTab'

/** Skills, gaps, quality and suggestions, one tab each. */
export function ReportTabs({
  detail,
  editing,
  removed,
  onLocate,
}: {
  detail: AnalysisDetail
  editing: SkillEditing
  removed: ReadonlySet<string>
  onLocate: (start: number, end: number) => void
}) {
  const { result, effective } = detail
  const edited = detail.edits !== null
  return (
    <Tabs defaultValue="skills" className="min-w-0">
      <TabsList aria-label="Report sections" className="overflow-x-auto">
        <TabsTrigger value="skills">Skills</TabsTrigger>
        <TabsTrigger value="gaps">Gaps</TabsTrigger>
        <TabsTrigger value="quality">Quality</TabsTrigger>
        <TabsTrigger value="suggestions">Suggestions</TabsTrigger>
        <TabsTrigger value="job">Job match</TabsTrigger>
      </TabsList>
      <TabsContent value="skills" className="space-y-6">
        <CategoryBars skills={result.skills} removed={removed} />
        <SkillsPanel skills={result.skills} editing={editing} onLocate={onLocate} />
      </TabsContent>
      <TabsContent value="gaps">
        <GapsTab roles={effective.roles} />
      </TabsContent>
      <TabsContent value="quality">
        <QualityTab quality={result.quality} onLocate={onLocate} />
      </TabsContent>
      <TabsContent value="suggestions">
        <SuggestionsPanel suggestions={effective.suggestions} edited={edited} />
      </TabsContent>
      <TabsContent value="job">
        <JdMatchTab analysisId={detail.id} />
      </TabsContent>
    </Tabs>
  )
}
