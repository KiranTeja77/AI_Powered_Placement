import type { components } from './schema'

type Schemas = components['schemas']

/** Springdoc marks every response field optional; these are the shapes the API really returns. */
type Strict<T> = T extends (infer U)[]
  ? Strict<U>[]
  : T extends object
    ? { [K in keyof T]-?: Strict<NonNullable<T[K]>> }
    : T

export type Importance = 'core' | 'important' | 'bonus'
export type SkillGrade = 'applied' | 'listed'
export type SkillStatus = 'detected' | 'possible'
export type GapStatus = 'matched' | 'partial' | 'possible' | 'missing'
export type Priority = 'high' | 'medium' | 'low'

export type Evidence = Strict<Schemas['AnalysisEvidence']>
export type RoleReadiness = Strict<Schemas['RoleReadiness']> & {
  /** Meaning-level fit with the role, 0 to 1. Null or missing when that layer is off. */
  semanticFit?: number | null
}
export type Suggestion = Strict<Schemas['AnalysisSuggestion']>
export type EffectiveSkill = Strict<Schemas['EffectiveSkill']>
export type TargetRole = Strict<Schemas['TargetRole']>
export type SkillEdits = Strict<Schemas['SkillEdits']>

export type ResumeSkill = Omit<Strict<Schemas['AnalysisSkill']>, 'similarity' | 'evidence'> & {
  evidence: Evidence[]
  /** How close the text was to the skill name (0 to 100), for possible matches only. */
  similarity: number | null
}

export type QualityGroup = 'structure' | 'impact' | 'evidence' | 'contact'

export interface QualityCheck {
  id: string
  group: QualityGroup
  passed: boolean
  severity: Priority
  message: string
  /** Where in the resume text the check points, when it does (resume.slice(start, end)). */
  start: number | null
  end: number | null
}

export interface QualityScore {
  group: QualityGroup
  label: string
  /** 0 to 100. */
  score: number
  /** Share of the overall score, 0 to 1. */
  weight: number
}

export interface Quality {
  /** 0 to 100. */
  score: number
  scores: QualityScore[]
  checks: QualityCheck[]
}

export interface CategoryScore {
  label: string
  /** 0 to 1. */
  probability: number
}

export interface CategoryWord {
  word: string
  weight: number
}

/** The trained classifier's guess at the resume's field. A rough signal that changes no score. */
export interface PredictedCategory {
  /** The top three, most likely first. */
  categories: CategoryScore[]
  topWords: CategoryWord[]
  note: string
  model: string
}

export type RoleGroup = 'technical' | 'non_technical'

export interface BestFitSkill {
  skillId: string
  name: string
  status: GapStatus
}

/** One of the roles of the whole catalogue the resume fits best, whichever roles were chosen. */
export interface BestFitRole {
  roleId: string
  name: string
  group: RoleGroup
  /** Readiness, 0 to 100: the same figure the rule engine gives every role. */
  score: number
  /** The core skills of this role the resume shows. */
  matchedCore: BestFitSkill[]
  coreTotal: number
  /** The first core or important skill still missing, or null when nothing is. */
  mainMissing: BestFitSkill | null
  /** The classifier category that points to this role. Supporting evidence only, no score. */
  categoryMatch: string | null
}

export type ResumeResult = Omit<
  Strict<Schemas['AnalysisResult']>,
  'skills' | 'sections' | 'fields' | 'quality' | 'roles' | 'bestFit'
> & {
  roles: RoleReadiness[]
  /** Missing on analyses made before best-fit roles existed. */
  bestFit?: BestFitRole[]
  /** Missing on analyses made before the classifier existed, and when the layer is off. */
  predictedCategory?: PredictedCategory | null
  /** Null on analyses made before the quality checks existed. */
  quality: Quality | null
  skills: ResumeSkill[]
  sections: { name: string; heading: string | null; start: number; end: number }[]
  fields: Omit<Strict<Schemas['AnalysisFields']>, 'cgpa'> & {
    cgpa: Strict<Schemas['AnalysisCgpa']> | null
  }
}

export type AnalysisDetail = Omit<
  Strict<Schemas['AnalysisDetail']>,
  'result' | 'edits' | 'text' | 'outdated' | 'sourceFile' | 'effective'
> & {
  /** What counts after the student's edits; bestFit is missing on older API builds. */
  effective: Omit<Strict<Schemas['EffectiveAnalysis']>, 'bestFit'> & { bestFit?: BestFitRole[] }
  /** The uploaded file the text came from; null for pasted text or after the file was deleted. */
  sourceFile?: SourceFile | null
  /** True when the analyzer is newer than the one that made this analysis. Absent on older API builds. */
  outdated?: boolean
  /** The resume text as submitted. */
  text: string
  result: ResumeResult
  /** Null until the student confirms, removes or adds a skill. */
  edits: SkillEdits | null
}

export type AnalysisSummary = Omit<Strict<Schemas['AnalysisSummary']>, 'topRole' | 'topScore'> & {
  topRole: TargetRole | null
  topScore: number | null
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  totalItems: number
  totalPages: number
}

