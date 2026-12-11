import { describe, expect, it } from 'vitest'
import { countWords, detectSections } from '../sections'

describe('detectSections', () => {
  it('finds headings written as a line of their own, in any case', () => {
    const found = detectSections('NAME\nTECHNICAL SKILLS\nPython\nProjects:\nA\n-- Education --')
    expect([...found].sort()).toEqual(['education', 'projects', 'skills'])
  })

  it('accepts "Skills: ..." inline but not bullets or sentences that mention a heading word', () => {
    expect(detectSections('Skills: Python, SQL').has('skills')).toBe(true)
    expect(detectSections('- Education is important').size).toBe(0)
    expect(detectSections('I led a team of five on projects for the college').size).toBe(0)
    expect(detectSections('Experience: 3 years').size).toBe(0)
  })
})

describe('countWords', () => {
  it('counts runs of non-space characters', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('  one  two\nthree ')).toBe(3)
  })
})
