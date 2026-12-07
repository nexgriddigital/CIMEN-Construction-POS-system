import {
  AppSection,
  DeviceSession,
  ExpenseRecord,
  InventoryItem,
  PurchaseRecord,
  SaleRecord,
} from '../types/pos';
import {
  buildInventoryValuation,
  InventoryValuationSummary,
  roundMoney,
} from './posMath';
import {
  HIDDEN_SYSTEM_ATTRIBUTION_NAME,
  isHiddenOperator,
} from './authHelpers';

export type ActivityCategory =
  | 'sale'
  | 'credit_payment'
  | 'purchase'
  | 'expense'
  | 'inventory'
  | 'session';

export type AmountDirection = 'inflow' | 'outflow' | 'neutral';

export interface ActivityEvent {
  id: string;
  category: ActivityCategory;
  categoryLabel: string;
  title: string;
  description: string;
  reference: string;
  actor: string;
  date: string;
  sortKey: string;
  amount: number | null;
  amountDirection: AmountDirection;
  statusLabel: string;
  targetSection: AppSection;
}

export interface ActivityFeedInput {
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  deviceSessions: DeviceSession[];
}

export interface ActivityFilterOptions {
  category: 'all' | ActivityCategory;
  search: string;
  startDate: string;
  endDate: string;
}

export type DashboardScope = 'today' | 'month' | 'all';

export interface DashboardMetrics {
  scopeLabel: string;
  salesCount: number;
  cashSalesCount: number;
  creditSalesCount: number;
  netSalesExVat: number;
  vatCollected: number;
  grossSalesInclVat: number;
  cashCollected: number;
  cogsCostOfGoodsSold: number;
  grossProfit: number;
  purchasesCount: number;
  cogsPurchasesTotal: number;
  nonCogsPurchasesTotal: number;
  totalPurchases: number;
  expensesCount: number;
  totalExpenses: number;
  netOperatingCashFlow: number;
  openCreditCount: number;
  totalCreditOutstanding: number;
  overdueCreditCount: number;
  valuation: InventoryValuationSummary;
  lowStockItems: InventoryItem[];
  openCreditSales: SaleRecord[];
  activeTerminalCount: number;
}

