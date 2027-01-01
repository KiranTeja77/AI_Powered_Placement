import { Route, Routes } from 'react-router'
import { RolePlaceholder } from '@/app/RolePlaceholder'
import { FeatureRoute } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import ProblemFormPage from '@/features/coding-authoring/ProblemFormPage'
import ProblemsPage from '@/features/coding-authoring/ProblemsPage'
import AssessmentBuilderPage from '@/features/faculty/assessments/AssessmentBuilderPage'
import AssessmentResultsPage from '@/features/faculty/assessments/AssessmentResultsPage'
import AssessmentsListPage from '@/features/faculty/assessments/AssessmentsListPage'
import MentoringPage from '@/features/faculty/mentoring/MentoringPage'
import FacultyOverviewPage from '@/features/faculty/overview/FacultyOverviewPage'
import ProctoringPage from '@/features/faculty/proctoring/ProctoringPage'
import QuestionFormPage from '@/features/faculty/questions/QuestionFormPage'
import QuestionsPage from '@/features/faculty/questions/QuestionsPage'
import Student360Page from '@/features/faculty/students/Student360Page'
import StudentsPage from '@/features/faculty/students/StudentsPage'

/** Every faculty screen. Loaded as one chunk, only for faculty. Paths are relative to /f. */
export default function FacultyRoutes() {
  return (
    <Routes>
      <Route index element={<FacultyOverviewPage />} />
      <Route
        path="problems"
        element={
          <FeatureRoute flag={FEATURE.codingAuthoring}>
            <ProblemsPage base="/f/problems" home="/f" />
          </FeatureRoute>
        }
      />
      <Route
        path="problems/new"
        element={
          <FeatureRoute flag={FEATURE.codingAuthoring}>
            <ProblemFormPage base="/f/problems" home="/f" />
          </FeatureRoute>
        }
      />
      <Route
        path="problems/:id"
        element={
          <FeatureRoute flag={FEATURE.codingAuthoring}>
            <ProblemFormPage base="/f/problems" home="/f" />
          </FeatureRoute>
        }
      />
      <Route
        path="students"
        element={
          <FeatureRoute flag={FEATURE.mentoring}>
            <StudentsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="students/:id"
        element={
          <FeatureRoute flag={FEATURE.mentoring}>
            <Student360Page />
          </FeatureRoute>
        }
      />
      <Route
        path="mentoring"
        element={
          <FeatureRoute flag={FEATURE.mentoring}>
            <MentoringPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <AssessmentsListPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments/:id/results"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <AssessmentResultsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments/:id"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <AssessmentBuilderPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments/new"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <AssessmentBuilderPage />
          </FeatureRoute>
        }
      />
      <Route
        path="proctoring"
        element={
          <FeatureRoute flag={FEATURE.proctoringReview}>
            <ProctoringPage />
          </FeatureRoute>
        }
      />
      <Route
        path="questions"
        element={
          <FeatureRoute flag={FEATURE.questionBank}>
            <QuestionsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="questions/new"
        element={
          <FeatureRoute flag={FEATURE.questionBank}>
            <QuestionFormPage />
          </FeatureRoute>
        }
      />
      <Route
        path="questions/:id"
        element={
          <FeatureRoute flag={FEATURE.questionBank}>
            <QuestionFormPage />
          </FeatureRoute>
        }
      />
      <Route path="*" element={<RolePlaceholder />} />
    </Routes>
  )
}
