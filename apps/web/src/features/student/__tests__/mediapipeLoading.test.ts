import { describe, expect, it } from 'vitest'

// Every source file as text, so the check needs no browser.
const files = import.meta.glob('/src/**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('camera check loading', () => {
  it('imports MediaPipe only on demand, never at the top of a file', () => {
    const staticImports = Object.entries(files)
      .filter(([path]) => !path.includes('/__tests__/'))
      .filter(([, source]) =>
        // `import type` is erased at build time; a plain import would pull the library into the main bundle.
        /^import (?!type\b)[^\n]*from '@mediapipe\/[^']+'/m.test(source as string),
      )
      .map(([path]) => path)
    expect(staticImports).toEqual([])
  })

  it('has one dynamic import, in the camera hook that only a strict test uses', () => {
    const dynamic = Object.entries(files)
      .filter(([path]) => !path.includes('/__tests__/'))
      .filter(([, source]) => /import\('@mediapipe\/[^']+'\)/.test(source as string))
      .map(([path]) => path)
    expect(dynamic).toEqual(['/src/features/student/assessments/proctoring/useFaceCheck.ts'])
  })
})