export function buildActivityFeed(input: ActivityFeedInput): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  const safeActor = (name?: string) =>
    name && isHiddenOperator(name) ? HIDDEN_SYSTEM_ATTRIBUTION_NAME : name || 'POS Operator';

  for (const sale of input.sales) {
    const itemSummary =
      sale.items.length === 1
        ? `${sale.items[0].quantity} ${sale.items[0].unit} ${sale.items[0].name}`
        : `${sale.items.length} line items`;
    const counterpartyFallback =
      sale.saleType === 'credit' ? ' · Nearby Store' : ' · Direct Customer';
    const customerLabel = sale.customerName ? ` · ${sale.customerName}` : counterpartyFallback;
    events.push({
      id: `act-sale-${sale.id}`,
      category: 'sale',
      categoryLabel: sale.saleType === 'credit' ? 'Store Credit Sale' : 'Direct Sale',
      title:
        sale.saleType === 'credit'
          ? `Store Credit ${sale.receiptNumber}`
          : `POS Sale ${sale.receiptNumber}`,
      description: `${itemSummary}${customerLabel} (${sale.paymentMethod})`,
      reference: sale.receiptNumber,
      actor: safeActor(sale.recordedByName),
      date: sale.saleDate,
      sortKey: `${sale.saleDate}T20:00:00-${sale.id}`,
      amount: sale.totalAmount,
      amountDirection: 'inflow',
      statusLabel:
        sale.creditStatus === 'paid'
          ? 'Paid'
          : sale.creditStatus === 'partial'
            ? 'Partial Credit'
            : 'Unpaid Credit',
      targetSection: sale.saleType === 'credit' ? 'credit' : 'pos',
    });

    // Include follow-up credit payment entries (or all entries for credit sales beyond initial sale creation)
    sale.payments.forEach((pay, idx) => {
      if (sale.saleType === 'cash' && idx === 0 && pay.amount === sale.totalAmount) {
        return;
      }
      events.push({
        id: `act-pay-${sale.id}-${pay.id}`,
        category: 'credit_payment',
        categoryLabel: 'Store Credit Collection',
        title: `Store Credit Payment · ${sale.receiptNumber}`,
        description: `${sale.customerName || 'Nearby Store'} · ${pay.method}${pay.note ? ` · ${pay.note}` : ''}`,
        reference: sale.receiptNumber,
        actor: safeActor(pay.recordedBy || sale.recordedByName),
        date: pay.date,
        sortKey: `${pay.date}T21:${String(idx).padStart(2, '0')}:00-${pay.id}`,
        amount: pay.amount,
        amountDirection: 'inflow',
        statusLabel: 'Collected',
        targetSection: 'credit',
      });
    });
  }

  for (const pur of input.purchases) {
    const itemCountLabel =
      pur.items.length === 1
        ? `${pur.items[0].quantity} ${pur.items[0].unit} ${pur.items[0].name}`
        : `${pur.items.length} line items`;
    events.push({
      id: `act-pur-${pur.id}`,
      category: 'purchase',
      categoryLabel: pur.isCogs ? 'COGS Restock' : 'Non-COGS Purchase',
      title: `Purchase ${pur.invoiceNumber}`,
      description: `${pur.supplierName} · ${itemCountLabel}${pur.isCogs ? ' · Added to Stock' : ' · Expense Only'}`,
      reference: pur.invoiceNumber,
      actor: safeActor(pur.recordedByName),
      date: pur.purchaseDate,
      sortKey: `${pur.purchaseDate}T18:00:00-${pur.id}`,
      amount: pur.totalAmount,
      amountDirection: 'outflow',
      statusLabel: pur.isCogs ? 'COGS Stocked' : 'Non-COGS',
      targetSection: 'purchases',
    });
  }

  for (const exp of input.expenses) {
    events.push({
      id: `act-exp-${exp.id}`,
      category: 'expense',
      categoryLabel: exp.category,
      title: `${exp.category} · ${exp.payee}`,
      description: exp.description || `Paid to ${exp.payee}`,
      reference: exp.referenceNumber || exp.id,
      actor: safeActor(exp.recordedByName),
      date: exp.expenseDate,
      sortKey: `${exp.expenseDate}T16:00:00-${exp.id}`,
      amount: exp.amount,
      amountDirection: 'outflow',
      statusLabel: 'Recorded',
      targetSection: 'expenses',
    });
  }

  for (const item of input.inventory) {
    if (!item.updatedAtIso) continue;
    const datePart = item.updatedAtIso.slice(0, 10);
    events.push({
      id: `act-inv-${item.id}-${item.updatedAtIso}`,
      category: 'inventory',
      categoryLabel: 'Inventory Update',
      title: `Stock Updated · ${item.name}`,
      description: `SKU ${item.sku} · On hand: ${item.quantity} ${item.unit} · Unit sell: ${item.sellingPrice}`,
      reference: item.sku,
      actor: 'Inventory Sync',
      date: datePart,
      sortKey: `${item.updatedAtIso}-${item.id}`,
      amount: roundMoney(item.quantity * item.costPrice),
      amountDirection: 'neutral',
      statusLabel:
        item.quantity <= 0
          ? 'Out of Stock'
          : item.quantity <= item.reorderLevel
            ? 'Low Stock'
            : 'In Stock',
      targetSection: 'inventory',
    });
  }

  for (const session of input.deviceSessions) {
    if (isHiddenOperator(session.staffId) || isHiddenOperator(session.staffName)) {
      continue;
    }
    const iso = session.updatedAtIso || new Date().toISOString();
    const datePart = iso.slice(0, 10);
    events.push({
      id: `act-ses-${session.id}`,
      category: 'session',
      categoryLabel: 'Terminal Session',
      title: `${session.staffName} · ${session.deviceLabel}`,
      description: session.revoked
        ? 'Signed out across terminals'
        : 'Active terminal session',
      reference: session.id,
      actor: session.staffName,
      date: datePart,
      sortKey: `${iso}-${session.id}`,
      amount: null,
      amountDirection: 'neutral',
      statusLabel: session.revoked ? 'Signed Out' : 'Active',
      targetSection: 'staff',
    });
  }

  return events.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

