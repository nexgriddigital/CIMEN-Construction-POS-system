import { useCallback, useEffect, useRef, useState } from 'react';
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
import { WelcomeTransition } from './components/WelcomeTransition';
import { PosStoreProvider, usePosStore } from './context/PosStoreContext';
import { AppSection, StaffUser } from './types/pos';

function PosAppShell() {
  const { activeStaff, authChecked, hasStoredOperatorSession, isLoadingData, workspace } = usePosStore();
  const [section, setSection] = useState<AppSection>('dashboard');
  const [welcomeOperator, setWelcomeOperator] = useState<StaffUser | null>(null);
  const sawAuthGateRef = useRef(false);

  const isShowingFullLoader =
    !authChecked || (isLoadingData && !activeStaff && hasStoredOperatorSession);

  useEffect(() => {
    if (!isShowingFullLoader && !activeStaff) {
      sawAuthGateRef.current = true;
    }
  }, [isShowingFullLoader, activeStaff]);

  useEffect(() => {
    if (activeStaff && sawAuthGateRef.current) {
      sawAuthGateRef.current = false;
      setWelcomeOperator(activeStaff);
    } else if (!activeStaff && welcomeOperator) {
      setWelcomeOperator(null);
    }
  }, [activeStaff, welcomeOperator]);

  const handleWelcomeComplete = useCallback(() => {
    setWelcomeOperator(null);
  }, []);

  if (isShowingFullLoader) {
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

  const activeWelcomeUser =
    welcomeOperator ?? (sawAuthGateRef.current ? activeStaff : null);

  return (
    <>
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

      {activeWelcomeUser && (
        <WelcomeTransition
          key={activeWelcomeUser.id}
          user={activeWelcomeUser}
          workspaceName={workspace.name}
          onComplete={handleWelcomeComplete}
        />
      )}
    </>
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
