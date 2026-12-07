import { useState } from 'react';
import { ActivitiesView } from './components/ActivitiesView';
import { AuthGate } from './components/AuthGate';
import { CimenLoader } from './components/CimenLoader';
import { CreditSalesView } from './components/CreditSalesView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView } from './components/InventoryView';
import { PosTerminal } from './components/PosTerminal';
import { PurchasesView } from './components/PurchasesView';
import { ReportsView } from './components/ReportsView';
import { SidebarLayout } from './components/SidebarLayout';
import { StaffManagementView } from './components/StaffManagementView';
import { PosStoreProvider, usePosStore } from './context/PosStoreContext';
import { AppSection } from './types/pos';

function PosAppShell() {
  const { activeStaff, authChecked, hasStoredOperatorSession, isLoadingData } = usePosStore();
  const [section, setSection] = useState<AppSection>('dashboard');

  if (!authChecked || (isLoadingData && !activeStaff && hasStoredOperatorSession)) {
    return (
      <CimenLoader
        variant="fullscreen"
        message={
          !authChecked
            ? 'Initializing POS workspace...'
            : 'Restoring operator session and inventory ledger...'
        }
      />
    );
  }

  if (!activeStaff) {
    return <AuthGate />;
  }

  return (
    <SidebarLayout activeSection={section} onSelectSection={setSection}>
      {section === 'dashboard' && <DashboardView onNavigate={setSection} />}
      {section === 'activities' && <ActivitiesView onNavigate={setSection} />}
      {section === 'pos' && <PosTerminal />}
      {section === 'inventory' && <InventoryView />}
      {section === 'purchases' && <PurchasesView />}
      {section === 'expenses' && <ExpensesView />}
      {section === 'credit' && <CreditSalesView />}
      {section === 'reports' && <ReportsView />}
      {section === 'staff' && <StaffManagementView />}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PosStoreProvider>
        <PosAppShell />
      </PosStoreProvider>
    </ErrorBoundary>
  );
}