export function filterActivityFeed(
  events: ActivityEvent[],
  filter: ActivityFilterOptions
): ActivityEvent[] {
  const q = filter.search.trim().toLowerCase();
  return events.filter((ev) => {
    if (filter.category !== 'all' && ev.category !== filter.category) {
      return false;
    }
    if (filter.startDate && ev.date < filter.startDate) {
      return false;
    }
    if (filter.endDate && ev.date > filter.endDate) {
      return false;
    }
    if (q) {
      const hay = `${ev.title} ${ev.description} ${ev.reference} ${ev.actor} ${ev.categoryLabel} ${ev.statusLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildDashboardMetrics(input: {
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  deviceSessions: DeviceSession[];
  scope: DashboardScope;
  referenceDate: string;
}): DashboardMetrics {
  const { sales, purchases, expenses, inventory, deviceSessions, scope, referenceDate } = input;
  const monthPrefix = referenceDate.slice(0, 7);

  const inScope = (dateStr: string): boolean => {
    const normalized = dateStr.slice(0, 10);
    if (scope === 'all') return true;
    if (scope === 'today') return normalized === referenceDate;
    return normalized.startsWith(monthPrefix);
  };

  const scopedSales = sales.filter((s) => inScope(s.saleDate));
  const scopedPurchases = purchases.filter((p) => inScope(p.purchaseDate));
  const scopedExpenses = expenses.filter((e) => inScope(e.expenseDate));

  let cashSalesCount = 0;
  let creditSalesCount = 0;
  let netSalesExVat = 0;
  let vatCollected = 0;
  let grossSalesInclVat = 0;
  let cashCollected = 0;
  let cogsCostOfGoodsSold = 0;

  for (const s of scopedSales) {
    if (s.saleType === 'cash') cashSalesCount += 1;
    else creditSalesCount += 1;
    netSalesExVat += s.subtotal;
    vatCollected += s.vatAmount;
    grossSalesInclVat += s.totalAmount;
    cashCollected += s.amountPaid;
    cogsCostOfGoodsSold += s.costTotal;
  }

  let cogsPurchasesTotal = 0;
  let nonCogsPurchasesTotal = 0;
  for (const p of scopedPurchases) {
    if (p.isCogs) cogsPurchasesTotal += p.totalAmount;
    else nonCogsPurchasesTotal += p.totalAmount;
  }

  let totalExpenses = 0;
  for (const e of scopedExpenses) {
    totalExpenses += e.amount;
  }

  // Open credit receivables are always evaluated across ALL open credit sales so nothing slips out of sight
  const openCreditSales = sales
    .filter((s) => s.balanceDue > 0.005)
    .sort((a, b) => b.balanceDue - a.balanceDue);

  const totalCreditOutstanding = roundMoney(
    openCreditSales.reduce((sum, s) => sum + s.balanceDue, 0)
  );
  const overdueCreditCount = openCreditSales.filter(
    (s) => Boolean(s.dueDate && s.dueDate < referenceDate)
  ).length;

  const valuation = buildInventoryValuation(inventory);
  const lowStockItems = inventory
    .filter((i) => i.quantity <= i.reorderLevel)
    .sort((a, b) => a.quantity - b.quantity);

  const totalPurchases = roundMoney(cogsPurchasesTotal + nonCogsPurchasesTotal);
  const roundedCashCollected = roundMoney(cashCollected);
  const roundedExpenses = roundMoney(totalExpenses);

  return {
    scopeLabel:
      scope === 'today'
        ? `Today (${referenceDate})`
        : scope === 'month'
          ? `Month (${monthPrefix})`
          : 'All Recorded History',
    salesCount: scopedSales.length,
    cashSalesCount,
    creditSalesCount,
    netSalesExVat: roundMoney(netSalesExVat),
    vatCollected: roundMoney(vatCollected),
    grossSalesInclVat: roundMoney(grossSalesInclVat),
    cashCollected: roundedCashCollected,
    cogsCostOfGoodsSold: roundMoney(cogsCostOfGoodsSold),
    grossProfit: roundMoney(netSalesExVat - cogsCostOfGoodsSold),
    purchasesCount: scopedPurchases.length,
    cogsPurchasesTotal: roundMoney(cogsPurchasesTotal),
    nonCogsPurchasesTotal: roundMoney(nonCogsPurchasesTotal),
    totalPurchases,
    expensesCount: scopedExpenses.length,
    totalExpenses: roundedExpenses,
    netOperatingCashFlow: roundMoney(
      roundedCashCollected - totalPurchases - roundedExpenses
    ),
    openCreditCount: openCreditSales.length,
    totalCreditOutstanding,
    overdueCreditCount,
    valuation,
    lowStockItems,
    openCreditSales,
    activeTerminalCount: deviceSessions.filter(
      (d) =>
        !d.revoked &&
        !isHiddenOperator(d.staffId) &&
        !isHiddenOperator(d.staffName)
    ).length,
  };
}
