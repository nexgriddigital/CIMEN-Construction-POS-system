import {
  BLUEPRINT_LIMITS,
  CreditPaymentEntry,
  CreditStatus,
  ExpenseCategory,
  ExpenseRecord,
  InventoryItem,
  PurchaseLineItem,
  PurchaseRecord,
  ReportFilter,
  SaleLineItem,
  SaleRecord,
  VAT_RATE,
} from '../types/pos';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number, currency = 'ETB'): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${currency} ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'rec';
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${cleanPrefix}-${ts}-${rand}`.slice(0, BLUEPRINT_LIMITS.ID_MAX);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface CartInputLine {
  item: InventoryItem;
  quantity: number;
}

export interface CartTotals {
  lines: SaleLineItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  costTotal: number;
}

export function calculateCartTotals(
  cartLines: CartInputLine[],
  vatRate = VAT_RATE
): CartTotals {
  const lines: SaleLineItem[] = cartLines
    .filter((entry) => entry.quantity > 0)
    .map((entry) => {
      const lineSubtotal = roundMoney(entry.item.sellingPrice * entry.quantity);
      const lineVat = roundMoney(lineSubtotal * vatRate);
      const lineTotal = roundMoney(lineSubtotal + lineVat);
      return {
        itemId: entry.item.id,
        sku: entry.item.sku,
        name: entry.item.name,
        unit: entry.item.unit,
        quantity: entry.quantity,
        unitPrice: entry.item.sellingPrice,
        unitCost: entry.item.costPrice,
        lineSubtotal,
        lineVat,
        lineTotal,
      };
    });

  const subtotal = roundMoney(lines.reduce((sum, l) => sum + l.lineSubtotal, 0));
  const vatAmount = roundMoney(subtotal * vatRate);
  const totalAmount = roundMoney(subtotal + vatAmount);
  const costTotal = roundMoney(
    lines.reduce((sum, l) => sum + l.unitCost * l.quantity, 0)
  );

  return {
    lines,
    subtotal,
    vatAmount,
    totalAmount,
    costTotal,
  };
}

export function applySaleInventoryDeduction(
  inventory: InventoryItem[],
  saleLines: SaleLineItem[]
): { ok: true; updatedInventory: InventoryItem[] } | { ok: false; error: string } {
  const qtyById = new Map<string, number>();
  for (const line of saleLines) {
    qtyById.set(line.itemId, (qtyById.get(line.itemId) ?? 0) + line.quantity);
  }

  for (const [itemId, requestedQty] of qtyById.entries()) {
    const found = inventory.find((i) => i.id === itemId);
    if (!found) {
      return { ok: false, error: `Item ${itemId} no longer exists in inventory.` };
    }
    if (requestedQty <= 0) {
      return { ok: false, error: `Invalid quantity for ${found.name}.` };
    }
    if (found.quantity < requestedQty) {
      return {
        ok: false,
        error: `Insufficient stock for ${found.name} (Available: ${found.quantity} ${found.unit}, Requested: ${requestedQty}).`,
      };
    }
  }

  const updatedInventory = inventory.map((item) => {
    const deduct = qtyById.get(item.id) ?? 0;
    if (deduct === 0) return item;
    return {
      ...item,
      quantity: roundMoney(item.quantity - deduct),
    };
  });

  return { ok: true, updatedInventory };
}

export function applyPurchaseInventoryUpdate(
  inventory: InventoryItem[],
  purchaseLines: PurchaseLineItem[],
  isCogs: boolean
): InventoryItem[] {
  if (!isCogs) {
    // Non-COGS purchases do NOT add to inventory stock
    return inventory;
  }

  const lineMap = new Map<string, { qty: number; unitCost: number }>();
  for (const line of purchaseLines) {
    if (!line.itemId || line.quantity <= 0) continue;
    const prev = lineMap.get(line.itemId);
    lineMap.set(line.itemId, {
      qty: (prev?.qty ?? 0) + line.quantity,
      unitCost: line.unitCost > 0 ? line.unitCost : prev?.unitCost ?? 0,
    });
  }

  return inventory.map((item) => {
    const update = lineMap.get(item.id);
    if (!update) return item;
    return {
      ...item,
      quantity: roundMoney(item.quantity + update.qty),
      costPrice: update.unitCost > 0 ? roundMoney(update.unitCost) : item.costPrice,
    };
  });
}

export function computeCreditPaymentUpdate(
  sale: SaleRecord,
  paymentAmount: number,
  method: string,
  note: string,
  recordedBy: string,
  dateStr: string
): { ok: true; updatedSale: SaleRecord } | { ok: false; error: string } {
  if (paymentAmount <= 0) {
    return { ok: false, error: 'Payment amount must be greater than zero.' };
  }
  if (sale.balanceDue <= 0) {
    return { ok: false, error: 'This credit sale is already fully settled.' };
  }

  const applied = roundMoney(Math.min(paymentAmount, sale.balanceDue));
  const nextPaid = roundMoney(sale.amountPaid + applied);
  const nextBalance = roundMoney(Math.max(0, sale.totalAmount - nextPaid));
  const nextStatus: CreditStatus =
    nextBalance <= 0.005 ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';

  const paymentEntry: CreditPaymentEntry = {
    id: generateSafeId('pay'),
    amount: applied,
    method: sanitizeText(method || 'Cash', 40),
    date: dateStr,
    note: sanitizeText(note, 120),
    recordedBy: sanitizeText(recordedBy, 100),
  };

  return {
    ok: true,
    updatedSale: {
      ...sale,
      amountPaid: nextPaid,
      balanceDue: nextBalance <= 0.005 ? 0 : nextBalance,
      creditStatus: nextStatus,
      payments: [...sale.payments, paymentEntry].slice(-BLUEPRINT_LIMITS.MAX_PAYMENTS),
    },
  };
}

export interface SaleCheckoutValidationInput {
  saleType: 'cash' | 'credit';
  lineCount: number;
  totalAmount: number;
  initialDeposit?: number;
  customerName?: string;
  customerPhone?: string;
  customerSite?: string;
  dueDate?: string;
}

export function validateSaleCheckoutInput(
  input: SaleCheckoutValidationInput
): { ok: true } | { ok: false; error: string } {
  if (input.lineCount <= 0) {
    return { ok: false, error: 'Add at least one construction material to complete the sale.' };
  }

  if (input.saleType === 'credit') {
    if (!input.customerName?.trim()) {
      return {
        ok: false,
        error: 'Nearby store name is required. Credit sales are only issued to nearby stores, not direct customers.',
      };
    }
    if (!input.customerPhone?.trim()) {
      return { ok: false, error: 'Store contact phone is required for a Store Credit Sale.' };
    }
    if (!input.customerSite?.trim()) {
      return { ok: false, error: 'Store location / area is required for a Store Credit Sale.' };
    }
    if (!input.dueDate?.trim()) {
      return { ok: false, error: 'Credit due date is required for a Store Credit Sale.' };
    }
    const deposit = input.initialDeposit ?? 0;
    if (Number.isNaN(deposit) || deposit < 0) {
      return { ok: false, error: 'Initial deposit cannot be negative.' };
    }
    if (deposit > input.totalAmount) {
      return { ok: false, error: 'Initial deposit cannot exceed Grand Total.' };
    }
  }

  return { ok: true };
}

export interface NearbyStoreProfile {
  name: string;
  phone: string;
  location: string;
}

export function extractNearbyStoreProfiles(sales: SaleRecord[]): NearbyStoreProfile[] {
  const byName = new Map<string, NearbyStoreProfile>();
  for (const sale of sales) {
    if (sale.saleType !== 'credit') continue;
    const cleanName = sale.customerName?.trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    const existing = byName.get(key);
    const phone = sale.customerPhone?.trim() || existing?.phone || '';
    const location = sale.customerSite?.trim() || existing?.location || '';
    byName.set(key, {
      name: existing?.name || cleanName,
      phone,
      location,
    });
  }
  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function isDateInPeriod(dateStr: string, filter: ReportFilter): boolean {
  const normalized = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return false;

  if (filter.mode === 'monthly') {
    const prefix = `${filter.year}-${String(filter.month).padStart(2, '0')}`;
    return normalized.startsWith(prefix);
  }
  if (filter.mode === 'yearly') {
    return normalized.startsWith(`${filter.year}-`);
  }
  if (filter.mode === 'ytd') {
    const start = `${filter.year}-01-01`;
    const end = filter.asOfDate || `${filter.year}-12-31`;
    return normalized >= start && normalized <= end;
  }
  // range
  if (filter.startDate && normalized < filter.startDate) return false;
  if (filter.endDate && normalized > filter.endDate) return false;
  return true;
}

export function filterRecordsByPeriod<T>(
  records: T[],
  getDate: (item: T) => string,
  filter: ReportFilter
): T[] {
  return records.filter((item) => isDateInPeriod(getDate(item), filter));
}

export interface SalesReportSummary {
  transactionCount: number;
  cashCount: number;
  creditCount: number;
  netSalesExVat: number;
  vatCollected: number;
  grossSalesInclVat: number;
  cashCollected: number;
  creditOutstanding: number;
  cogsTotal: number;
  grossProfit: number;
}

export function buildSalesReportSummary(sales: SaleRecord[]): SalesReportSummary {
  let cashCount = 0;
  let creditCount = 0;
  let netSalesExVat = 0;
  let vatCollected = 0;
  let grossSalesInclVat = 0;
  let cashCollected = 0;
  let creditOutstanding = 0;
  let cogsTotal = 0;

  for (const s of sales) {
    if (s.saleType === 'cash') cashCount += 1;
    else creditCount += 1;
    netSalesExVat += s.subtotal;
    vatCollected += s.vatAmount;
    grossSalesInclVat += s.totalAmount;
    cashCollected += s.amountPaid;
    creditOutstanding += s.balanceDue;
    cogsTotal += s.costTotal;
  }

  const net = roundMoney(netSalesExVat);
  const cogs = roundMoney(cogsTotal);
  return {
    transactionCount: sales.length,
    cashCount,
    creditCount,
    netSalesExVat: net,
    vatCollected: roundMoney(vatCollected),
    grossSalesInclVat: roundMoney(grossSalesInclVat),
    cashCollected: roundMoney(cashCollected),
    creditOutstanding: roundMoney(creditOutstanding),
    cogsTotal: cogs,
    grossProfit: roundMoney(net - cogs),
  };
}

export interface PurchaseReportSummary {
  purchaseCount: number;
  cogsCount: number;
  nonCogsCount: number;
  cogsTotal: number;
  nonCogsTotal: number;
  totalPurchases: number;
  totalVatInput: number;
  unitsRestocked: number;
}

export function buildPurchaseReportSummary(
  purchases: PurchaseRecord[]
): PurchaseReportSummary {
  let cogsCount = 0;
  let nonCogsCount = 0;
  let cogsTotal = 0;
  let nonCogsTotal = 0;
  let totalVatInput = 0;
  let unitsRestocked = 0;

  for (const p of purchases) {
    if (p.isCogs) {
      cogsCount += 1;
      cogsTotal += p.totalAmount;
      for (const item of p.items) {
        unitsRestocked += item.quantity;
      }
    } else {
      nonCogsCount += 1;
      nonCogsTotal += p.totalAmount;
    }
    totalVatInput += p.vatAmount;
  }

  return {
    purchaseCount: purchases.length,
    cogsCount,
    nonCogsCount,
    cogsTotal: roundMoney(cogsTotal),
    nonCogsTotal: roundMoney(nonCogsTotal),
    totalPurchases: roundMoney(cogsTotal + nonCogsTotal),
    totalVatInput: roundMoney(totalVatInput),
    unitsRestocked: roundMoney(unitsRestocked),
  };
}

export interface CategoryValuation {
  category: string;
  skuCount: number;
  totalUnits: number;
  costValue: number;
  salesValueExVat: number;
  salesValueInclVat: number;
}

export interface InventoryValuationSummary {
  skuCount: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  costValue: number;
  salesValueExVat: number;
  salesValueInclVat: number;
  potentialMargin: number;
  byCategory: CategoryValuation[];
}

export function buildInventoryValuation(
  inventory: InventoryItem[],
  vatRate = VAT_RATE
): InventoryValuationSummary {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let costValue = 0;
  let salesValueExVat = 0;

  const catMap = new Map<string, CategoryValuation>();

  for (const item of inventory) {
    const itemCostVal = roundMoney(item.quantity * item.costPrice);
    const itemSalesVal = roundMoney(item.quantity * item.sellingPrice);
    const itemSalesIncl = roundMoney(itemSalesVal * (1 + vatRate));

    totalUnits += item.quantity;
    if (item.quantity <= 0) outOfStockCount += 1;
    else if (item.quantity <= item.reorderLevel) lowStockCount += 1;

    costValue += itemCostVal;
    salesValueExVat += itemSalesVal;

    const existing = catMap.get(item.category) ?? {
      category: item.category,
      skuCount: 0,
      totalUnits: 0,
      costValue: 0,
      salesValueExVat: 0,
      salesValueInclVat: 0,
    };

    existing.skuCount += 1;
    existing.totalUnits = roundMoney(existing.totalUnits + item.quantity);
    existing.costValue = roundMoney(existing.costValue + itemCostVal);
    existing.salesValueExVat = roundMoney(existing.salesValueExVat + itemSalesVal);
    existing.salesValueInclVat = roundMoney(existing.salesValueInclVat + itemSalesIncl);
    catMap.set(item.category, existing);
  }

  const roundedCost = roundMoney(costValue);
  const roundedSalesEx = roundMoney(salesValueExVat);
  const roundedSalesIncl = roundMoney(roundedSalesEx * (1 + vatRate));

  return {
    skuCount: inventory.length,
    totalUnits: roundMoney(totalUnits),
    lowStockCount,
    outOfStockCount,
    costValue: roundedCost,
    salesValueExVat: roundedSalesEx,
    salesValueInclVat: roundedSalesIncl,
    potentialMargin: roundMoney(roundedSalesEx - roundedCost),
    byCategory: Array.from(catMap.values()).sort((a, b) => b.costValue - a.costValue),
  };
}

export function summarizeExpensesByCategory(
  expenses: ExpenseRecord[]
): Record<ExpenseCategory, number> & { total: number } {
  const totals: Record<ExpenseCategory, number> & { total: number } = {
    'Rent Expense': 0,
    'Utilities - Water': 0,
    'Utilities - Power': 0,
    'Accountant Payment': 0,
    'Other Expense': 0,
    total: 0,
  };

  for (const exp of expenses) {
    totals[exp.category] = roundMoney((totals[exp.category] ?? 0) + exp.amount);
    totals.total = roundMoney(totals.total + exp.amount);
  }
  return totals;
}

export interface MonthlyVatDeclaration {
  monthKey: string; // YYYY-MM
  salesCount: number;
  purchaseCount: number;
  taxableSalesSubtotal: number;
  vatPayable: number;
  taxablePurchasesSubtotal: number;
  vatReceivable: number;
  openingCarryForward: number;
  totalDeductibleVat: number;
  actualVatPayableToMor: number;
  closingCarryForward: number;
}

export interface VatReportSummary {
  months: MonthlyVatDeclaration[];
  openingCarryForward: number;
  vatPayable: number;
  vatReceivable: number;
  totalDeductibleVat: number;
  actualVatPayableToMor: number;
  carryForwardBalance: number;
  taxableSalesSubtotal: number;
  taxablePurchasesSubtotal: number;
  salesCount: number;
  purchaseCount: number;
}

function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function incrementMonthKey(monthKey: string): string {
  const parsed = parseMonthKey(monthKey);
  if (!parsed) return monthKey;
  if (parsed.month === 12) {
    return formatMonthKey(parsed.year + 1, 1);
  }
  return formatMonthKey(parsed.year, parsed.month + 1);
}

function enumerateMonthKeys(startMonth: string, endMonth: string): string[] {
  if (!startMonth || !endMonth || startMonth > endMonth) return [];
  const list: string[] = [];
  let cursor = startMonth;
  let guard = 0;
  while (cursor <= endMonth && guard < 240) {
    list.push(cursor);
    cursor = incrementMonthKey(cursor);
    guard += 1;
  }
  return list;
}

function resolvePeriodMonthRange(
  filter: ReportFilter,
  allMonthKeys: string[]
): { startMonth: string; endMonth: string } {
  if (filter.mode === 'monthly') {
    const mk = formatMonthKey(filter.year, filter.month);
    return { startMonth: mk, endMonth: mk };
  }
  if (filter.mode === 'yearly') {
    return {
      startMonth: formatMonthKey(filter.year, 1),
      endMonth: formatMonthKey(filter.year, 12),
    };
  }
  if (filter.mode === 'ytd') {
    const endMk =
      filter.asOfDate && /^\d{4}-\d{2}/.test(filter.asOfDate)
        ? filter.asOfDate.slice(0, 7)
        : formatMonthKey(filter.year, 12);
    return {
      startMonth: formatMonthKey(filter.year, 1),
      endMonth: endMk,
    };
  }
  // range
  const startMk =
    filter.startDate && /^\d{4}-\d{2}/.test(filter.startDate)
      ? filter.startDate.slice(0, 7)
      : allMonthKeys[0] || formatMonthKey(filter.year, filter.month);
  const endMk =
    filter.endDate && /^\d{4}-\d{2}/.test(filter.endDate)
      ? filter.endDate.slice(0, 7)
      : allMonthKeys[allMonthKeys.length - 1] || startMk;
  return {
    startMonth: startMk,
    endMonth: endMk >= startMk ? endMk : startMk,
  };
}

export function buildVatReportSummary(
  sales: SaleRecord[],
  purchases: PurchaseRecord[],
  filter: ReportFilter
): VatReportSummary {
  // Aggregate ALL historical transactions by YYYY-MM so pre-period carry forward is exact
  const allMonthBuckets = new Map<
    string,
    {
      salesCount: number;
      purchaseCount: number;
      taxableSalesSubtotal: number;
      vatPayable: number;
      taxablePurchasesSubtotal: number;
      vatReceivable: number;
    }
  >();

  const ensureBucket = (
    target: typeof allMonthBuckets,
    monthKey: string
  ) => {
    let bucket = target.get(monthKey);
    if (!bucket) {
      bucket = {
        salesCount: 0,
        purchaseCount: 0,
        taxableSalesSubtotal: 0,
        vatPayable: 0,
        taxablePurchasesSubtotal: 0,
        vatReceivable: 0,
      };
      target.set(monthKey, bucket);
    }
    return bucket;
  };

  for (const sale of sales) {
    const mk = sale.saleDate.slice(0, 7);
    if (!parseMonthKey(mk)) continue;
    const b = ensureBucket(allMonthBuckets, mk);
    b.salesCount += 1;
    b.taxableSalesSubtotal = roundMoney(b.taxableSalesSubtotal + sale.subtotal);
    b.vatPayable = roundMoney(b.vatPayable + sale.vatAmount);
  }

  for (const purchase of purchases) {
    const mk = purchase.purchaseDate.slice(0, 7);
    if (!parseMonthKey(mk)) continue;
    const b = ensureBucket(allMonthBuckets, mk);
    b.purchaseCount += 1;
    b.taxablePurchasesSubtotal = roundMoney(b.taxablePurchasesSubtotal + purchase.subtotal);
    b.vatReceivable = roundMoney(b.vatReceivable + purchase.vatAmount);
  }

  const sortedHistoryKeys = Array.from(allMonthBuckets.keys()).sort();
  const { startMonth, endMonth } = resolvePeriodMonthRange(filter, sortedHistoryKeys);

  // Compute carry forward entering startMonth from all strictly earlier months
  let openingCarryForwardForPeriod = 0;
  if (sortedHistoryKeys.length > 0 && sortedHistoryKeys[0] < startMonth) {
    let cursor = sortedHistoryKeys[0];
    let guard = 0;
    while (cursor < startMonth && guard < 240) {
      const bucket = allMonthBuckets.get(cursor);
      const payable = bucket?.vatPayable ?? 0;
      const receivable = bucket?.vatReceivable ?? 0;
      const totalDeductible = roundMoney(receivable + openingCarryForwardForPeriod);
      openingCarryForwardForPeriod = roundMoney(Math.max(0, totalDeductible - payable));
      cursor = incrementMonthKey(cursor);
      guard += 1;
    }
  }

  // Group period-filtered transactions (respects exact start/end dates in range & ytd modes)
  const periodSales = filterRecordsByPeriod(sales, (s) => s.saleDate, filter);
  const periodPurchases = filterRecordsByPeriod(purchases, (p) => p.purchaseDate, filter);
  const periodBuckets = new Map<
    string,
    {
      salesCount: number;
      purchaseCount: number;
      taxableSalesSubtotal: number;
      vatPayable: number;
      taxablePurchasesSubtotal: number;
      vatReceivable: number;
    }
  >();

  for (const sale of periodSales) {
    const mk = sale.saleDate.slice(0, 7);
    if (!parseMonthKey(mk)) continue;
    const b = ensureBucket(periodBuckets, mk);
    b.salesCount += 1;
    b.taxableSalesSubtotal = roundMoney(b.taxableSalesSubtotal + sale.subtotal);
    b.vatPayable = roundMoney(b.vatPayable + sale.vatAmount);
  }

  for (const purchase of periodPurchases) {
    const mk = purchase.purchaseDate.slice(0, 7);
    if (!parseMonthKey(mk)) continue;
    const b = ensureBucket(periodBuckets, mk);
    b.purchaseCount += 1;
    b.taxablePurchasesSubtotal = roundMoney(b.taxablePurchasesSubtotal + purchase.subtotal);
    b.vatReceivable = roundMoney(b.vatReceivable + purchase.vatAmount);
  }

  const periodMonthKeys = enumerateMonthKeys(startMonth, endMonth);
  let rollingCarryForward = openingCarryForwardForPeriod;
  const declarations: MonthlyVatDeclaration[] = [];

  for (const mk of periodMonthKeys) {
    const b = periodBuckets.get(mk);
    const vatPayable = b?.vatPayable ?? 0;
    const vatReceivable = b?.vatReceivable ?? 0;
    const opening = rollingCarryForward;
    const totalDeductibleVat = roundMoney(vatReceivable + opening);
    const actualVatPayableToMor = roundMoney(Math.max(0, vatPayable - totalDeductibleVat));
    const closingCarryForward = roundMoney(Math.max(0, totalDeductibleVat - vatPayable));

    declarations.push({
      monthKey: mk,
      salesCount: b?.salesCount ?? 0,
      purchaseCount: b?.purchaseCount ?? 0,
      taxableSalesSubtotal: b?.taxableSalesSubtotal ?? 0,
      vatPayable,
      taxablePurchasesSubtotal: b?.taxablePurchasesSubtotal ?? 0,
      vatReceivable,
      openingCarryForward: opening,
      totalDeductibleVat,
      actualVatPayableToMor,
      closingCarryForward,
    });

    rollingCarryForward = closingCarryForward;
  }

  // Filter out completely empty months when viewing multi-month periods unless they have opening carry-forward change or activity,
  // while keeping monthly mode (1 month) always visible and keeping consecutive active months readable.
  const activeDeclarations =
    filter.mode === 'monthly'
      ? declarations
      : declarations.filter(
          (row, idx) =>
            row.salesCount > 0 ||
            row.purchaseCount > 0 ||
            (idx === 0 && row.openingCarryForward > 0) ||
            declarations.length <= 12
        );

  let totalVatPayable = 0;
  let totalVatReceivable = 0;
  let totalActualPayableToMor = 0;
  let totalTaxableSales = 0;
  let totalTaxablePurchases = 0;
  let totalSalesCount = 0;
  let totalPurchaseCount = 0;

  for (const d of declarations) {
    totalVatPayable = roundMoney(totalVatPayable + d.vatPayable);
    totalVatReceivable = roundMoney(totalVatReceivable + d.vatReceivable);
    totalActualPayableToMor = roundMoney(totalActualPayableToMor + d.actualVatPayableToMor);
    totalTaxableSales = roundMoney(totalTaxableSales + d.taxableSalesSubtotal);
    totalTaxablePurchases = roundMoney(totalTaxablePurchases + d.taxablePurchasesSubtotal);
    totalSalesCount += d.salesCount;
    totalPurchaseCount += d.purchaseCount;
  }

  const finalCarryForward =
    declarations.length > 0
      ? declarations[declarations.length - 1].closingCarryForward
      : openingCarryForwardForPeriod;

  return {
    months: activeDeclarations,
    openingCarryForward: openingCarryForwardForPeriod,
    vatPayable: totalVatPayable,
    vatReceivable: totalVatReceivable,
    totalDeductibleVat: roundMoney(totalVatReceivable + openingCarryForwardForPeriod),
    actualVatPayableToMor: totalActualPayableToMor,
    carryForwardBalance: finalCarryForward,
    taxableSalesSubtotal: totalTaxableSales,
    taxablePurchasesSubtotal: totalTaxablePurchases,
    salesCount: totalSalesCount,
    purchaseCount: totalPurchaseCount,
  };
}

