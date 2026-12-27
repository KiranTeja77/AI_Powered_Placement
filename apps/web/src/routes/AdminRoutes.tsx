import { Route, Routes } from 'react-router'
import { RolePlaceholder } from '@/app/RolePlaceholder'
import { FeatureRoute } from '@/features/flags/FeatureGate'
import { FEATURE } from '@/features/flags/keys'
import AuditPage from '@/features/admin/audit/AuditPage'
import FeaturesPage from '@/features/admin/features/FeaturesPage'
import DepartmentsPage from '@/features/admin/departments/DepartmentsPage'
import AdminOverviewPage from '@/features/admin/overview/AdminOverviewPage'
import RolesPage from '@/features/admin/roles/RolesPage'
import SettingsPage from '@/features/admin/settings/SettingsPage'
import UsersPage from '@/features/admin/users/UsersPage'

/** Every admin screen. Loaded as one chunk, only for admins. Paths are relative to /admin. */
export default function AdminRoutes() {
  return (
    <Routes>
      <Route index element={<AdminOverviewPage />} />
      <Route path="users" element={<UsersPage />} />
      <Route path="departments" element={<DepartmentsPage />} />
      <Route path="roles" element={<RolesPage />} />
      <Route path="features" element={<FeaturesPage />} />
      <Route
        path="audit"
        element={
          <FeatureRoute flag={FEATURE.adminAudit}>
            <AuditPage />
          </FeatureRoute>
        }
      />
      <Route
        path="settings"
        element={
          <FeatureRoute flag={FEATURE.adminSettings}>
            <SettingsPage />
          </FeatureRoute>
        }
      />
      <Route path="*" element={<RolePlaceholder />} />
    </Routes>
  )
}
