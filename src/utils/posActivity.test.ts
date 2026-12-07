import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActivityFeed,
  buildDashboardMetrics,
  filterActivityFeed,
} from './posActivity';
import {
  SEED_EXPENSES,
  SEED_INVENTORY,
  SEED_PURCHASES,
  SEED_SALES,
} from '../data/seedData';
import { DeviceSession } from '../types/pos';

const sampleSessions: DeviceSession[] = [
  {
    id: 'dev-1-staff-master-mekdes',
    staffId: 'staff-master-mekdes',
    staffName: 'Mekdes',
    deviceLabel: 'Web POS Terminal',
    sessionEpoch: 1,
    revoked: false,
    updatedAtIso: '2026-12-02T09:15:00.000Z',
  },
  {
    id: 'dev-2-staff-cashier-abebe',
    staffId: 'staff-cashier-abebe',
    staffName: 'Abebe Bekele',
    deviceLabel: 'Android Terminal',
    sessionEpoch: 2,
    revoked: true,
    updatedAtIso: '2026-12-01T17:00:00.000Z',
  },
];

test('buildActivityFeed aggregates sales, credit payments, purchases, expenses, and sessions newest-first', () => {
  const feed = buildActivityFeed({
    sales: SEED_SALES,
    purchases: SEED_PURCHASES,
    expenses: SEED_EXPENSES,
    inventory: SEED_INVENTORY,
    deviceSessions: sampleSessions,
  });

  // 2 sales + 1 credit payment (for credit sale CMN-2026-1002; cash sale payment is not duplicated)
  // + 2 purchases + 4 expenses + 2 sessions = 11 events
  assert.equal(feed.length, 11);
  assert.equal(feed[0].category, 'session');
  assert.equal(feed[0].actor, 'Mekdes');

  const creditPayEvents = feed.filter((e) => e.category === 'credit_payment');
  assert.equal(creditPayEvents.length, 1);
  assert.equal(creditPayEvents[0].amount, 20000);
  assert.equal(creditPayEvents[0].targetSection, 'credit');
});

test('filterActivityFeed filters by category, search text, and date range', () => {
  const feed = buildActivityFeed({
    sales: SEED_SALES,
    purchases: SEED_PURCHASES,
    expenses: SEED_EXPENSES,
    inventory: SEED_INVENTORY,
    deviceSessions: sampleSessions,
  });

  const onlyExpenses = filterActivityFeed(feed, {
    category: 'expense',
    search: '',
    startDate: '',
    endDate: '',
  });
  assert.equal(onlyExpenses.length, 4);

  const searchBole = filterActivityFeed(feed, {
    category: 'all',
    search: 'Bole Heights',
    startDate: '',
    endDate: '',
  });
  assert.equal(searchBole.length, 2); // Credit sale + initial deposit payment

  const todayOnly = filterActivityFeed(feed, {
    category: 'all',
    search: '',
    startDate: '2026-12-02',
    endDate: '2026-12-02',
  });
  assert.equal(todayOnly.length, 1);
  assert.equal(todayOnly[0].id, 'act-ses-dev-1-staff-master-mekdes');
});

test('buildDashboardMetrics accurately computes monthly totals, open credit receivables, and low-stock alerts', () => {
  const metrics = buildDashboardMetrics({
    sales: SEED_SALES,
    purchases: SEED_PURCHASES,
    expenses: SEED_EXPENSES,
    inventory: SEED_INVENTORY,
    deviceSessions: sampleSessions,
    scope: 'month',
    referenceDate: '2026-12-02',
  });

  assert.equal(metrics.salesCount, 2);
  assert.equal(metrics.grossSalesInclVat, 96715); // 44505 + 52210
  assert.equal(metrics.vatCollected, 12615); // 5805 + 6810
  assert.equal(metrics.cashCollected, 64505); // 44505 + 20000
  assert.equal(metrics.openCreditCount, 1);
  assert.equal(metrics.totalCreditOutstanding, 32210);
  assert.equal(metrics.cogsPurchasesTotal, 94300);
  assert.equal(metrics.nonCogsPurchasesTotal, 7475);
  assert.equal(metrics.totalExpenses, 65650); // 45000 + 1450 + 4200 + 15000
  assert.equal(metrics.lowStockItems.length, 1); // Marine Formwork Plywood 18mm (24 <= 30)
  assert.equal(metrics.activeTerminalCount, 1);
});

test('buildActivityFeed and buildDashboardMetrics omit hidden operator sessions and mask hidden actor names', () => {
  const hiddenSession: DeviceSession = {
    id: 'dev-hidden-1',
    staffId: 'staff-hidden-amanueal',
    staffName: 'Amanueal Getahun',
    deviceLabel: 'Hidden Terminal',
    sessionEpoch: 1,
    revoked: false,
    updatedAtIso: '2026-12-03T10:00:00.000Z',
  };

  const expenseWithHiddenActor = [
    ...SEED_EXPENSES,
    {
      ...SEED_EXPENSES[0],
      id: 'exp-hidden-check',
      recordedByStaffId: 'staff-hidden-amanueal',
      recordedByName: 'Amanueal Getahun',
    },
  ];

  const feed = buildActivityFeed({
    sales: SEED_SALES,
    purchases: SEED_PURCHASES,
    expenses: expenseWithHiddenActor,
    inventory: SEED_INVENTORY,
    deviceSessions: [...sampleSessions, hiddenSession],
  });

  assert.equal(feed.some((e) => /amanueal/i.test(e.actor) || /amanueal/i.test(e.title)), false);
  const maskedExpense = feed.find((e) => e.id === 'act-exp-exp-hidden-check');
  assert.ok(maskedExpense);
  assert.equal(maskedExpense.actor, 'Store Terminal');

  const metrics = buildDashboardMetrics({
    sales: SEED_SALES,
    purchases: SEED_PURCHASES,
    expenses: SEED_EXPENSES,
    inventory: SEED_INVENTORY,
    deviceSessions: [...sampleSessions, hiddenSession],
    scope: 'month',
    referenceDate: '2026-12-02',
  });
  assert.equal(metrics.activeTerminalCount, 1);
});

