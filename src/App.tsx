import { Navigate, Route, Routes } from "react-router-dom";
import { Shell } from "@/components/shell";
import { OverviewPage } from "@/pages/Overview";
import { AccessHomePage } from "@/pages/AccessHome";
import { UserDetailPage, UsersPage } from "@/pages/Users";
import { GroupDetailPage, GroupsPage } from "@/pages/Groups";
import { SiteDetailPage, SitesPage } from "@/pages/Sites";
import { MirrorPage } from "@/pages/Mirror";
import { TrailPage } from "@/pages/Trail";
import { LensPage } from "@/pages/Lens";
import { SweepPage } from "@/pages/Sweep";
import { OutsiderPage } from "@/pages/Outsider";
import { ExposurePage } from "@/pages/Exposure";
import { ActivityPage, ContentPage, FilesPage, InactivityPage, PoliciesPage, StoragePage } from "@/pages/DataPages";
import { AlertsPage, LifecyclePage, ProvisioningPage, ReviewDetailPage, ReviewsPage, RolesPage } from "@/pages/GovernPages";
import { ReportsPage } from "@/pages/Reports";
import { DataStatusPage, SettingsPage, TenantsPage } from "@/pages/SettingsPages";
import { EmptyState } from "@/components/kit";
import { Link } from "react-router-dom";

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/access" element={<AccessHomePage />} />
        <Route path="/access/users" element={<UsersPage />} />
        <Route path="/access/users/:id" element={<UserDetailPage />} />
        <Route path="/access/groups" element={<GroupsPage />} />
        <Route path="/access/groups/:id" element={<GroupDetailPage />} />
        <Route path="/access/sites" element={<SitesPage />} />
        <Route path="/access/sites/:id" element={<SiteDetailPage />} />
        <Route path="/access/mirror" element={<MirrorPage />} />
        <Route path="/access/trail" element={<TrailPage />} />
        <Route path="/access/lens" element={<LensPage />} />
        <Route path="/access/sweep" element={<SweepPage />} />
        <Route path="/access/outsider" element={<OutsiderPage />} />
        <Route path="/access/exposure" element={<ExposurePage />} />
        <Route path="/data" element={<ContentPage />} />
        <Route path="/data/activity" element={<ActivityPage />} />
        <Route path="/data/files" element={<FilesPage />} />
        <Route path="/data/inactivity" element={<InactivityPage />} />
        <Route path="/data/storage" element={<StoragePage />} />
        <Route path="/data/policies" element={<PoliciesPage />} />
        <Route path="/govern/reviews" element={<ReviewsPage />} />
        <Route path="/govern/reviews/:id" element={<ReviewDetailPage />} />
        <Route path="/govern/provisioning" element={<ProvisioningPage />} />
        <Route path="/govern/lifecycle" element={<LifecyclePage />} />
        <Route path="/govern/alerts" element={<AlertsPage />} />
        <Route path="/govern/roles" element={<RolesPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/settings/tenants" element={<TenantsPage />} />
        <Route path="/settings/data-status" element={<DataStatusPage />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="*" element={<EmptyState title="This page is not in OneGovern" body="Use search or the sidebar to get back to a known view." action={<Link className="text-sm font-medium text-brand" to="/">Back to overview</Link>} />} />
      </Route>
    </Routes>
  );
}
