import {
  AuthorizedEmailRecord,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  DeviceSession,
  ExpenseRecord,
  InventoryItem,
  PurchaseRecord,
  SaleRecord,
  StaffUser,
} from '../types/pos';

export interface LocalStoreMigrationCandidate {
  authorizedEmails?: AuthorizedEmailRecord[];
  staff?: StaffUser[];
  inventory?: InventoryItem[];
  sales?: SaleRecord[];
  purchases?: PurchaseRecord[];
  expenses?: ExpenseRecord[];
}

export interface ExistingCloudIdSets {
  authorizedEmails: Set<string>;
  staff: Set<string>;
  inventory: Set<string>;
  sales: Set<string>;
  purchases: Set<string>;
  expenses: Set<string>;
}

export interface PendingCloudMigration {
  authorizedEmails: AuthorizedEmailRecord[];
  staff: StaffUser[];
  inventory: InventoryItem[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  totalCount: number;
}

export const DEFAULT_SEED_IDS = {
  authorizedEmails: new Set(['auth-bootstrap']),
  staff: new Set(['staff-master-mekdes', 'staff-cashier-abebe']),
  inventory: new Set([
    'inv-cem-opc-50',
    'inv-cem-ppc-50',
    'inv-stl-reb-12',
    'inv-stl-reb-16',
    'inv-blk-hcb-20',
    'inv-agg-grv-02',
    'inv-agg-snd-01',
    'inv-plm-pvc-20',
    'inv-tmb-ply-18',
    'inv-fin-til-60',
  ]),
  sales: new Set(['sale-seed-1001', 'sale-seed-1002']),
  purchases: new Set(['pur-seed-2001', 'pur-seed-2002']),
  expenses: new Set([
    'exp-seed-3001',
    'exp-seed-3002',
    'exp-seed-3003',
    'exp-seed-3004',
  ]),
} as const;

export function normalizeCloudEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function normalizeAllowedEmails(
  emails: readonly (string | null | undefined)[],
  extras: readonly (string | null | undefined)[] = []
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const add = (candidate: string | null | undefined) => {
    const clean = normalizeCloudEmail(candidate);
    if (!clean || !clean.includes('@') || seen.has(clean)) return;
    seen.add(clean);
    ordered.push(clean);
  };

  add(BOOTSTRAP_ADMIN_EMAIL);
  for (const e of emails) add(e);
  for (const e of extras) add(e);

  return ordered.slice(0, BLUEPRINT_LIMITS.MAX_ALLOWED_EMAILS);
}

export function extractTimestampIso(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as {
      toDate?: () => Date;
      seconds?: unknown;
      nanoseconds?: unknown;
    };
    if (typeof obj.toDate === 'function') {
      try {
        const d = obj.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : undefined;
      } catch {
        return undefined;
      }
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanos =
        typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds)
          ? obj.nanoseconds
          : 0;
      const ms = obj.seconds * 1000 + Math.floor(nanos / 1_000_000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }
  }
  return undefined;
}

export function hydrateCloudRecord<T>(raw: Record<string, unknown>): T {
  const createdAtIso =
    extractTimestampIso(raw.createdAt) ?? extractTimestampIso(raw.createdAtIso);
  const updatedAtIso =
    extractTimestampIso(raw.updatedAt) ??
    extractTimestampIso(raw.updatedAtIso) ??
    createdAtIso;

  return {
    ...raw,
    ...(createdAtIso ? { createdAtIso } : {}),
    ...(updatedAtIso ? { updatedAtIso } : {}),
  } as T;
}

export function sortInventoryItems(items: InventoryItem[]): InventoryItem[] {
  return [...items].sort((a, b) => {
    const skuCmp = (a.sku ?? '').localeCompare(b.sku ?? '');
    if (skuCmp !== 0) return skuCmp;
    return (a.name ?? '').localeCompare(b.name ?? '');
  });
}

export function sortSalesRecords(sales: SaleRecord[]): SaleRecord[] {
  return [...sales].sort((a, b) => {
    const dateCmp = (b.saleDate ?? '').localeCompare(a.saleDate ?? '');
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '');
    if (createdCmp !== 0) return createdCmp;
    return (b.receiptNumber ?? '').localeCompare(a.receiptNumber ?? '');
  });
}

