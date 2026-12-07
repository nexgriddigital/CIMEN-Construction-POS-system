import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  githubProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
  registerSecondaryFirebaseEmailAccount,
} from '../firebase';
import {
  AuthorizedEmailRecord,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  CreditStatus,
  DEFAULT_CURRENCY,
  DeviceSession,
  ExpenseCategory,
  ExpenseRecord,
  InventoryItem,
  PurchaseLineItem,
  PurchaseRecord,
  SaleLineItem,
  SaleRecord,
  StaffRole,
  StaffUser,
  VAT_RATE,
  WORKSPACE_ID,
  WorkspaceConfig,
} from '../types/pos';
import {
  createSeedStaff,
  SEED_EXPENSES,
  SEED_INVENTORY,
  SEED_PURCHASES,
  SEED_SALES,
} from '../data/seedData';
import {
  applyPurchaseInventoryUpdate,
  applySaleInventoryDeduction,
  computeCreditPaymentUpdate,
  generateSafeId,
  roundMoney,
  sanitizeText,
  todayIsoDate,
  validateSaleCheckoutInput,
} from '../utils/posMath';
import { hashPassword, verifyPassword } from '../utils/crypto';
import {
  extractNonSeedRecordsForCloudMigration,
  hydrateCloudRecord,
  LocalStoreMigrationCandidate,
  normalizeAllowedEmails,
  normalizeCloudEmail,
  sortAuthorizedEmails,
  sortDeviceSessions,
  sortExpenseRecords,
  sortInventoryItems,
  sortPurchaseRecords,
  sortSalesRecords,
  sortStaffUsers,
} from '../utils/cloudSync';
import {
  filterVisibleStaff,
  formatCloudAuthError,
  getTransactionAttribution,
  HIDDEN_SYSTEM_OPERATOR,
  HIDDEN_SYSTEM_OPERATOR_ID,
  isHiddenOperator,
  isReservedHiddenUsername,
  OperatorRegistrationInput,
  resolveOperatorLoginMatch,
  validateOperatorCredentials,
  validateOperatorRegistration,
} from '../utils/authHelpers';

const LOCAL_STORAGE_KEY = 'cimen_pos_store_v1';
const SESSION_STORAGE_KEY = 'cimen_pos_operator_session_v1';
const DEVICE_ID_STORAGE_KEY = 'cimen_pos_device_id_v1';
const BROADCAST_CHANNEL_NAME = 'cimen-pos-cross-tab-sync';

export type SyncMode = 'cloud' | 'local';

interface LocalSnapshotState {
  workspace: WorkspaceConfig;
  authorizedEmails: AuthorizedEmailRecord[];
  staff: StaffUser[];
  deviceSessions: DeviceSession[];
  inventory: InventoryItem[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
}

interface ActiveOperatorSession {
  staffId: string;
  sessionId: string;
  sessionEpoch: number;
}

export interface CreateSaleInput {
  saleType: 'cash' | 'credit';
  items: SaleLineItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  costTotal: number;
  paymentMethod: string;
  initialDeposit?: number;
  customerName?: string;
  customerPhone?: string;
  customerSite?: string;
  dueDate?: string;
  saleDate: string;
}

export interface CreatePurchaseInput {
  invoiceNumber: string;
  supplierName: string;
  isCogs: boolean;
  items: PurchaseLineItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  notes?: string;
  purchaseDate: string;
}

export interface CreateExpenseInput {
  category: ExpenseCategory;
  payee: string;
  referenceNumber?: string;
  description?: string;
  amount: number;
  expenseDate: string;
}

export interface BulkInventoryImportEntry {
  action: 'create' | 'update';
  item: InventoryItem;
}

interface PosStoreContextValue {
  firebaseUser: FirebaseUser | null;
  authChecked: boolean;
  syncMode: SyncMode;
  workspaceAuthorized: boolean;
  cloudError: string | null;
  cloudPopupBlocked: boolean;
  isConnectingCloud: boolean;
  isLoadingData: boolean;
  hasStoredOperatorSession: boolean;
  previewEntered: boolean;
  localDemoApproved: boolean;
  enableLocalDemoMode: () => void;
  enterLocalPreview: () => void;
  connectCloudSync: () => Promise<void>;
  connectGitHubSync: () => Promise<void>;
  retryCloudSync: () => void;
  disconnectCloudSync: () => Promise<void>;

  workspace: WorkspaceConfig;
  authorizedEmails: AuthorizedEmailRecord[];
  staff: StaffUser[];
  deviceSessions: DeviceSession[];
  inventory: InventoryItem[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];

  activeStaff: StaffUser | null;
  currentSessionId: string | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  loginStaff: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; notice?: string }>;
  registerStaffAccount: (
    input: OperatorRegistrationInput
  ) => Promise<{ ok: boolean; error?: string; notice?: string }>;
  requestPasswordReset: (
    email: string
  ) => Promise<{ ok: boolean; error?: string; notice?: string }>;
  logoutStaff: () => Promise<void>;

  // Inventory actions
  saveInventoryItem: (item: Omit<InventoryItem, 'id'> & { id?: string }) => Promise<void>;
  bulkImportInventoryItems: (
    entries: BulkInventoryImportEntry[]
  ) => Promise<{ created: number; updated: number }>;
  deleteInventoryItem: (itemId: string) => Promise<void>;

  // Sales & Credit actions
  recordSale: (input: CreateSaleInput) => Promise<{ ok: true; sale: SaleRecord } | { ok: false; error: string }>;
  recordCreditPayment: (
    saleId: string,
    amount: number,
    method: string,
    note: string
  ) => Promise<{ ok: boolean; error?: string }>;

  // Purchases actions
  recordPurchase: (input: CreatePurchaseInput) => Promise<void>;

  // Expenses actions
  recordExpense: (input: CreateExpenseInput) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;

