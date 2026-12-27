import { Route, Routes } from 'react-router'
import { RolePlaceholder } from '@/app/RolePlaceholder'
import { FeatureRoute } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import RecruiterDrivePage from '@/features/recruiter/RecruiterDrivePage'
import RecruiterOverviewPage from '@/features/recruiter/RecruiterOverviewPage'

/** Every recruiter screen. Loaded as one chunk, only for recruiters. Paths are relative to /r. */
export default function RecruiterRoutes() {
  return (
    <Routes>
      <Route index element={<RecruiterOverviewPage />} />
      <Route
        path="drives/:id"
        element={
          <FeatureRoute flag={FEATURE.recruiterPortal}>
            <RecruiterDrivePage />
          </FeatureRoute>
        }
      />
      <Route path="*" element={<RolePlaceholder />} />
    </Routes>
  )
}
