import { Route, Routes } from 'react-router'
import { RolePlaceholder } from '@/app/RolePlaceholder'
import { FeatureRoute } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import CareerPage from '@/features/career/CareerPage'
import AnalysisPage from '@/features/resume/AnalysisPage'
import ResumePage from '@/features/resume/ResumePage'
import AssessmentsPage from '@/features/student/assessments/AssessmentsPage'
import StartPage from '@/features/student/assessments/StartPage'
import TakePage from '@/features/student/assessments/TakePage'
import DrivePage from '@/features/student/drives/DrivePage'
import DrivesPage from '@/features/student/drives/DrivesPage'
import FeedbackPage from '@/features/student/misc/FeedbackPage'
import InterviewsPage from '@/features/student/misc/InterviewsPage'
import OnboardingPage from '@/features/student/onboarding/OnboardingPage'
import OverviewPage from '@/features/student/overview/OverviewPage'
import CodingPage from '@/features/student/practice/CodingPage'
import ProblemListPage from '@/features/student/practice/ProblemListPage'
import ProfilePage from '@/features/student/profile/ProfilePage'
import ProgressPage from '@/features/student/progress/ProgressPage'
import ResultPage from '@/features/student/results/ResultPage'
import RoadmapPage from '@/features/student/roadmap/RoadmapPage'
import LessonPage from '@/features/student/training/LessonPage'
import TrackPage from '@/features/student/training/TrackPage'

/** Every student screen. Loaded as one chunk, only for students. Paths are relative to /s. */
export default function StudentRoutes() {
  return (
    <Routes>
      <Route index element={<OverviewPage />} />
      <Route
        path="onboarding"
        element={
          <FeatureRoute flag={FEATURE.resumeAnalyzer}>
            <FeatureRoute flag={FEATURE.careerInterests}>
              <OnboardingPage />
            </FeatureRoute>
          </FeatureRoute>
        }
      />
      <Route path="profile" element={<ProfilePage />} />
      <Route
        path="roadmap"
        element={
          <FeatureRoute flag={FEATURE.roadmap}>
            <RoadmapPage />
          </FeatureRoute>
        }
      />
      <Route
        path="training/technical"
        element={
          <FeatureRoute flag={FEATURE.catalogue}>
            <TrackPage kind="technical" />
          </FeatureRoute>
        }
      />
      <Route
        path="training/non-technical"
        element={
          <FeatureRoute flag={FEATURE.catalogue}>
            <TrackPage kind="non-technical" />
          </FeatureRoute>
        }
      />
      <Route
        path="training/:topic/:lesson"
        element={
          <FeatureRoute flag={FEATURE.catalogue}>
            <LessonPage />
          </FeatureRoute>
        }
      />
      <Route
        path="practice"
        element={
          <FeatureRoute flag={FEATURE.codingPractice}>
            <ProblemListPage />
          </FeatureRoute>
        }
      />
      <Route
        path="practice/coding/:id"
        element={
          <FeatureRoute flag={FEATURE.codingPractice}>
            <CodingPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <AssessmentsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments/:id/start"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <StartPage />
          </FeatureRoute>
        }
      />
      <Route
        path="assessments/:id/take"
        element={
          <FeatureRoute flag={FEATURE.mockTests}>
            <TakePage />
          </FeatureRoute>
        }
      />
      <Route
        path="results/:attemptId"
        element={
          <FeatureRoute flag={FEATURE.results}>
            <ResultPage />
          </FeatureRoute>
        }
      />
      <Route
        path="progress"
        element={
          <FeatureRoute flag={FEATURE.results}>
            <ProgressPage />
          </FeatureRoute>
        }
      />
      <Route
        path="interviews"
        element={
          <FeatureRoute flag={FEATURE.interviews}>
            <InterviewsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives"
        element={
          <FeatureRoute flag={FEATURE.drives}>
            <DrivesPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives/:id"
        element={
          <FeatureRoute flag={FEATURE.drives}>
            <DrivePage />
          </FeatureRoute>
        }
      />
      <Route
        path="feedback"
        element={
          <FeatureRoute flag={FEATURE.mentoring}>
            <FeedbackPage />
          </FeatureRoute>
        }
      />
      <Route
        path="resume"
        element={
          <FeatureRoute flag={FEATURE.resumeAnalyzer}>
            <ResumePage />
          </FeatureRoute>
        }
      />
      <Route
        path="resume/:id"
        element={
          <FeatureRoute flag={FEATURE.resumeAnalyzer}>
            <AnalysisPage />
          </FeatureRoute>
        }
      />
      <Route
        path="career"
        element={
          <FeatureRoute flag={FEATURE.careerInterests}>
            <CareerPage />
          </FeatureRoute>
        }
      />
      <Route path="*" element={<RolePlaceholder />} />
    </Routes>
  )
}
