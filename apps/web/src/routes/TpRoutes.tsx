import { Route, Routes } from 'react-router'
import { RolePlaceholder } from '@/app/RolePlaceholder'
import { FeatureRoute } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import AnalyticsPage from '@/features/tp/analytics/AnalyticsPage'
import DriveFormPage from '@/features/tp/drives/DriveFormPage'
import EligibilityPage from '@/features/tp/drives/EligibilityPage'
import ShortlistPage from '@/features/tp/drives/ShortlistPage'
import TpDrivesPage from '@/features/tp/drives/TpDrivesPage'
import ImportPage from '@/features/tp/import/ImportPage'
import TpOverviewPage from '@/features/tp/overview/TpOverviewPage'
import PlacementsPage from '@/features/tp/placements/PlacementsPage'

/** Every T&P screen, and the charting library only they use. Paths are relative to /tp. */
export default function TpRoutes() {
  return (
    <Routes>
      <Route index element={<TpOverviewPage />} />
      <Route
        path="analytics"
        element={
          <FeatureRoute flag={FEATURE.analytics}>
            <AnalyticsPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives"
        element={
          <FeatureRoute flag={FEATURE.drives}>
            <TpDrivesPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives/new"
        element={
          <FeatureRoute flag={FEATURE.drives}>
            <DriveFormPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives/:id/eligibility"
        element={
          <FeatureRoute flag={FEATURE.drives}>
            <EligibilityPage />
          </FeatureRoute>
        }
      />
      <Route
        path="drives/:id/shortlist"
        element={
          <FeatureRoute flag={FEATURE.shortlists}>
            <ShortlistPage />
          </FeatureRoute>
        }
      />
      <Route
        path="academic-import"
        element={
          <FeatureRoute flag={FEATURE.academicImport}>
            <ImportPage />
          </FeatureRoute>
        }
      />
      <Route
        path="placements"
        element={
          <FeatureRoute flag={FEATURE.placements}>
            <PlacementsPage />
          </FeatureRoute>
        }
      />
      <Route path="*" element={<RolePlaceholder />} />
    </Routes>
  )
}
