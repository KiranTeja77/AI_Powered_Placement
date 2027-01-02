/**
 * The feature flag keys the web app uses. They match `feature_flag.key` in the database. Screens and
 * nav items name the flag they belong to; the API answers which flags are on for the user's role.
 */
export const FEATURE = {
  resumeAnalyzer: 'resume.analyzer',
  resumeJdMatch: 'resume.jd_match',
  resumeAiInsights: 'resume.ai_insights',
  resumeAiAdvice: 'resume.ai_advice',
  resumeBestFit: 'resume.best_fit',
  resumeUpload: 'resume.upload',
  careerInterests: 'career.interests',
  adminCharts: 'admin.charts',
  adminAudit: 'admin.audit',
  adminSettings: 'admin.settings',
  adminDepartments: 'admin.departments',
  questionBank: 'assessments.question_bank',
  mockTests: 'assessments.mock_tests',
  results: 'assessments.results',
  codingPractice: 'coding.practice',
  codingAuthoring: 'coding.authoring',
  codingInTests: 'coding.in_assessments',
  proctoring: 'proctoring.monitoring',
  proctoringReview: 'proctoring.review',
  cameraCheck: 'proctoring.camera_check',
  catalogue: 'learning.catalogue',
  roadmap: 'learning.roadmap',
  recommendations: 'learning.recommendations',
  aiPlan: 'learning.ai_plan',
  interviews: 'interviews.mock',
  voiceAnswers: 'interviews.voice',
  mentorAssignment: 'mentoring.assignments',
  mentoring: 'mentoring.faculty',
  academicImport: 'tp.academic_import',
  drives: 'tp.drives',
  shortlists: 'tp.shortlists',
  placements: 'tp.placements',
  analytics: 'tp.analytics',
  recruiterPortal: 'recruiter.portal',
  notifications: 'notifications.inbox',
  notificationEmails: 'notifications.email',
} as const

export type FeatureKey = (typeof FEATURE)[keyof typeof FEATURE]