export type RoleSkill = Strict<Schemas['RoleSkillResponse']>
export type RoleDefinition = Omit<Strict<Schemas['RoleResponse']>, 'group'> & {
  /** Technical or non-technical. Missing only on API builds from before roles were grouped. */
  group?: RoleGroup
}
export type SkillDefinition = Strict<Schemas['SkillResponse']>

/** The role slugs a student has marked as interests. */
export interface CareerInterests {
  roleSlugs: string[]
}

/** How sure the advisor is that the student could aim for a role. */
export type AdviceFit = 'strong' | 'possible' | 'stretch'

/** One checked reason. Every skill id and the quotation come from the student's own analysis. */
export interface AdviceReason {
  text: string
  skillIds: string[]
  quote: string | null
}

export interface AdviceSkillToBuild {
  name: string
  skillId: string | null
}

export interface RoleRecommendation {
  title: string
  /** A catalogue role id, or "outside_catalogue". */
  catalogueRoleId: string
  fit: AdviceFit
  /** The level the model asked for, when it was lowered to agree with the rule engine's readiness. */
  downgradedFrom: AdviceFit | null
  reasons: AdviceReason[]
  skillsToBuild: AdviceSkillToBuild[]
}

export const OUTSIDE_CATALOGUE = 'outside_catalogue'

export interface RoleAdvice {
  /** ok, or why there is none: disabled, unavailable, or rate_limited (the model provider's limit). */
  status: 'ok' | 'disabled' | 'unavailable' | 'rate_limited'
  recommendations: RoleRecommendation[]
  /** Recommendations the model wrote that failed the checks and were removed. */
  dropped: number
  /** Recommendations whose fit level was lowered to agree with the readiness. */
  downgraded?: number
  provider: string | null
  model: string | null
}

/** The career advice card's data: whether advice is available, the saved advice and the calls left. */
export interface RoleAdviceView {
  enabled: boolean
  advice: RoleAdvice | null
  generatedAt: string | null
  remainingToday: number
  dailyLimit: number
}

export interface AnalyzeInput {
  text: string
  targetRoles: string[]
  /** The uploaded file the (reviewed) text came from. */
  fileId?: string
}

/** An uploaded resume file, as shown to its owner. */
export interface SourceFile {
  id: string
  name: string
  contentType: string
  sizeBytes: number
  /** text, ocr, docx, image or mixed. */
  method: string
  pageCount: number
  /** Mean OCR confidence, 0 to 100; null when nothing was read with OCR. */
  ocrConfidence: number | null
  createdAt: string
}

export interface ExtractedPage {
  page: number
  method: string
  characters: number
  confidence: number | null
  note: string | null
}

/** A line the OCR was unsure about, exactly as it appears in the extracted text. */
export interface LowConfidenceLine {
  page: number
  text: string
  confidence: number
}

/** What was read from an uploaded file. */
export interface Extraction {
  text: string
  fileType: string
  method: string
  pageCount: number
  ocrConfidence: number | null
  pages: ExtractedPage[]
  lowConfidenceLines: LowConfidenceLine[]
}

export interface UploadedFile {
  file: SourceFile
  extraction: Extraction
}

/** What the browser may send (the API checks the real type from the first bytes). */
export const UPLOAD_ACCEPT = '.pdf,.docx,.png,.jpg,.jpeg,.webp'
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

export interface SkillEditsInput {
  confirmedSkillIds: string[]
  removedSkillIds: string[]
  addedSkillIds: string[]
}

export const MIN_TEXT = 200
export const MAX_TEXT = 20_000
export const MAX_ROLES = 30

/** How a job description asks for a skill, and how the resume answers it. */
export type JdLevel = 'must' | 'nice'
export type JdStatus = 'matched' | 'partial' | 'missing'

export interface JdRequirement {
  skillId: string
  name: string
  category: string
  level: JdLevel
  status: JdStatus
  strength: number
  /** jdText.slice(start, end) === matchedText */
  start: number
  end: number
  matchedText: string
  sentence: string
  sentenceStart: number
  /** The resume sentence most similar to `sentence`. Missing when the meaning-level layer is off. */
  semanticBest?: { sentence: string; start: number; end: number; similarity: number } | null
}

export interface JdMatchResult {
  engineVersion: string
  taxonomyVersion: string
  matchPercent: number
  earned: number
  maximum: number
  requirements: JdRequirement[]
  extra: { skillId: string; name: string }[]
  /** Meaning-level similarity of the whole resume and the whole job description, 0 to 1. */
  semanticSimilarity?: number | null
}

export interface JdMatchSummary {
  id: string
  createdAt: string
  matchPercent: number
  matched: number
  partial: number
  missing: number
  total: number
  preview: string
}

export interface JdMatchDetail {
  id: string
  analysisId: string
  createdAt: string
  text: string
  result: JdMatchResult
}

export const MIN_JD = 200
export const MAX_JD = 8_000
