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
