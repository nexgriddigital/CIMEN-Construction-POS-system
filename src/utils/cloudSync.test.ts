import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractNonSeedRecordsForCloudMigration,
  extractTimestampIso,
  hydrateCloudRecord,
  normalizeAllowedEmails,
  normalizeCloudEmail,
  sortAuthorizedEmails,
  sortDeviceSessions,
  sortExpenseRecords,
  sortInventoryItems,
  sortPurchaseRecords,
  sortSalesRecords,
  sortStaffUsers,
} from './cloudSync';
import { BOOTSTRAP_ADMIN_EMAIL, InventoryItem } from '../types/pos';
import { SEED_INVENTORY, SEED_SALES } from '../data/seedData';

test('normalizeCloudEmail and normalizeAllowedEmails lowercase and deduplicate emails with admin first', () => {
  assert.equal(normalizeCloudEmail('  Branch.Tablet@GMAIL.com '), 'branch.tablet@gmail.com');
  const merged = normalizeAllowedEmails(
    ['branch1@gmail.com', 'NEXGRIDDIGITAL@GMAIL.COM', 'branch1@gmail.com'],
    ['Branch2@Gmail.com', 'invalid-email']
  );
  assert.deepEqual(merged, [
    BOOTSTRAP_ADMIN_EMAIL,
    'branch1@gmail.com',
    'branch2@gmail.com',
  ]);
});

test('extractTimestampIso and hydrateCloudRecord convert Firestore Timestamp objects to ISO strings', () => {
  const sampleDate = new Date('2026-12-02T10:30:00.000Z');
  assert.equal(extractTimestampIso({ toDate: () => sampleDate }), '2026-12-02T10:30:00.000Z');
  assert.equal(
    extractTimestampIso({ seconds: 1796207400, nanoseconds: 0 }),
    new Date(1796207400 * 1000).toISOString()
  );

  const hydrated = hydrateCloudRecord<InventoryItem>({
    id: 'inv-1',
    sku: 'CEM-01',
    name: 'Cement',
    category: 'Cement & Binders',
    unit: 'Bags',
    quantity: 20,
    reorderLevel: 5,
    costPrice: 800,
    sellingPrice: 950,
    supplier: 'Derba',
    createdAt: { toDate: () => new Date('2026-12-01T08:00:00.000Z') },
    updatedAt: { toDate: () => sampleDate },
  });

  assert.equal(hydrated.updatedAtIso, '2026-12-02T10:30:00.000Z');
});

test('deterministic sorters order sales, purchases, expenses, inventory, staff, sessions, and emails consistently', () => {
  const sortedSales = sortSalesRecords([
    { ...SEED_SALES[0], id: 's1', saleDate: '2026-12-01', receiptNumber: 'CMN-2026-1001' },
    { ...SEED_SALES[1], id: 's2', saleDate: '2026-12-02', receiptNumber: 'CMN-2026-1002' },
  ]);
  assert.equal(sortedSales[0].id, 's2');

  const sortedInv = sortInventoryItems([
    { ...SEED_INVENTORY[0], id: 'b', sku: 'STL-01' },
    { ...SEED_INVENTORY[0], id: 'a', sku: 'AGG-01' },
  ]);
  assert.equal(sortedInv[0].id, 'a');

  const sortedStaff = sortStaffUsers([
    {
      id: 'stf-2',
      name: 'Zack',
      username: 'zack',
      passwordHash: 'h'.repeat(32),
      passwordSalt: 's'.repeat(16),
      role: 'cashier',
      active: true,
      isMaster: false,
      sessionEpoch: 1,
    },
    {
      id: 'stf-1',
      name: 'Mekdes',
      username: 'mekdes',
      passwordHash: 'h'.repeat(32),
      passwordSalt: 's'.repeat(16),
      role: 'master',
      active: true,
      isMaster: true,
      sessionEpoch: 1,
    },
  ]);
  assert.equal(sortedStaff[0].isMaster, true);

  const sortedSessions = sortDeviceSessions([
    {
      id: 'd1',
      staffId: 's1',
      staffName: 'A',
      deviceLabel: 'Web',
      sessionEpoch: 1,
      revoked: false,
      updatedAtIso: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'd2',
      staffId: 's2',
      staffName: 'B',
      deviceLabel: 'Tablet',
      sessionEpoch: 1,
      revoked: false,
      updatedAtIso: '2026-12-02T10:00:00.000Z',
    },
  ]);
  assert.equal(sortedSessions[0].id, 'd2');

  const sortedEmails = sortAuthorizedEmails([
    { id: 'a2', email: 'cashier@gmail.com' },
    { id: 'a1', email: BOOTSTRAP_ADMIN_EMAIL },
  ]);
  assert.equal(sortedEmails[0].email, BOOTSTRAP_ADMIN_EMAIL);

  assert.equal(
    sortPurchaseRecords([
      {
        id: 'p1',
        invoiceNumber: '1',
        supplierName: 'A',
        isCogs: true,
        items: [],
        subtotal: 10,
        vatAmount: 1.5,
        totalAmount: 11.5,
        recordedByStaffId: 's',
        recordedByName: 'M',
        purchaseDate: '2026-12-01',
      },
      {
        id: 'p2',
        invoiceNumber: '2',
        supplierName: 'B',
        isCogs: false,
        items: [],
        subtotal: 10,
        vatAmount: 1.5,
        totalAmount: 11.5,
        recordedByStaffId: 's',
        recordedByName: 'M',
        purchaseDate: '2026-12-03',
      },
    ])[0].id,
    'p2'
  );

  assert.equal(
    sortExpenseRecords([
      {
        id: 'e1',
        category: 'Rent Expense',
        payee: 'A',
        amount: 100,
        expenseDate: '2026-12-01',
        recordedByStaffId: 's',
        recordedByName: 'M',
      },
      {
        id: 'e2',
        category: 'Utilities - Power',
        payee: 'B',
        amount: 200,
        expenseDate: '2026-12-05',
        recordedByStaffId: 's',
        recordedByName: 'M',
      },
    ])[0].id,
    'e2'
  );
});

test('extractNonSeedRecordsForCloudMigration migrates only custom records not in seed or cloud', () => {
  const migration = extractNonSeedRecordsForCloudMigration(
    {
      inventory: [
        SEED_INVENTORY[0], // seed ID -> skipped
        { ...SEED_INVENTORY[1], id: 'inv-custom-99' }, // already in cloud -> skipped
        { ...SEED_INVENTORY[2], id: 'inv-custom-100' }, // custom & not in cloud -> migrated
      ],
      sales: [
        SEED_SALES[0], // seed ID -> skipped
        { ...SEED_SALES[1], id: 'sale-custom-55' }, // custom -> migrated
      ],
      expenses: [],
    },
    {
      authorizedEmails: new Set(),
      staff: new Set(),
      inventory: new Set(['inv-custom-99']),
      sales: new Set(),
      purchases: new Set(),
      expenses: new Set(),
    }
  );

  assert.equal(migration.inventory.length, 1);
  assert.equal(migration.inventory[0].id, 'inv-custom-100');
  assert.equal(migration.sales.length, 1);
  assert.equal(migration.sales[0].id, 'sale-custom-55');
  assert.equal(migration.totalCount, 2);
});
