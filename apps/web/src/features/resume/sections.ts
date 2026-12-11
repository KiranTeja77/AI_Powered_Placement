/**
 * A light check for section headings, run in the browser as the student types. It uses the same
 * idea as the analyzer (a short line that is only a known heading, or "Heading: ..." for a few),
 * with fewer synonyms. It is a hint: the analyzer's own segmentation is what the results use.
 */
export type SectionId =
  'summary' | 'education' | 'skills' | 'projects' | 'experience' | 'certifications'

export const SECTION_LABEL: Record<SectionId, string> = {
  summary: 'Summary',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  experience: 'Experience',
  certifications: 'Certifications',
}

const HEADINGS: Record<SectionId, string[]> = {
  summary: [
    'summary',
    'professional summary',
    'career summary',
    'objective',
    'career objective',
    'profile',
    'about me',
  ],
  education: [
    'education',
    'academic qualifications',
    'academics',
    'educational background',
    'academic background',
    'educational qualifications',
    'qualifications',
    'academic details',
  ],
  skills: [
    'skills',
    'technical skills',
    'key skills',
    'core skills',
    'core competencies',
    'technical proficiency',
    'it skills',
    'skills and tools',
    'tools and technologies',
    'skills and technologies',
    'skill set',
    'skillset',
    'professional skills',
  ],
  projects: [
    'projects',
    'academic projects',
    'personal projects',
    'key projects',
    'major projects',
    'project work',
    'project experience',
    'mini projects',
    'technical projects',
    'selected projects',
  ],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'internships',
    'internship',
    'internship experience',
    'employment history',
    'work history',
    'industrial training',
    'training',
    'relevant experience',
  ],
  certifications: [
    'certifications',
    'certificates',
    'licenses and certifications',
    'courses',
    'courses and certifications',
    'online courses',
    'professional certifications',
  ],
}

const LOOKUP = new Map<string, SectionId>(
  (Object.entries(HEADINGS) as [SectionId, string[]][]).flatMap(([id, phrases]) =>
    phrases.map((p) => [p, id] as const),
  ),
)
const INLINE_OK = new Set<SectionId>(['skills', 'certifications', 'summary'])
const BULLET = /^\s*(?:[•·►▪●○◆■□▶>*]|-\s)/

const key = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/-/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

function headingOf(line: string): SectionId | null {
  if (BULLET.test(line)) return null
  const stripped = line.replace(/^[\s\-=_*#|:•·►▪●○◆■□▶>~.]+|[\s\-=_*#|:•·►▪●○◆■□▶>~.]+$/g, '')
  if (!stripped || stripped.length > 90) return null
  const whole = key(stripped)
  if (stripped.length <= 40 && whole.split(' ').length <= 5) {
    const found = LOOKUP.get(whole)
    if (found) return found
  }
  const colon = stripped.indexOf(':')
  if (colon > 0) {
    const found = LOOKUP.get(key(stripped.slice(0, colon)))
    if (found && INLINE_OK.has(found)) return found
  }
  return null
}

/** The sections whose headings appear in the text. */
export function detectSections(text: string): Set<SectionId> {
  const found = new Set<SectionId>()
  for (const line of text.split('\n')) {
    const id = headingOf(line)
    if (id) found.add(id)
  }
  return found
}

/** Words as a person counts them: runs of non-space characters. */
export function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length
}
