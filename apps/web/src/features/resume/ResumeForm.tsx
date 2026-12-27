import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FEATURE } from '@/features/flags/keys'
import { useFeature } from '@/features/flags/useFeatures'
import { PasteForm } from './PasteForm'
import { UploadForm } from './upload/UploadForm'

/**
 * Where a resume comes in. With file upload switched on, uploading is the main path and pasting
 * text is the other tab; with it off, only the paste form shows.
 */
export function ResumeForm() {
  const upload = useFeature(FEATURE.resumeUpload)
  const [mode, setMode] = useState('upload')
  if (!upload) return <PasteForm />
  return (
    <Tabs value={mode} onValueChange={setMode} className="max-w-4xl space-y-4">
      <TabsList aria-label="How to add your resume">
        <TabsTrigger value="upload">Upload resume</TabsTrigger>
        <TabsTrigger value="paste">Paste text</TabsTrigger>
      </TabsList>
      <TabsContent value="upload">
        <UploadForm onPaste={() => setMode('paste')} />
      </TabsContent>
      <TabsContent value="paste">
        <PasteForm />
      </TabsContent>
    </Tabs>
  )
}
