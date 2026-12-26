import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientDetailPage } from './pages/ClientDetailPage';
import { TherapistsPage } from './pages/TherapistsPage';
import { BookingsPage } from './pages/BookingsPage';
import { SessionsPage } from './pages/SessionsPage';
import { PackagesPage } from './pages/PackagesPage';
import { PackageDetailPage } from './pages/PackageDetailPage';
import { BillingPage } from './pages/BillingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { usePhysioStore } from './store/usePhysioStore';
import { ROLES } from './data/roles';
import { EmptyState, Button } from './components/ui/Primitives';

function RoleGuard({
  module,
  children,
}: {
  module: keyof (typeof ROLES)['centre_manager']['permissions'];
  children: ReactNode;
}) {
  const activeRole = usePhysioStore((s) => s.activeRole);
  const setRole = usePhysioStore((s) => s.setRole);
  const roleDef = ROLES[activeRole];
  if (roleDef.permissions[module]?.read === false) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-5 w-5 text-amber-600" />}
        title={`Access restricted for ${roleDef.label}`}
        description="This simulated demo role does not have read permission for this module. Switch back to Centre Manager in the top header to access it."
        action={
          <Button size="sm" onClick={() => setRole('centre_manager')}>
            Switch to Centre Manager
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/clients" element={<RoleGuard module="clients"><ClientsPage /></RoleGuard>} />
          <Route path="/clients/:id" element={<RoleGuard module="clients"><ClientDetailPage /></RoleGuard>} />
          <Route path="/therapists" element={<RoleGuard module="therapists"><TherapistsPage /></RoleGuard>} />
          <Route path="/bookings" element={<RoleGuard module="bookings"><BookingsPage /></RoleGuard>} />
          <Route path="/sessions" element={<RoleGuard module="sessions"><SessionsPage /></RoleGuard>} />
          <Route path="/packages" element={<RoleGuard module="packages"><PackagesPage /></RoleGuard>} />
          <Route path="/packages/:id" element={<RoleGuard module="packages"><PackageDetailPage /></RoleGuard>} />
          <Route path="/billing" element={<RoleGuard module="billing"><BillingPage /></RoleGuard>} />
          <Route path="/reports" element={<RoleGuard module="reports"><ReportsPage /></RoleGuard>} />
          <Route path="/settings" element={<RoleGuard module="settings"><SettingsPage /></RoleGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
