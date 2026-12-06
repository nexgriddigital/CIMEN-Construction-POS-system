import { useState } from 'react';
import { ActivitiesView } from './components/ActivitiesView';
import { AuthGate } from './components/AuthGate';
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
      <div className="min-h-screen bg-[#EEEEEE] flex items-center justify-center p-6">
        <div className="bg-white border border-[#D6D8DC] rounded-lg px-6 py-5 text-sm text-[#373A40]">
          Loading CIMEN Construction POS workspace...
        </div>
      </div>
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