export function sortPurchaseRecords(purchases: PurchaseRecord[]): PurchaseRecord[] {
  return [...purchases].sort((a, b) => {
    const dateCmp = (b.purchaseDate ?? '').localeCompare(a.purchaseDate ?? '');
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '');
    if (createdCmp !== 0) return createdCmp;
    return (b.invoiceNumber ?? '').localeCompare(a.invoiceNumber ?? '');
  });
}

export function sortExpenseRecords(expenses: ExpenseRecord[]): ExpenseRecord[] {
  return [...expenses].sort((a, b) => {
    const dateCmp = (b.expenseDate ?? '').localeCompare(a.expenseDate ?? '');
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '');
    if (createdCmp !== 0) return createdCmp;
    return (b.id ?? '').localeCompare(a.id ?? '');
  });
}

export function sortStaffUsers(staff: StaffUser[]): StaffUser[] {
  return [...staff].sort((a, b) => {
    if (a.isMaster !== b.isMaster) return a.isMaster ? -1 : 1;
    const nameCmp = (a.name ?? '').localeCompare(b.name ?? '');
    if (nameCmp !== 0) return nameCmp;
    return (a.username ?? '').localeCompare(b.username ?? '');
  });
}

export function sortDeviceSessions(sessions: DeviceSession[]): DeviceSession[] {
  return [...sessions].sort((a, b) => {
    const timeCmp = (b.updatedAtIso ?? '').localeCompare(a.updatedAtIso ?? '');
    if (timeCmp !== 0) return timeCmp;
    if (a.revoked !== b.revoked) return a.revoked ? 1 : -1;
    return (a.id ?? '').localeCompare(b.id ?? '');
  });
}

export function sortAuthorizedEmails(
  records: AuthorizedEmailRecord[]
): AuthorizedEmailRecord[] {
  return [...records].sort((a, b) => {
    const aOwner = normalizeCloudEmail(a.email) === BOOTSTRAP_ADMIN_EMAIL;
    const bOwner = normalizeCloudEmail(b.email) === BOOTSTRAP_ADMIN_EMAIL;
    if (aOwner !== bOwner) return aOwner ? -1 : 1;
    return normalizeCloudEmail(a.email).localeCompare(normalizeCloudEmail(b.email));
  });
}

export function extractNonSeedRecordsForCloudMigration(
  local: LocalStoreMigrationCandidate,
  existing: ExistingCloudIdSets
): PendingCloudMigration {
  const filterNew = <T extends { id: string }>(
    list: readonly T[] | undefined,
    seedSet: ReadonlySet<string>,
    cloudSet: ReadonlySet<string>
  ): T[] => {
    if (!Array.isArray(list)) return [];
    return list.filter(
      (rec) =>
        rec &&
        typeof rec.id === 'string' &&
        BLUEPRINT_LIMITS.ID_PATTERN.test(rec.id) &&
        !seedSet.has(rec.id) &&
        !cloudSet.has(rec.id)
    );
  };

  const authorizedEmails = filterNew(
    local.authorizedEmails,
    DEFAULT_SEED_IDS.authorizedEmails,
    existing.authorizedEmails
  );
  const staff = filterNew(local.staff, DEFAULT_SEED_IDS.staff, existing.staff);
  const inventory = filterNew(
    local.inventory,
    DEFAULT_SEED_IDS.inventory,
    existing.inventory
  );
  const sales = filterNew(local.sales, DEFAULT_SEED_IDS.sales, existing.sales);
  const purchases = filterNew(
    local.purchases,
    DEFAULT_SEED_IDS.purchases,
    existing.purchases
  );
  const expenses = filterNew(
    local.expenses,
    DEFAULT_SEED_IDS.expenses,
    existing.expenses
  );

  return {
    authorizedEmails,
    staff,
    inventory,
    sales,
    purchases,
    expenses,
    totalCount:
      authorizedEmails.length +
      staff.length +
      inventory.length +
      sales.length +
      purchases.length +
      expenses.length,
  };
}