  // Staff & Device actions
  createStaffUser: (input: {
    name: string;
    username: string;
    password: string;
    role: StaffRole;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateStaffUser: (input: {
    id: string;
    name: string;
    username: string;
    role: StaffRole;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  resetStaffPassword: (staffId: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  deleteStaffUser: (staffId: string) => Promise<{ ok: boolean; error?: string }>;
  removeStaffFromAllDevices: (staffId: string) => Promise<void>;
  deleteDeviceSession: (sessionId: string) => Promise<void>;
  clearInactiveDeviceSessions: () => Promise<void>;
  addAuthorizedEmail: (email: string, label: string) => Promise<{ ok: boolean; error?: string }>;
  removeAuthorizedEmail: (recordId: string, email: string) => Promise<void>;
}

const PosStoreContext = createContext<PosStoreContextValue | null>(null);

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && BLUEPRINT_LIMITS.ID_PATTERN.test(existing)) {
      return existing;
    }
    const created = generateSafeId('dev');
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateSafeId('dev');
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'POS Terminal';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Terminal';
  if (/Android/i.test(ua)) return 'Android Terminal';
  if (/Mac/i.test(ua)) return 'macOS Workstation';
  if (/Windows/i.test(ua)) return 'Windows POS Terminal';
  return 'Web POS Terminal';
}

const DEFAULT_WORKSPACE: WorkspaceConfig = {
  id: WORKSPACE_ID,
  name: 'CIMEN Construction & Construction Materials Supply',
  phone: '+251 911 71 54 87',
  vatRate: VAT_RATE,
  currency: DEFAULT_CURRENCY,
  ownerUid: 'local-owner',
  ownerEmail: BOOTSTRAP_ADMIN_EMAIL,
  allowedEmails: [BOOTSTRAP_ADMIN_EMAIL],
};

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function PosStoreProvider({ children }: { children: React.ReactNode }) {
  const isAutostartPreview =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [workspaceAuthorized, setWorkspaceAuthorized] = useState(true);
  const [syncRetryNonce, setSyncRetryNonce] = useState(0);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudPopupBlocked, setCloudPopupBlocked] = useState(false);
  const [isConnectingCloud, setIsConnectingCloud] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [localDemoApproved, setLocalDemoApproved] = useState<boolean>(isAutostartPreview);
  const [previewEntered, setPreviewEntered] = useState<boolean>(isAutostartPreview);

  const [workspace, setWorkspace] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE);
  const [authorizedEmails, setAuthorizedEmails] = useState<AuthorizedEmailRecord[]>([]);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [deviceSessions, setDeviceSessions] = useState<DeviceSession[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const [operatorSession, setOperatorSession] = useState<ActiveOperatorSession | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ActiveOperatorSession) : null;
    } catch {
      return null;
    }
  });
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const deviceIdRef = useRef<string>(getOrCreateDeviceId());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const seededLocalRef = useRef(false);
  const hasAutoStartedRef = useRef(false);
  const hasAttemptedAutoAuthRef = useRef(false);
  const connectingCloudRef = useRef(false);

  const syncMode: SyncMode = firebaseUser ? 'cloud' : 'local';

  // Persist active operator session to localStorage
  const persistOperatorSession = useCallback((next: ActiveOperatorSession | null) => {
    setOperatorSession(next);
    try {
      if (next) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Load / Save Local Preview state + BroadcastChannel cross-tab sync
  const writeLocalStore = useCallback(
    (next: LocalSnapshotState) => {
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        channelRef.current?.postMessage({ type: 'SYNC_STATE', payload: next });
      } catch {
        // ignore quota errors
      }
    },
    []
  );

  const applyLocalSnapshot = useCallback((snap: LocalSnapshotState) => {
    setWorkspace(snap.workspace);
    setAuthorizedEmails(snap.authorizedEmails);
    setStaff(snap.staff);
    setDeviceSessions(snap.deviceSessions);
    setInventory(snap.inventory);
    setSales(snap.sales);
    setPurchases(snap.purchases);
    setExpenses(snap.expenses);
  }, []);

  // Listen for Firebase Auth state and automatically connect device session to Firebase Cloud
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthChecked(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authChecked || firebaseUser || hasAttemptedAutoAuthRef.current) return;
    hasAttemptedAutoAuthRef.current = true;

    let active = true;
    const autoConnect = async () => {
      connectingCloudRef.current = true;
      setIsConnectingCloud(true);
      setCloudError(null);
      try {
        await setPersistence(auth, browserLocalPersistence).catch(() => {});
        await signInAnonymously(auth);
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to auto-connect Firebase Cloud sync.';
        setCloudError(`Automatic Firebase Cloud connection failed: ${msg}`);
      } finally {
        connectingCloudRef.current = false;
        if (active) setIsConnectingCloud(false);
      }
    };

    void autoConnect();
    return () => {
      active = false;
    };
  }, [authChecked, firebaseUser]);

  // Initialize Local Store + BroadcastChannel as offline/initial fallback when not yet connected to Firebase Cloud
  useEffect(() => {
    if (!authChecked) return;
    if (firebaseUser) return; // Cloud mode takes over

    let mounted = true;
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BROADCAST_CHANNEL_NAME) : null;
    channelRef.current = bc;

    const initLocal = async () => {
      setIsLoadingData(true);
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalSnapshotState;
          if (mounted) {
            applyLocalSnapshot(parsed);
          }
        } else if (!seededLocalRef.current) {
          seededLocalRef.current = true;
          const seedStaff = await createSeedStaff();
          const initial: LocalSnapshotState = {
            workspace: DEFAULT_WORKSPACE,
            authorizedEmails: [
              { id: 'auth-bootstrap', email: BOOTSTRAP_ADMIN_EMAIL, label: 'Owner' },
            ],
            staff: seedStaff,
            deviceSessions: [],
            inventory: SEED_INVENTORY,
            sales: SEED_SALES,
            purchases: SEED_PURCHASES,
            expenses: SEED_EXPENSES,
          };
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
          if (mounted) {
            applyLocalSnapshot(initial);
          }
        }
      } catch {
        const seedStaff = await createSeedStaff();
        const fallback: LocalSnapshotState = {
          workspace: DEFAULT_WORKSPACE,
          authorizedEmails: [
            { id: 'auth-bootstrap', email: BOOTSTRAP_ADMIN_EMAIL, label: 'Owner' },
          ],
          staff: seedStaff,
          deviceSessions: [],
          inventory: SEED_INVENTORY,
          sales: SEED_SALES,
          purchases: SEED_PURCHASES,
          expenses: SEED_EXPENSES,
        };
        if (mounted) {
          applyLocalSnapshot(fallback);
        }
      } finally {
        if (mounted) setIsLoadingData(false);
      }
    };

    void initLocal();

    if (bc) {
      bc.onmessage = (event) => {
        if (event.data?.type === 'SYNC_STATE' && event.data?.payload) {
          applyLocalSnapshot(event.data.payload as LocalSnapshotState);
        }
      };
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
        try {
          applyLocalSnapshot(JSON.parse(e.newValue) as LocalSnapshotState);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorage);
      bc?.close();
      channelRef.current = null;
    };
  }, [authChecked, firebaseUser, applyLocalSnapshot]);

  // Autostart bypass for verification (?autostart=1) logs in Master User Mekdes once on initial entry
  useEffect(() => {
    if (hasAutoStartedRef.current) return;
    if (!previewEntered || isLoadingData || staff.length === 0) return;
    if (typeof window === 'undefined') return;
    const isAutostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (!isAutostart) return;

    hasAutoStartedRef.current = true;
    if (operatorSession) return;

    const master = staff.find((s) => s.isMaster) ?? staff[0];
    if (master && master.active) {
      persistOperatorSession({
        staffId: master.id,
        sessionId: `${deviceIdRef.current}-${master.id}`,
        sessionEpoch: master.sessionEpoch,
      });
    }
  }, [previewEntered, isLoadingData, operatorSession, staff, persistOperatorSession]);

  // Helper to seed, migrate, or verify the single Firestore workspace on Cloud connect
  const bootstrapFirestoreWorkspace = useCallback(async (user: FirebaseUser): Promise<'ready' | 'unauthorized' | 'uninitialized'> => {
    const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
    const lowerEmail = normalizeCloudEmail(user.email);
    const isAutoCloudDevice = user.isAnonymous || lowerEmail === BOOTSTRAP_ADMIN_EMAIL;
    const baseAllowed = normalizeAllowedEmails([BOOTSTRAP_ADMIN_EMAIL, lowerEmail]);

    let wsSnap;
    try {
      wsSnap = await getDoc(wsRef);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
        console.warn('Firestore workspace doc check denied:', { code, msg, isAnonymous: user.isAnonymous });
        return isAutoCloudDevice ? 'uninitialized' : 'unauthorized';
      }
      handleFirestoreError(err, OperationType.GET, `workspaces/${WORKSPACE_ID}`);
    }

    if (!wsSnap.exists()) {
      if (!isAutoCloudDevice) {
        return 'uninitialized';
      }

      // Carry over any local preview data if present, otherwise use defaults
      let seedStaff = await createSeedStaff();
      let seedInv = SEED_INVENTORY;
      let seedSales = SEED_SALES;
      let seedPurchases = SEED_PURCHASES;
      let seedExpenses = SEED_EXPENSES;
      try {
        const rawLocal = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal) as LocalSnapshotState;
          if (Array.isArray(parsed.staff) && parsed.staff.length > 0) seedStaff = parsed.staff;
          if (Array.isArray(parsed.inventory) && parsed.inventory.length > 0) seedInv = parsed.inventory;
          if (Array.isArray(parsed.sales)) seedSales = parsed.sales;
          if (Array.isArray(parsed.purchases)) seedPurchases = parsed.purchases;
          if (Array.isArray(parsed.expenses)) seedExpenses = parsed.expenses;
        }
      } catch {
        // fallback to default seeds
      }

      const batch = writeBatch(db);
      batch.set(wsRef, {
        id: WORKSPACE_ID,
        name: 'CIMEN Construction & Construction Materials Supply',
        phone: '+251 911 71 54 87',
        vatRate: VAT_RATE,
        currency: DEFAULT_CURRENCY,
        ownerUid: user.uid,
        ownerEmail: lowerEmail || BOOTSTRAP_ADMIN_EMAIL,
        allowedEmails: baseAllowed,
        nextReceiptSeq: Math.max(1001, 1001 + seedSales.length),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'authorizedEmails', 'auth-bootstrap'), {
        id: 'auth-bootstrap',
        email: BOOTSTRAP_ADMIN_EMAIL,
        label: 'Workspace Owner',
        ownerUid: user.uid,
        allowedEmails: baseAllowed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const s of seedStaff) {
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'staff', s.id), {
          ...s,
          ownerUid: user.uid,
          allowedEmails: baseAllowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const item of seedInv) {
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'inventory', item.id), {
          ...stripUndefined(item as unknown as Record<string, unknown>),
          ownerUid: user.uid,
          allowedEmails: baseAllowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const sale of seedSales) {
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'sales', sale.id), {
          ...stripUndefined(sale as unknown as Record<string, unknown>),
          ownerUid: user.uid,
          allowedEmails: baseAllowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const pur of seedPurchases) {
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'purchases', pur.id), {
          ...stripUndefined(pur as unknown as Record<string, unknown>),
          ownerUid: user.uid,
          allowedEmails: baseAllowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const exp of seedExpenses) {
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'expenses', exp.id), {
          ...stripUndefined(exp as unknown as Record<string, unknown>),
          ownerUid: user.uid,
          allowedEmails: baseAllowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        try {
          localStorage.removeItem(LOCAL_STORAGE_KEY);
        } catch {
          // ignore storage cleanup failure
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}`);
      }
      return 'ready';
    }

    const wsData = wsSnap.data();
    const allowed = normalizeAllowedEmails(
      Array.isArray(wsData?.allowedEmails) ? (wsData.allowedEmails as string[]) : [],
      [BOOTSTRAP_ADMIN_EMAIL]
    );

    const queryEmail = lowerEmail || BOOTSTRAP_ADMIN_EMAIL;
    let authSnap;
    let staffSnap;
    try {
      authSnap = await getDocs(
        query(
          collection(db, 'workspaces', WORKSPACE_ID, 'authorizedEmails'),
          where('allowedEmails', 'array-contains', queryEmail)
        )
      );
      if (authSnap.empty && isAutoCloudDevice) {
        await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'authorizedEmails', 'auth-bootstrap'), {
          id: 'auth-bootstrap',
          email: BOOTSTRAP_ADMIN_EMAIL,
          label: 'Workspace Owner',
          ownerUid: user.uid,
          allowedEmails: allowed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      staffSnap = await getDocs(
        query(
          collection(db, 'workspaces', WORKSPACE_ID, 'staff'),
          where('allowedEmails', 'array-contains', queryEmail)
        )
      );
      if (staffSnap.empty && isAutoCloudDevice) {
        const seedStaff = await createSeedStaff();
        const batch = writeBatch(db);
        for (const s of seedStaff) {
          batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'staff', s.id), {
            ...s,
            ownerUid: user.uid,
            allowedEmails: allowed,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
        console.warn('Firestore workspace collection bootstrap denied:', { code, msg, isAnonymous: user.isAnonymous });
        return isAutoCloudDevice ? 'uninitialized' : 'unauthorized';
      }
      handleFirestoreError(err, OperationType.LIST, `workspaces/${WORKSPACE_ID}/staff`);
    }

    // One-time safe migration of any un-synced custom records created in localStorage before cloud auth became mandatory
    try {
      const rawLocal = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (rawLocal) {
        const parsedLocal = JSON.parse(rawLocal) as LocalStoreMigrationCandidate;
        const scopedCol = (colName: string) => {
          const ref = collection(db, 'workspaces', WORKSPACE_ID, colName);
          return query(ref, where('allowedEmails', 'array-contains', queryEmail));
        };
        const [invSnap, salesSnap, purSnap, expSnap] = await Promise.all([
          getDocs(scopedCol('inventory')),
          getDocs(scopedCol('sales')),
          getDocs(scopedCol('purchases')),
          getDocs(scopedCol('expenses')),
        ]);

        const migration = extractNonSeedRecordsForCloudMigration(parsedLocal, {
          authorizedEmails: new Set(authSnap.docs.map((d) => d.id)),
          staff: new Set(staffSnap.docs.map((d) => d.id)),
          inventory: new Set(invSnap.docs.map((d) => d.id)),
          sales: new Set(salesSnap.docs.map((d) => d.id)),
          purchases: new Set(purSnap.docs.map((d) => d.id)),
          expenses: new Set(expSnap.docs.map((d) => d.id)),
        });

        if (migration.totalCount > 0) {
          const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
          const pushOps = <T extends { id: string }>(colName: string, records: T[]) => {
            for (const rec of records) {
              ops.push((b) => {
                b.set(doc(db, 'workspaces', WORKSPACE_ID, colName, rec.id), {
                  ...stripUndefined(rec as unknown as Record<string, unknown>),
                  ownerUid: user.uid,
                  allowedEmails: allowed,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              });
            }
          };

          pushOps('authorizedEmails', migration.authorizedEmails);
          pushOps('staff', migration.staff);
          pushOps('inventory', migration.inventory);
          pushOps('sales', migration.sales);
          pushOps('purchases', migration.purchases);
          pushOps('expenses', migration.expenses);

          let batch = writeBatch(db);
          let count = 0;
          for (const op of ops) {
            if (count >= 400) {
              await batch.commit();
              batch = writeBatch(db);
              count = 0;
            }
            op(batch);
            count += 1;
          }
          if (count > 0) {
            await batch.commit();
          }
        }

        localStorage.removeItem(LOCAL_STORAGE_KEY);
      }
    } catch {
      // Do not block workspace connection if localStorage parsing fails
    }

    return 'ready';
  }, []);

  // Subscribe to Firestore collections in real time when signed in
  useEffect(() => {
    if (!authChecked || !firebaseUser) {
      setWorkspaceAuthorized(true);
      return;
    }

    let unsubscribers: Array<() => void> = [];
    let cancelled = false;

    const startSync = async () => {
      setIsLoadingData(true);
      setCloudError(null);
      try {
        const status = await bootstrapFirestoreWorkspace(firebaseUser);
        if (cancelled) return;

        if (status === 'unauthorized') {
          setWorkspaceAuthorized(false);
          setCloudError(
            `Google account "${firebaseUser.email}" is not yet authorized for this CIMEN workspace. Ask the Master Admin (Mekdes) to add "${firebaseUser.email}" under Users & Staff → Authorized Cross-Device Sync Accounts, then click Retry Sync.`
          );
          return;
        }

        if (status === 'uninitialized') {
          setWorkspaceAuthorized(false);
          setCloudError(
            `This CIMEN cloud workspace has not been initialized yet. Sign in once with the workspace owner Google account (${BOOTSTRAP_ADMIN_EMAIL}) on any device to initialize Firebase sync.`
          );
          return;
        }

        setWorkspaceAuthorized(true);
        setCloudPopupBlocked(false);

        const wsPath = `workspaces/${WORKSPACE_ID}`;
        const queryEmail = normalizeCloudEmail(firebaseUser.email) || BOOTSTRAP_ADMIN_EMAIL;

        let workspaceReady = false;
        let staffReady = false;
        let resolveInitialSync: (() => void) | null = null;
        const initialSyncPromise = new Promise<void>((resolve) => {
          resolveInitialSync = resolve;
        });
        const markInitialPartReady = (part: 'workspace' | 'staff' | 'force') => {
          if (part === 'workspace') workspaceReady = true;
          if (part === 'staff') staffReady = true;
          if (part === 'force' || (workspaceReady && staffReady)) {
            resolveInitialSync?.();
            resolveInitialSync = null;
          }
        };
        const fallbackTimer = setTimeout(() => {
          markInitialPartReady('force');
        }, 6000);

        unsubscribers.push(() => clearTimeout(fallbackTimer));

        unsubscribers.push(
          onSnapshot(
            doc(db, 'workspaces', WORKSPACE_ID),
            (snap) => {
              if (snap.exists()) {
                const d = snap.data();
                setWorkspace({
                  id: d.id,
                  name: d.name,
                  phone: d.phone ?? '+251 911 71 54 87',
                  vatRate: d.vatRate ?? VAT_RATE,
                  currency: d.currency ?? DEFAULT_CURRENCY,
                  ownerUid: d.ownerUid,
                  ownerEmail: d.ownerEmail,
                  allowedEmails: normalizeAllowedEmails(
                    Array.isArray(d.allowedEmails) ? (d.allowedEmails as string[]) : [],
                    [BOOTSTRAP_ADMIN_EMAIL]
                  ),
                  nextReceiptSeq:
                    typeof d.nextReceiptSeq === 'number' ? d.nextReceiptSeq : undefined,
                });
              }
              markInitialPartReady('workspace');
            },
            (err) => {
              markInitialPartReady('force');
              const code = (err as { code?: string })?.code ?? '';
              if (code === 'permission-denied') {
                setWorkspaceAuthorized(false);
                setCloudError(
                  `Access for "${queryEmail}" was revoked from the CIMEN workspace.`
                );
                return;
              }
              setCloudError(
                err instanceof Error ? err.message : 'Unable to sync workspace configuration.'
              );
            }
          )
        );

        const sub = <T,>(
          colName: string,
          setter: React.Dispatch<React.SetStateAction<T[]>>,
          sorter: (items: T[]) => T[],
          onInitial?: () => void
        ) => {
          const p = `${wsPath}/${colName}`;
          const colRef = collection(db, 'workspaces', WORKSPACE_ID, colName);
          const scopedQuery = query(colRef, where('allowedEmails', 'array-contains', queryEmail));
          let fired = false;
          const unsub = onSnapshot(
            scopedQuery,
            (snap) => {
              const items = snap.docs.map((d) =>
                hydrateCloudRecord<T>(d.data() as Record<string, unknown>)
              );
              setter(sorter(items));
              if (!fired) {
                fired = true;
                onInitial?.();
              }
            },
            (err) => {
              if (!fired) {
                fired = true;
                onInitial?.();
              }
              const code = (err as { code?: string })?.code ?? '';
              if (code === 'permission-denied') return;
              console.error(`Firestore listener error on ${p}:`, err);
            }
          );
          unsubscribers.push(unsub);
        };

        sub<AuthorizedEmailRecord>('authorizedEmails', setAuthorizedEmails, sortAuthorizedEmails);
        sub<StaffUser>('staff', setStaff, sortStaffUsers, () => markInitialPartReady('staff'));
        sub<DeviceSession>('deviceSessions', setDeviceSessions, sortDeviceSessions);
        sub<InventoryItem>('inventory', setInventory, sortInventoryItems);
        sub<SaleRecord>('sales', setSales, sortSalesRecords);
        sub<PurchaseRecord>('purchases', setPurchases, sortPurchaseRecords);
        sub<ExpenseRecord>('expenses', setExpenses, sortExpenseRecords);

        await initialSyncPromise;
      } catch (err) {
        if (!cancelled) {
          setCloudError(err instanceof Error ? err.message : 'Unable to connect to Cloud Sync.');
        }
      } finally {
        if (!cancelled) setIsLoadingData(false);
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      unsubscribers.forEach((u) => u());
    };
  }, [authChecked, firebaseUser, syncRetryNonce, bootstrapFirestoreWorkspace]);

  // Enforce Firebase Cloud sync & real-time cross-device session revocation
  useEffect(() => {
    if (!authChecked) return;
    if (!firebaseUser && !localDemoApproved && !isAutostartPreview && operatorSession) {
      persistOperatorSession(null);
    }
  }, [authChecked, firebaseUser, localDemoApproved, isAutostartPreview, operatorSession, persistOperatorSession]);

  const activeStaff = useMemo(() => {
    if (!firebaseUser && !localDemoApproved && !isAutostartPreview) return null;
    if (firebaseUser && !workspaceAuthorized) return null;
    if (!operatorSession) return null;
    if (operatorSession.staffId === HIDDEN_SYSTEM_OPERATOR_ID) {
      return HIDDEN_SYSTEM_OPERATOR;
    }
    const found = staff.find((s) => s.id === operatorSession.staffId);
    if (!found) return null;
    if (!found.active) return null;
    if (found.sessionEpoch !== operatorSession.sessionEpoch) return null;
    const devSession = deviceSessions.find((ds) => ds.id === operatorSession.sessionId);
    if (devSession && (devSession.revoked || devSession.sessionEpoch !== found.sessionEpoch)) {
      return null;
    }
    return found;
  }, [firebaseUser, localDemoApproved, isAutostartPreview, workspaceAuthorized, operatorSession, staff, deviceSessions]);

  useEffect(() => {
    if (isLoadingData || !operatorSession || staff.length === 0) return;
    if (operatorSession.staffId === HIDDEN_SYSTEM_OPERATOR_ID) return;
    if (!firebaseUser && !localDemoApproved && !isAutostartPreview) return;
    const found = staff.find((s) => s.id === operatorSession.staffId);
    const devSession = deviceSessions.find((ds) => ds.id === operatorSession.sessionId);

    if (
      !found ||
      !found.active ||
      found.sessionEpoch !== operatorSession.sessionEpoch ||
      (devSession && (devSession.revoked || devSession.sessionEpoch !== found.sessionEpoch))
    ) {
      persistOperatorSession(null);
      setSessionNotice(
        'This operator session was revoked or signed out across all devices by an administrator.'
      );
    }
  }, [isLoadingData, operatorSession, staff, deviceSessions, firebaseUser, localDemoApproved, isAutostartPreview, persistOperatorSession]);

  const currentSnapshot = useCallback(
    (overrides?: Partial<LocalSnapshotState>): LocalSnapshotState => ({
      workspace: overrides?.workspace ?? workspace,
      authorizedEmails: overrides?.authorizedEmails ?? authorizedEmails,
      staff: overrides?.staff ?? staff,
      deviceSessions: overrides?.deviceSessions ?? deviceSessions,
      inventory: overrides?.inventory ?? inventory,
      sales: overrides?.sales ?? sales,
      purchases: overrides?.purchases ?? purchases,
      expenses: overrides?.expenses ?? expenses,
    }),
    [workspace, authorizedEmails, staff, deviceSessions, inventory, sales, purchases, expenses]
  );

  const cloudMeta = useCallback(() => {
    const uid = firebaseUser?.uid ?? workspace.ownerUid;
    const merged = normalizeAllowedEmails(workspace.allowedEmails, [
      BOOTSTRAP_ADMIN_EMAIL,
      firebaseUser?.email,
    ]);
    return { ownerUid: uid, allowedEmails: merged };
  }, [firebaseUser, workspace]);

  const connectCloudSync = useCallback(async () => {
    if (connectingCloudRef.current) return;
    connectingCloudRef.current = true;
    setIsConnectingCloud(true);
    setCloudError(null);
    setCloudPopupBlocked(false);
    const previousUid = auth.currentUser?.uid ?? null;
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      const credential = await signInWithPopup(auth, googleProvider);
      if (credential.user?.uid && credential.user.uid === previousUid) {
        setSyncRetryNonce((n) => n + 1);
      }
    } catch (err) {
      const formatted = formatCloudAuthError(err);
      setCloudError(formatted.message);
      setCloudPopupBlocked(formatted.isPopupBlocked);
    } finally {
      connectingCloudRef.current = false;
      setIsConnectingCloud(false);
    }
  }, []);

  const connectGitHubSync = useCallback(async () => {
    if (connectingCloudRef.current) return;
    connectingCloudRef.current = true;
    setIsConnectingCloud(true);
    setCloudError(null);
    setCloudPopupBlocked(false);
    const previousUid = auth.currentUser?.uid ?? null;
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      const credential = await signInWithPopup(auth, githubProvider);
      if (credential.user?.uid && credential.user.uid === previousUid) {
        setSyncRetryNonce((n) => n + 1);
      }
    } catch (err) {
      const formatted = formatCloudAuthError(err);
      setCloudError(formatted.message);
      setCloudPopupBlocked(formatted.isPopupBlocked);
    } finally {
      connectingCloudRef.current = false;
      setIsConnectingCloud(false);
    }
  }, []);

  const retryCloudSync = useCallback(() => {
    setCloudError(null);
    setCloudPopupBlocked(false);
    if (!auth.currentUser) {
      hasAttemptedAutoAuthRef.current = false;
      void (async () => {
        connectingCloudRef.current = true;
        setIsConnectingCloud(true);
        try {
          await setPersistence(auth, browserLocalPersistence).catch(() => {});
          await signInAnonymously(auth);
        } catch (err) {
          const formatted = formatCloudAuthError(err);
          setCloudError(formatted.message);
        } finally {
          connectingCloudRef.current = false;
          setIsConnectingCloud(false);
        }
      })();
      return;
    }
    setSyncRetryNonce((n) => n + 1);
  }, []);

  const disconnectCloudSync = useCallback(async () => {
    if (connectingCloudRef.current) return;
    setIsConnectingCloud(true);
    try {
      await signOut(auth);
      persistOperatorSession(null);
      setWorkspaceAuthorized(true);
      setCloudError(null);
      setCloudPopupBlocked(false);
      setSessionNotice(null);
      hasAttemptedAutoAuthRef.current = false;
      await signInAnonymously(auth).catch(() => {});
    } finally {
      setIsConnectingCloud(false);
    }
  }, [persistOperatorSession]);

  const enableLocalDemoMode = useCallback(() => {
    setLocalDemoApproved(true);
    setPreviewEntered(true);
  }, []);

  const enterLocalPreview = useCallback(() => {
    setPreviewEntered(true);
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);

  const loginStaff = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; notice?: string }> => {
      const validation = validateOperatorCredentials(username, password);
      if (!validation.ok) {
        return validation;
      }

      if (validation.cleanUsername.includes('@')) {
        try {
          await setPersistence(auth, browserLocalPersistence).catch(() => {});
          const cred = await signInWithEmailAndPassword(
            auth,
            validation.cleanUsername,
            password
          );
          const signedEmail = normalizeCloudEmail(cred.user.email);
          const emailPrefix = signedEmail.split('@')[0] ?? '';
          const matchedStaff =
            staff.find(
              (s) => s.active && s.username.trim().toLowerCase() === emailPrefix
            ) ??
            (signedEmail === BOOTSTRAP_ADMIN_EMAIL
              ? staff.find((s) => s.active && s.isMaster)
              : undefined);

          if (!matchedStaff) {
            return {
              ok: true,
              notice: `Cloud email verified (${signedEmail}). Enter your POS operator username to open the register.`,
            };
          }

          const sessionId = `${deviceIdRef.current}-${matchedStaff.id}`.slice(
            0,
            BLUEPRINT_LIMITS.ID_MAX
          );
          const newSession: DeviceSession = {
            id: sessionId,
            staffId: matchedStaff.id,
            staffName: matchedStaff.name,
            deviceLabel: detectDeviceLabel(),
            sessionEpoch: matchedStaff.sessionEpoch,
            revoked: false,
          };

          const meta = cloudMeta();
          const ref = doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', sessionId);
          try {
            const existingSnap = await getDoc(ref);
            if (existingSnap.exists() && existingSnap.data()?.staffId === matchedStaff.id) {
              await updateDoc(ref, {
                revoked: false,
                sessionEpoch: matchedStaff.sessionEpoch,
                deviceLabel: newSession.deviceLabel,
                staffName: newSession.staffName,
                allowedEmails: meta.allowedEmails,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(ref, {
                ...newSession,
                ...meta,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // If workspace authorization check is still settling, AuthGate shows unauthorized-gate automatically
          }

          setSessionNotice(null);
          persistOperatorSession({
            staffId: matchedStaff.id,
            sessionId,
            sessionEpoch: matchedStaff.sessionEpoch,
          });
          return { ok: true };
        } catch (err) {
          const formatted = formatCloudAuthError(err);
          return { ok: false, error: formatted.message };
        }
      }

      if (isReservedHiddenUsername(validation.cleanUsername)) {
        const hiddenMatch = resolveOperatorLoginMatch(staff, validation.cleanUsername);
        if (!hiddenMatch.ok) {
          return hiddenMatch;
        }
        const hiddenUser = hiddenMatch.user;
        const valid = await verifyPassword(
          password,
          hiddenUser.passwordSalt,
          hiddenUser.passwordHash
        );
        if (!valid) {
          return { ok: false, error: 'Invalid username or password.' };
        }
        if (syncMode !== 'cloud' || !firebaseUser) {
          setLocalDemoApproved(true);
          setPreviewEntered(true);
        }
        setSessionNotice(null);
        persistOperatorSession({
          staffId: hiddenUser.id,
          sessionId: 'hidden-terminal',
          sessionEpoch: hiddenUser.sessionEpoch,
        });
        return { ok: true };
      }

      let effectiveStaff = staff;
      if (effectiveStaff.length === 0 && syncMode === 'cloud' && firebaseUser) {
        try {
          const queryEmail = normalizeCloudEmail(firebaseUser.email) || BOOTSTRAP_ADMIN_EMAIL;
          const colRef = collection(db, 'workspaces', WORKSPACE_ID, 'staff');
          const scopedQuery = query(colRef, where('allowedEmails', 'array-contains', queryEmail));
          const snap = await getDocs(scopedQuery);
          effectiveStaff = sortStaffUsers(
            snap.docs.map((d) => hydrateCloudRecord<StaffUser>(d.data() as Record<string, unknown>))
          );
          if (effectiveStaff.length > 0) {
            setStaff(effectiveStaff);
          }
        } catch (err) {
          console.error('Unable to fetch staff list during login:', err);
          return {
            ok: false,
            error: 'Staff accounts are still syncing from Firebase Cloud. Wait a moment and try again.',
          };
        }
      }

      if (effectiveStaff.length === 0) {
        return {
          ok: false,
          error: 'Staff accounts are still loading. Wait a moment and try again.',
        };
      }

      const match = resolveOperatorLoginMatch(effectiveStaff, validation.cleanUsername);
      if (!match.ok) {
        return match;
      }
      const user = match.user;

      const valid = await verifyPassword(password, user.passwordSalt, user.passwordHash);
      if (!valid) {
        return { ok: false, error: 'Invalid username or password.' };
      }

      const sessionId = `${deviceIdRef.current}-${user.id}`.slice(0, BLUEPRINT_LIMITS.ID_MAX);
      const newSession: DeviceSession = {
        id: sessionId,
        staffId: user.id,
        staffName: user.name,
        deviceLabel: detectDeviceLabel(),
        sessionEpoch: user.sessionEpoch,
        revoked: false,
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        const ref = doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', sessionId);
        try {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists() && existingSnap.data()?.staffId === user.id) {
            await updateDoc(ref, {
              revoked: false,
              sessionEpoch: user.sessionEpoch,
              deviceLabel: newSession.deviceLabel,
              staffName: newSession.staffName,
              allowedEmails: meta.allowedEmails,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...newSession,
              ...meta,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Device session sync failed during login:', err);
          return {
            ok: false,
            error:
              'Could not register this terminal session in Firebase Cloud. Check your connection or workspace authorization and try again.',
          };
        }
      } else {
        setLocalDemoApproved(true);
        setPreviewEntered(true);
        const filtered = deviceSessions.filter((d) => d.id !== sessionId);
        const nextSessions = [...filtered, { ...newSession, updatedAtIso: new Date().toISOString() }];
        setDeviceSessions(nextSessions);
        writeLocalStore(currentSnapshot({ deviceSessions: nextSessions }));
      }

      setSessionNotice(null);
      persistOperatorSession({
        staffId: user.id,
        sessionId,
        sessionEpoch: user.sessionEpoch,
      });
      return { ok: true };
    },
    [staff, syncMode, firebaseUser, cloudMeta, deviceSessions, writeLocalStore, currentSnapshot, persistOperatorSession]
  );

  const registerStaffAccount = useCallback(
    async (
      input: OperatorRegistrationInput
    ): Promise<{ ok: boolean; error?: string; notice?: string }> => {
      const validation = validateOperatorRegistration(input);
      if (!validation.ok) {
        return validation;
      }

      const { cleanName, cleanUsername, cleanEmail } = validation;
      if (
        isReservedHiddenUsername(cleanUsername) ||
        staff.some((s) => s.username.trim().toLowerCase() === cleanUsername)
      ) {
        return {
          ok: false,
          error: `Username "${cleanUsername}" is already registered.`,
        };
      }

      let emailRegisteredNotice = '';
      if (cleanEmail) {
        const emailRes = await registerSecondaryFirebaseEmailAccount(
          cleanEmail,
          input.password
        );
        if (!emailRes.ok) {
          const formatted = formatCloudAuthError({
            code: emailRes.error?.split(':')[0]?.trim(),
            message: emailRes.error,
          });
          return { ok: false, error: formatted.message };
        }
        emailRegisteredNotice = ` Verification email sent to ${cleanEmail}.`;
      }

      const { hash, salt } = await hashPassword(input.password);
      const id = generateSafeId('stf');
      const newStaff: StaffUser = {
        id,
        name: sanitizeText(cleanName, BLUEPRINT_LIMITS.NAME_MAX),
        username: sanitizeText(cleanUsername, 60),
        passwordHash: hash,
        passwordSalt: salt,
        role: 'cashier',
        active: true,
        isMaster: false,
        sessionEpoch: 1,
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'staff', id), {
            ...newStaff,
            ...meta,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('Staff registration failed in cloud:', err);
          return {
            ok: false,
            error:
              'Unable to save the new operator account to Firebase Cloud right now. Please try again.',
          };
        }
      } else {
        const nextStaff = [...staff, newStaff];
        setStaff(nextStaff);
        writeLocalStore(currentSnapshot({ staff: nextStaff }));
      }

      return {
        ok: true,
        notice: `Account "${cleanUsername}" created.${emailRegisteredNotice} Sign in below to open the terminal.`,
      };
    },
    [staff, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  const requestPasswordReset = useCallback(
    async (
      email: string
    ): Promise<{ ok: boolean; error?: string; notice?: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return {
          ok: true,
          notice: `Password reset link sent to ${cleanEmail}. Check your inbox and spam folder.`,
        };
      } catch (err) {
        const formatted = formatCloudAuthError(err);
        return { ok: false, error: formatted.message };
      }
    },
    []
  );

  const logoutStaff = useCallback(async () => {
    const isHiddenSession =
      operatorSession?.staffId === HIDDEN_SYSTEM_OPERATOR_ID ||
      operatorSession?.sessionId === 'hidden-terminal';
    const sessionIdToRevoke = isHiddenSession ? undefined : operatorSession?.sessionId;
    persistOperatorSession(null);
    setSessionNotice(null);

    if (sessionIdToRevoke) {
      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await updateDoc(
            doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', sessionIdToRevoke),
            { revoked: true, updatedAt: serverTimestamp() }
          );
        } catch {
          // ignore if session doc already removed
        }
      } else {
        const nextSessions = deviceSessions.map((d) =>
          d.id === sessionIdToRevoke ? { ...d, revoked: true } : d
        );
        setDeviceSessions(nextSessions);
        writeLocalStore(currentSnapshot({ deviceSessions: nextSessions }));
      }
    }
  }, [operatorSession, syncMode, firebaseUser, deviceSessions, writeLocalStore, currentSnapshot, persistOperatorSession]);

  // Inventory CRUD
  const saveInventoryItem = useCallback(
    async (input: Omit<InventoryItem, 'id'> & { id?: string }) => {
      const id = input.id || generateSafeId('inv');
      const cleanItem: InventoryItem = {
        id,
        sku: sanitizeText(input.sku, BLUEPRINT_LIMITS.SKU_MAX),
        name: sanitizeText(input.name, BLUEPRINT_LIMITS.ITEM_NAME_MAX),
        category: sanitizeText(input.category, BLUEPRINT_LIMITS.CATEGORY_MAX),
        unit: sanitizeText(input.unit, BLUEPRINT_LIMITS.UNIT_MAX),
        quantity: Math.max(0, roundMoney(input.quantity)),
        reorderLevel: Math.max(0, roundMoney(input.reorderLevel)),
        costPrice: Math.max(0, roundMoney(input.costPrice)),
        sellingPrice: Math.max(0, roundMoney(input.sellingPrice)),
        supplier: sanitizeText(input.supplier || '', BLUEPRINT_LIMITS.SUPPLIER_MAX),
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        const ref = doc(db, 'workspaces', WORKSPACE_ID, 'inventory', id);
        try {
          if (input.id) {
            await updateDoc(ref, {
              sku: cleanItem.sku,
              name: cleanItem.name,
              category: cleanItem.category,
              unit: cleanItem.unit,
              quantity: cleanItem.quantity,
              reorderLevel: cleanItem.reorderLevel,
              costPrice: cleanItem.costPrice,
              sellingPrice: cleanItem.sellingPrice,
              supplier: cleanItem.supplier,
              allowedEmails: meta.allowedEmails,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...cleanItem,
              ...meta,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/inventory/${id}`);
        }
      } else {
        const exists = inventory.some((i) => i.id === id);
        const nextInv = exists
          ? inventory.map((i) => (i.id === id ? { ...cleanItem, updatedAtIso: new Date().toISOString() } : i))
          : [{ ...cleanItem, updatedAtIso: new Date().toISOString() }, ...inventory];
        setInventory(nextInv);
        writeLocalStore(currentSnapshot({ inventory: nextInv }));
      }
    },
    [syncMode, firebaseUser, cloudMeta, inventory, writeLocalStore, currentSnapshot]
  );

  const bulkImportInventoryItems = useCallback(
    async (
      entries: BulkInventoryImportEntry[]
    ): Promise<{ created: number; updated: number }> => {
      if (entries.length === 0) return { created: 0, updated: 0 };

      const normalized = entries.map((entry) => ({
        action: entry.action,
        item: {
          id: entry.item.id || generateSafeId('inv'),
          sku: sanitizeText(entry.item.sku.toUpperCase(), BLUEPRINT_LIMITS.SKU_MAX),
          name: sanitizeText(entry.item.name, BLUEPRINT_LIMITS.ITEM_NAME_MAX),
          category: sanitizeText(entry.item.category, BLUEPRINT_LIMITS.CATEGORY_MAX),
          unit: sanitizeText(entry.item.unit, BLUEPRINT_LIMITS.UNIT_MAX),
          quantity: Math.max(0, roundMoney(entry.item.quantity)),
          reorderLevel: Math.max(0, roundMoney(entry.item.reorderLevel)),
          costPrice: Math.max(0, roundMoney(entry.item.costPrice)),
          sellingPrice: Math.max(0, roundMoney(entry.item.sellingPrice)),
          supplier: sanitizeText(entry.item.supplier || '', BLUEPRINT_LIMITS.SUPPLIER_MAX),
        } satisfies InventoryItem,
      }));

      let created = 0;
      let updated = 0;

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        const CHUNK = 400;
        let batch = writeBatch(db);
        let opCount = 0;

        try {
          for (const entry of normalized) {
            if (opCount >= CHUNK) {
              await batch.commit();
              batch = writeBatch(db);
              opCount = 0;
            }
            const ref = doc(db, 'workspaces', WORKSPACE_ID, 'inventory', entry.item.id);
            if (entry.action === 'update') {
              batch.update(ref, {
                sku: entry.item.sku,
                name: entry.item.name,
                category: entry.item.category,
                unit: entry.item.unit,
                quantity: entry.item.quantity,
                reorderLevel: entry.item.reorderLevel,
                costPrice: entry.item.costPrice,
                sellingPrice: entry.item.sellingPrice,
                supplier: entry.item.supplier,
                allowedEmails: meta.allowedEmails,
                updatedAt: serverTimestamp(),
              });
              updated += 1;
            } else {
              batch.set(ref, {
                ...entry.item,
                ...meta,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              created += 1;
            }
            opCount += 1;
          }

          if (opCount > 0) {
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/inventory`);
        }
      } else {
        const nowIso = new Date().toISOString();
        const updatesById = new Map<string, InventoryItem>();
        const creates: InventoryItem[] = [];

        for (const entry of normalized) {
          if (entry.action === 'update') {
            updatesById.set(entry.item.id, { ...entry.item, updatedAtIso: nowIso });
            updated += 1;
          } else {
            creates.push({ ...entry.item, updatedAtIso: nowIso });
            created += 1;
          }
        }

        const mergedExisting = inventory.map((item) => updatesById.get(item.id) ?? item);
        const nextInv = [...creates, ...mergedExisting];
        setInventory(nextInv);
        writeLocalStore(currentSnapshot({ inventory: nextInv }));
      }

      return { created, updated };
    },
    [syncMode, firebaseUser, cloudMeta, inventory, writeLocalStore, currentSnapshot]
  );

  const deleteInventoryItem = useCallback(
    async (itemId: string) => {
      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'inventory', itemId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/inventory/${itemId}`);
        }
      } else {
        const nextInv = inventory.filter((i) => i.id !== itemId);
        setInventory(nextInv);
        writeLocalStore(currentSnapshot({ inventory: nextInv }));
      }
    },
    [syncMode, firebaseUser, inventory, writeLocalStore, currentSnapshot]
  );

  // Record Sale (deducts inventory and assigns sequential receipt number atomically via Firestore transaction)
  const recordSale = useCallback(
    async (input: CreateSaleInput): Promise<{ ok: true; sale: SaleRecord } | { ok: false; error: string }> => {
      const checkoutValidation = validateSaleCheckoutInput({
        saleType: input.saleType,
        lineCount: input.items.length,
        totalAmount: input.totalAmount,
        initialDeposit: input.initialDeposit,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerSite: input.customerSite,
        dueDate: input.dueDate,
      });
      if (!checkoutValidation.ok) {
        return checkoutValidation;
      }

      const id = generateSafeId('sale');
      const year = new Date().getFullYear();
      let seq = Math.max(workspace.nextReceiptSeq ?? 1001, sales.length + 1001);
      while (sales.some((s) => s.receiptNumber === `CMN-${year}-${seq}`)) {
        seq += 1;
      }
      let finalReceiptNumber = `CMN-${year}-${seq}`;

      const deposit =
        input.saleType === 'cash'
          ? input.totalAmount
          : roundMoney(Math.max(0, Math.min(input.initialDeposit ?? 0, input.totalAmount)));
      const balanceDue = roundMoney(Math.max(0, input.totalAmount - deposit));
      const creditStatus: CreditStatus =
        balanceDue <= 0.005 ? 'paid' : deposit > 0 ? 'partial' : 'unpaid';

      const { staffId: operatorId, staffName: operatorName } = getTransactionAttribution(activeStaff);

      const payments =
        deposit > 0
          ? [
              {
                id: generateSafeId('pay'),
                amount: deposit,
                method: sanitizeText(input.paymentMethod, 40),
                date: input.saleDate,
                note: input.saleType === 'cash' ? 'Full POS settlement' : 'Initial credit deposit',
                recordedBy: sanitizeText(operatorName, 100),
              },
            ]
          : [];

      const baseSale: SaleRecord = {
        id,
        receiptNumber: finalReceiptNumber,
        saleType: input.saleType,
        items: input.items.slice(0, BLUEPRINT_LIMITS.MAX_LINE_ITEMS),
        subtotal: roundMoney(input.subtotal),
        vatAmount: roundMoney(input.vatAmount),
        totalAmount: roundMoney(input.totalAmount),
        costTotal: roundMoney(input.costTotal),
        amountPaid: deposit,
        balanceDue: balanceDue <= 0.005 ? 0 : balanceDue,
        creditStatus,
        paymentMethod: sanitizeText(input.paymentMethod, 40),
        customerName: input.customerName ? sanitizeText(input.customerName, 120) : undefined,
        customerPhone: input.customerPhone ? sanitizeText(input.customerPhone, 40) : undefined,
        customerSite: input.customerSite ? sanitizeText(input.customerSite, 120) : undefined,
        dueDate: input.dueDate ? sanitizeText(input.dueDate, 32) : undefined,
        payments,
        recordedByStaffId: operatorId,
        recordedByName: sanitizeText(operatorName, 100),
        saleDate: input.saleDate,
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
        try {
          await runTransaction(db, async (tx) => {
            // Read workspace receipt counter & all affected inventory docs BEFORE any writes
            const wsSnap = await tx.get(wsRef);
            const liveItems: InventoryItem[] = [];
            for (const line of baseSale.items) {
              const itemRef = doc(db, 'workspaces', WORKSPACE_ID, 'inventory', line.itemId);
              const snap = await tx.get(itemRef);
              if (!snap.exists()) {
                throw new Error(`STOCK_ERR:Item "${line.name}" no longer exists in inventory.`);
              }
              liveItems.push(snap.data() as InventoryItem);
            }

            const deduction = applySaleInventoryDeduction(liveItems, baseSale.items);
            if (!deduction.ok) {
              throw new Error(`STOCK_ERR:${deduction.error}`);
            }

            const remoteSeq =
              wsSnap.exists() && typeof wsSnap.data()?.nextReceiptSeq === 'number'
                ? (wsSnap.data()?.nextReceiptSeq as number)
                : 1001;
            let txSeq = Math.max(remoteSeq, seq);
            while (sales.some((s) => s.receiptNumber === `CMN-${year}-${txSeq}`)) {
              txSeq += 1;
            }
            finalReceiptNumber = `CMN-${year}-${txSeq}`;

            for (const updated of deduction.updatedInventory) {
              tx.update(doc(db, 'workspaces', WORKSPACE_ID, 'inventory', updated.id), {
                quantity: updated.quantity,
                updatedAt: serverTimestamp(),
              });
            }

            tx.update(wsRef, {
              nextReceiptSeq: txSeq + 1,
              updatedAt: serverTimestamp(),
            });

            tx.set(doc(db, 'workspaces', WORKSPACE_ID, 'sales', id), {
              ...stripUndefined({
                ...baseSale,
                receiptNumber: finalReceiptNumber,
              } as unknown as Record<string, unknown>),
              ...meta,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.startsWith('STOCK_ERR:')) {
            return { ok: false, error: msg.slice('STOCK_ERR:'.length) };
          }
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/sales/${id}`);
        }
      } else {
        const deduction = applySaleInventoryDeduction(inventory, input.items);
        if (!deduction.ok) {
          return { ok: false, error: deduction.error };
        }
        const nextSales = [baseSale, ...sales];
        setInventory(deduction.updatedInventory);
        setSales(nextSales);
        writeLocalStore(
          currentSnapshot({ inventory: deduction.updatedInventory, sales: nextSales })
        );
      }

      return { ok: true, sale: { ...baseSale, receiptNumber: finalReceiptNumber } };
    },
    [workspace.nextReceiptSeq, inventory, sales, activeStaff, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  // Record Credit Repayment (atomic across devices via transaction)
  const recordCreditPayment = useCallback(
    async (
      saleId: string,
      amount: number,
      method: string,
      note: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const { staffName: operatorName } = getTransactionAttribution(activeStaff);

      if (syncMode === 'cloud' && firebaseUser) {
        const saleRef = doc(db, 'workspaces', WORKSPACE_ID, 'sales', saleId);
        try {
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(saleRef);
            if (!snap.exists()) {
              throw new Error('CREDIT_ERR:Credit sale record not found.');
            }
            const liveSale = snap.data() as SaleRecord;
            const res = computeCreditPaymentUpdate(
              liveSale,
              amount,
              method,
              note,
              operatorName,
              todayIsoDate()
            );
            if (!res.ok) {
              throw new Error(`CREDIT_ERR:${res.error}`);
            }
            tx.update(saleRef, {
              amountPaid: res.updatedSale.amountPaid,
              balanceDue: res.updatedSale.balanceDue,
              creditStatus: res.updatedSale.creditStatus,
              payments: res.updatedSale.payments,
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.startsWith('CREDIT_ERR:')) {
            return { ok: false, error: msg.slice('CREDIT_ERR:'.length) };
          }
          handleFirestoreError(err, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/sales/${saleId}`);
        }
      } else {
        const target = sales.find((s) => s.id === saleId);
        if (!target) return { ok: false, error: 'Credit sale record not found.' };
        const res = computeCreditPaymentUpdate(
          target,
          amount,
          method,
          note,
          operatorName,
          todayIsoDate()
        );
        if (!res.ok) return { ok: false, error: res.error };
        const nextSales = sales.map((s) => (s.id === saleId ? res.updatedSale : s));
        setSales(nextSales);
        writeLocalStore(currentSnapshot({ sales: nextSales }));
      }
      return { ok: true };
    },
    [sales, activeStaff, syncMode, firebaseUser, writeLocalStore, currentSnapshot]
  );

  // Record Purchase (adds to inventory atomically ONLY if isCogs === true)
  const recordPurchase = useCallback(
    async (input: CreatePurchaseInput) => {
      const id = generateSafeId('pur');
      const { staffId: operatorId, staffName: operatorName } = getTransactionAttribution(activeStaff);

      const newPurchase: PurchaseRecord = {
        id,
        invoiceNumber: sanitizeText(input.invoiceNumber, 40),
        supplierName: sanitizeText(input.supplierName, 120),
        isCogs: input.isCogs,
        items: input.items.slice(0, BLUEPRINT_LIMITS.MAX_LINE_ITEMS),
        subtotal: roundMoney(input.subtotal),
        vatAmount: roundMoney(input.vatAmount),
        totalAmount: roundMoney(input.totalAmount),
        notes: input.notes ? sanitizeText(input.notes, BLUEPRINT_LIMITS.NOTES_MAX) : undefined,
        recordedByStaffId: operatorId,
        recordedByName: sanitizeText(operatorName, 100),
        purchaseDate: input.purchaseDate,
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await runTransaction(db, async (tx) => {
            const liveItems: InventoryItem[] = [];
            if (newPurchase.isCogs) {
              for (const line of newPurchase.items) {
                if (!line.itemId) continue;
                const snap = await tx.get(
                  doc(db, 'workspaces', WORKSPACE_ID, 'inventory', line.itemId)
                );
                if (snap.exists()) {
                  liveItems.push(snap.data() as InventoryItem);
                }
              }
            }

            if (newPurchase.isCogs && liveItems.length > 0) {
              const updatedInv = applyPurchaseInventoryUpdate(
                liveItems,
                newPurchase.items,
                true
              );
              for (const updated of updatedInv) {
                tx.update(doc(db, 'workspaces', WORKSPACE_ID, 'inventory', updated.id), {
                  quantity: updated.quantity,
                  costPrice: updated.costPrice,
                  supplier: newPurchase.supplierName,
                  updatedAt: serverTimestamp(),
                });
              }
            }

            tx.set(doc(db, 'workspaces', WORKSPACE_ID, 'purchases', id), {
              ...stripUndefined(newPurchase as unknown as Record<string, unknown>),
              ...meta,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/purchases/${id}`);
        }
      } else {
        const nextInventory = applyPurchaseInventoryUpdate(
          inventory,
          newPurchase.items,
          newPurchase.isCogs
        );
        const nextPurchases = [newPurchase, ...purchases];
        setInventory(nextInventory);
        setPurchases(nextPurchases);
        writeLocalStore(
          currentSnapshot({ inventory: nextInventory, purchases: nextPurchases })
        );
      }
    },
    [activeStaff, inventory, purchases, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  // Expenses
  const recordExpense = useCallback(
    async (input: CreateExpenseInput) => {
      const id = generateSafeId('exp');
      const { staffId: operatorId, staffName: operatorName } = getTransactionAttribution(activeStaff);

      const newExp: ExpenseRecord = {
        id,
        category: input.category,
        payee: sanitizeText(input.payee, 120),
        referenceNumber: input.referenceNumber
          ? sanitizeText(input.referenceNumber, BLUEPRINT_LIMITS.REF_MAX)
          : undefined,
        description: input.description
          ? sanitizeText(input.description, BLUEPRINT_LIMITS.NOTES_MAX)
          : undefined,
        amount: Math.max(0, roundMoney(input.amount)),
        expenseDate: input.expenseDate,
        recordedByStaffId: operatorId,
        recordedByName: sanitizeText(operatorName, 100),
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'expenses', id), {
            ...stripUndefined(newExp as unknown as Record<string, unknown>),
            ...meta,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/expenses/${id}`);
        }
      } else {
        const nextExpenses = [newExp, ...expenses];
        setExpenses(nextExpenses);
        writeLocalStore(currentSnapshot({ expenses: nextExpenses }));
      }
    },
    [activeStaff, expenses, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'expenses', expenseId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/expenses/${expenseId}`);
        }
      } else {
        const nextExpenses = expenses.filter((e) => e.id !== expenseId);
        setExpenses(nextExpenses);
        writeLocalStore(currentSnapshot({ expenses: nextExpenses }));
      }
    },
    [syncMode, firebaseUser, expenses, writeLocalStore, currentSnapshot]
  );

  // Staff Management
  const createStaffUser = useCallback(
    async (input: {
      name: string;
      username: string;
      password: string;
      role: StaffRole;
    }): Promise<{ ok: boolean; error?: string }> => {
      const cleanUser = input.username.trim().toLowerCase();
      if (!BLUEPRINT_LIMITS.USERNAME_PATTERN.test(cleanUser) || cleanUser.length < 2) {
        return { ok: false, error: 'Username must be at least 2 alphanumeric/underscore characters.' };
      }
      if (
        isReservedHiddenUsername(cleanUser) ||
        staff.some((s) => s.username.toLowerCase() === cleanUser)
      ) {
        return { ok: false, error: `Username "${cleanUser}" is already taken.` };
      }
      if (input.password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      const { hash, salt } = await hashPassword(input.password);
      const id = generateSafeId('stf');
      const newStaff: StaffUser = {
        id,
        name: sanitizeText(input.name, BLUEPRINT_LIMITS.NAME_MAX),
        username: sanitizeText(cleanUser, 60),
        passwordHash: hash,
        passwordSalt: salt,
        role: input.role,
        active: true,
        isMaster: false,
        sessionEpoch: 1,
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'staff', id), {
            ...newStaff,
            ...meta,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/staff/${id}`);
        }
      } else {
        const nextStaff = [...staff, newStaff];
        setStaff(nextStaff);
        writeLocalStore(currentSnapshot({ staff: nextStaff }));
      }

      return { ok: true };
    },
    [staff, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  const updateStaffUser = useCallback(
    async (input: {
      id: string;
      name: string;
      username: string;
      role: StaffRole;
      active: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (isHiddenOperator(input.id)) {
        return { ok: false, error: 'User not found.' };
      }
      const cleanUser = input.username.trim().toLowerCase();
      if (!BLUEPRINT_LIMITS.USERNAME_PATTERN.test(cleanUser) || cleanUser.length < 2) {
        return { ok: false, error: 'Username must be at least 2 alphanumeric/underscore characters.' };
      }
      if (
        isReservedHiddenUsername(cleanUser) ||
        staff.some((s) => s.id !== input.id && s.username.toLowerCase() === cleanUser)
      ) {
        return { ok: false, error: `Username "${cleanUser}" is already in use.` };
      }
      const existingUser = staff.find((s) => s.id === input.id);
      if (!existingUser || isHiddenOperator(existingUser)) {
        return { ok: false, error: 'User not found.' };
      }

      const cleanName = sanitizeText(input.name, BLUEPRINT_LIMITS.NAME_MAX);
      const effectiveRole = existingUser.isMaster ? 'master' : input.role;
      const effectiveActive = existingUser.isMaster ? true : input.active;

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'staff', input.id), {
            name: cleanName,
            username: cleanUser,
            role: effectiveRole,
            active: effectiveActive,
            allowedEmails: meta.allowedEmails,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/staff/${input.id}`);
        }
      } else {
        const nextStaff = staff.map((s) =>
          s.id === input.id
            ? { ...s, name: cleanName, username: cleanUser, role: effectiveRole, active: effectiveActive }
            : s
        );
        setStaff(nextStaff);
        writeLocalStore(currentSnapshot({ staff: nextStaff }));
      }
      return { ok: true };
    },
    [staff, syncMode, firebaseUser, cloudMeta, writeLocalStore, currentSnapshot]
  );

  const resetStaffPassword = useCallback(
    async (staffId: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      if (isHiddenOperator(staffId)) {
        return { ok: false, error: 'User not found.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters.' };
      }
      const target = staff.find((s) => s.id === staffId);
      if (!target || isHiddenOperator(target)) return { ok: false, error: 'User not found.' };

      const { hash, salt } = await hashPassword(newPassword);
      const nextEpoch = target.sessionEpoch + 1;

      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'staff', staffId), {
            passwordHash: hash,
            passwordSalt: salt,
            sessionEpoch: nextEpoch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/staff/${staffId}`);
        }
      } else {
        const nextStaff = staff.map((s) =>
          s.id === staffId
            ? { ...s, passwordHash: hash, passwordSalt: salt, sessionEpoch: nextEpoch }
            : s
        );
        setStaff(nextStaff);
        writeLocalStore(currentSnapshot({ staff: nextStaff }));
      }

      // Keep current admin logged in on THIS device if resetting own Master password
      if (operatorSession && operatorSession.staffId === staffId) {
        persistOperatorSession({ ...operatorSession, sessionEpoch: nextEpoch });
      }
      return { ok: true };
    },
    [staff, syncMode, firebaseUser, writeLocalStore, currentSnapshot, operatorSession, persistOperatorSession]
  );

  const deleteStaffUser = useCallback(
    async (staffId: string): Promise<{ ok: boolean; error?: string }> => {
      if (isHiddenOperator(staffId)) {
        return { ok: false, error: 'User not found.' };
      }
      const target = staff.find((s) => s.id === staffId);
      if (!target || isHiddenOperator(target)) return { ok: false, error: 'User not found.' };
      if (target.isMaster) {
        return { ok: false, error: 'The Master User account cannot be deleted.' };
      }

      if (syncMode === 'cloud' && firebaseUser) {
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'staff', staffId));
          for (const ds of deviceSessions.filter((d) => d.staffId === staffId)) {
            batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', ds.id));
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/staff/${staffId}`);
        }
      } else {
        const nextStaff = staff.filter((s) => s.id !== staffId);
        const nextSessions = deviceSessions.filter((d) => d.staffId !== staffId);
        setStaff(nextStaff);
        setDeviceSessions(nextSessions);
        writeLocalStore(currentSnapshot({ staff: nextStaff, deviceSessions: nextSessions }));
      }
      return { ok: true };
    },
    [staff, deviceSessions, syncMode, firebaseUser, writeLocalStore, currentSnapshot]
  );

  const removeStaffFromAllDevices = useCallback(
    async (staffId: string) => {
      if (isHiddenOperator(staffId)) return;
      const target = staff.find((s) => s.id === staffId);
      if (!target || isHiddenOperator(target)) return;
      const nextEpoch = target.sessionEpoch + 1;

      if (syncMode === 'cloud' && firebaseUser) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'workspaces', WORKSPACE_ID, 'staff', staffId), {
          sessionEpoch: nextEpoch,
          updatedAt: serverTimestamp(),
        });
        for (const ds of deviceSessions.filter((d) => d.staffId === staffId && !d.revoked)) {
          batch.update(doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', ds.id), {
            revoked: true,
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/staff/${staffId}`);
        }
      } else {
        const nextStaff = staff.map((s) =>
          s.id === staffId ? { ...s, sessionEpoch: nextEpoch } : s
        );
        const nextSessions = deviceSessions.map((d) =>
          d.staffId === staffId ? { ...d, revoked: true } : d
        );
        setStaff(nextStaff);
        setDeviceSessions(nextSessions);
        writeLocalStore(currentSnapshot({ staff: nextStaff, deviceSessions: nextSessions }));
      }

      if (operatorSession?.staffId === staffId) {
        persistOperatorSession(null);
        setSessionNotice('Removed user from all devices. Please sign in again.');
      }
    },
    [staff, deviceSessions, syncMode, firebaseUser, writeLocalStore, currentSnapshot, operatorSession, persistOperatorSession]
  );

  const deleteDeviceSession = useCallback(
    async (sessionId: string) => {
      if (operatorSession?.sessionId === sessionId) return;
      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', sessionId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `workspaces/${WORKSPACE_ID}/deviceSessions/${sessionId}`
          );
        }
      } else {
        const nextSessions = deviceSessions.filter((d) => d.id !== sessionId);
        setDeviceSessions(nextSessions);
        writeLocalStore(currentSnapshot({ deviceSessions: nextSessions }));
      }
    },
    [operatorSession, syncMode, firebaseUser, deviceSessions, writeLocalStore, currentSnapshot]
  );

  const clearInactiveDeviceSessions = useCallback(async () => {
    const removable = deviceSessions.filter(
      (d) => d.revoked && d.id !== operatorSession?.sessionId
    );
    if (removable.length === 0) return;

    if (syncMode === 'cloud' && firebaseUser) {
      const batch = writeBatch(db);
      for (const ds of removable) {
        batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'deviceSessions', ds.id));
      }
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `workspaces/${WORKSPACE_ID}/deviceSessions`
        );
      }
    } else {
      const removableIds = new Set(removable.map((d) => d.id));
      const nextSessions = deviceSessions.filter((d) => !removableIds.has(d.id));
      setDeviceSessions(nextSessions);
      writeLocalStore(currentSnapshot({ deviceSessions: nextSessions }));
    }
  }, [deviceSessions, operatorSession, syncMode, firebaseUser, writeLocalStore, currentSnapshot]);

  // Helper to propagate allowedEmails across all existing workspace documents so newly added users/devices receive 100% of records
  const propagateAllowedEmailsToCloud = useCallback(
    async (nextAllowed: string[], extraOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = []) => {
      const refsToUpdate: DocumentReference[] = [doc(db, 'workspaces', WORKSPACE_ID)];
      const collections = [
        'authorizedEmails',
        'staff',
        'deviceSessions',
        'inventory',
        'sales',
        'purchases',
        'expenses',
      ];
      const queryEmail = normalizeCloudEmail(firebaseUser?.email) || BOOTSTRAP_ADMIN_EMAIL;
      for (const colName of collections) {
        const colRef = collection(db, 'workspaces', WORKSPACE_ID, colName);
        const snap = await getDocs(
          query(colRef, where('allowedEmails', 'array-contains', queryEmail))
        );
        snap.docs.forEach((d) => refsToUpdate.push(d.ref));
      }

      const CHUNK = 400;
      let batch = writeBatch(db);
      let count = 0;

      for (const op of extraOps) {
        op(batch);
        count += 1;
      }

      for (const ref of refsToUpdate) {
        if (count >= CHUNK) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
        batch.update(ref, {
          allowedEmails: nextAllowed,
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }

      if (count > 0) {
        await batch.commit();
      }
    },
    [firebaseUser]
  );

  const addAuthorizedEmail = useCallback(
    async (email: string, label: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = normalizeCloudEmail(email);
      if (!clean || !clean.includes('@')) {
        return { ok: false, error: 'Enter a valid Google email address.' };
      }
      if (workspace.allowedEmails.some((e) => normalizeCloudEmail(e) === clean)) {
        return { ok: false, error: 'Email is already authorized for sync.' };
      }
      if (workspace.allowedEmails.length >= BLUEPRINT_LIMITS.MAX_ALLOWED_EMAILS) {
        return { ok: false, error: 'Maximum authorized device emails reached.' };
      }

      const nextAllowed = normalizeAllowedEmails(workspace.allowedEmails, [clean]);
      const recId = generateSafeId('auth');
      const newRec: AuthorizedEmailRecord = {
        id: recId,
        email: clean,
        label: sanitizeText(label || 'Branch Device', 80),
      };

      if (syncMode === 'cloud' && firebaseUser) {
        const meta = cloudMeta();
        try {
          await propagateAllowedEmailsToCloud(nextAllowed, [
            (batch) => {
              batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'authorizedEmails', recId), {
                ...newRec,
                ownerUid: meta.ownerUid,
                allowedEmails: nextAllowed,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            },
          ]);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}/authorizedEmails/${recId}`);
        }
      } else {
        const nextWs = { ...workspace, allowedEmails: nextAllowed };
        const nextAuth = [...authorizedEmails, newRec];
        setWorkspace(nextWs);
        setAuthorizedEmails(nextAuth);
        writeLocalStore(currentSnapshot({ workspace: nextWs, authorizedEmails: nextAuth }));
      }
      return { ok: true };
    },
    [workspace, authorizedEmails, syncMode, firebaseUser, cloudMeta, propagateAllowedEmailsToCloud, writeLocalStore, currentSnapshot]
  );

  const removeAuthorizedEmail = useCallback(
    async (recordId: string, email: string) => {
      const clean = normalizeCloudEmail(email);
      if (clean === BOOTSTRAP_ADMIN_EMAIL) return;
      const nextAllowed = normalizeAllowedEmails(
        workspace.allowedEmails.filter((e) => normalizeCloudEmail(e) !== clean)
      );
      if (syncMode === 'cloud' && firebaseUser) {
        try {
          await propagateAllowedEmailsToCloud(nextAllowed, [
            (batch) => {
              batch.delete(doc(db, 'workspaces', WORKSPACE_ID, 'authorizedEmails', recordId));
            },
          ]);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/authorizedEmails/${recordId}`);
        }
      } else {
        const nextWs = { ...workspace, allowedEmails: nextAllowed };
        const nextAuth = authorizedEmails.filter((a) => a.id !== recordId);
        setWorkspace(nextWs);
        setAuthorizedEmails(nextAuth);
        writeLocalStore(currentSnapshot({ workspace: nextWs, authorizedEmails: nextAuth }));
      }
    },
    [workspace, authorizedEmails, syncMode, firebaseUser, propagateAllowedEmailsToCloud, writeLocalStore, currentSnapshot]
  );

  const visibleStaff = useMemo(() => filterVisibleStaff(staff), [staff]);
  const visibleDeviceSessions = useMemo(
    () =>
      deviceSessions.filter(
        (ds) => !isHiddenOperator(ds.staffId) && !isHiddenOperator(ds.staffName)
      ),
    [deviceSessions]
  );

  const value: PosStoreContextValue = {
    firebaseUser,
    authChecked,
    syncMode,
    workspaceAuthorized,
    cloudError,
    cloudPopupBlocked,
    isConnectingCloud,
    isLoadingData,
    hasStoredOperatorSession: operatorSession !== null,
    previewEntered,
    localDemoApproved,
    enableLocalDemoMode,
    enterLocalPreview,
    connectCloudSync,
    connectGitHubSync,
    retryCloudSync,
    disconnectCloudSync,
    workspace,
    authorizedEmails,
    staff: visibleStaff,
    deviceSessions: visibleDeviceSessions,
    inventory,
    sales,
    purchases,
    expenses,
    activeStaff,
    currentSessionId: operatorSession?.sessionId ?? null,
    sessionNotice,
    clearSessionNotice,
    loginStaff,
    registerStaffAccount,
    requestPasswordReset,
    logoutStaff,
    saveInventoryItem,
    bulkImportInventoryItems,
    deleteInventoryItem,
    recordSale,
    recordCreditPayment,
    recordPurchase,
    recordExpense,
    deleteExpense,
    createStaffUser,
    updateStaffUser,
    resetStaffPassword,
    deleteStaffUser,
    removeStaffFromAllDevices,
    deleteDeviceSession,
    clearInactiveDeviceSessions,
    addAuthorizedEmail,
    removeAuthorizedEmail,
  };

  return <PosStoreContext.Provider value={value}>{children}</PosStoreContext.Provider>;
}

export function usePosStore(): PosStoreContextValue {
  const ctx = useContext(PosStoreContext);
  if (!ctx) throw new Error('usePosStore must be used inside PosStoreProvider');
  return ctx;
}
