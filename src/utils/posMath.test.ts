import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPurchaseInventoryUpdate,
  applySaleInventoryDeduction,
  buildInventoryValuation,
  buildPurchaseReportSummary,
  buildSalesReportSummary,
  buildVatReportSummary,
  calculateCartTotals,
  computeCreditPaymentUpdate,
  extractNearbyStoreProfiles,
  filterRecordsByPeriod,
  summarizeExpensesByCategory,
  validateSaleCheckoutInput,
} from './posMath';
import { hashPassword, verifyPassword } from './crypto';
import {
  ExpenseRecord,
  InventoryItem,
  PurchaseRecord,
  ReportFilter,
  SaleRecord,
} from '../types/pos';

const sampleInventory: InventoryItem[] = [
  {
    id: 'inv-cement',
    sku: 'CEM-OPC-50',
    name: 'OPC Cement 50kg Bag',
    category: 'Cement & Binders',
    unit: 'Bags',
    quantity: 100,
    reorderLevel: 20,
    costPrice: 800,
    sellingPrice: 1000,
    supplier: 'Derba Cement',
  },
  {
    id: 'inv-rebar',
    sku: 'STL-REB-12',
    name: 'Deformed Steel Rebar 12mm (12m)',
    category: 'Steel & Rebar',
    unit: 'Pcs',
    quantity: 10,
    reorderLevel: 15,
    costPrice: 1200,
    sellingPrice: 1500,
    supplier: 'Abyssinia Steel',
  },
];

test('calculateCartTotals computes exact 15% VAT and COGS cost total', () => {
  const totals = calculateCartTotals([
    { item: sampleInventory[0], quantity: 4 }, // 4 * 1000 = 4000
    { item: sampleInventory[1], quantity: 2 }, // 2 * 1500 = 3000
  ]);

  assert.equal(totals.subtotal, 7000);
  assert.equal(totals.vatAmount, 1050); // 15% of 7000
  assert.equal(totals.totalAmount, 8050);
  assert.equal(totals.costTotal, 4 * 800 + 2 * 1200); // 5600
});

test('applySaleInventoryDeduction deducts stock and rejects overselling', () => {
  const totals = calculateCartTotals([{ item: sampleInventory[0], quantity: 15 }]);
  const okRes = applySaleInventoryDeduction(sampleInventory, totals.lines);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.updatedInventory[0].quantity, 85);
    assert.equal(okRes.updatedInventory[1].quantity, 10);
  }

  const badTotals = calculateCartTotals([{ item: sampleInventory[1], quantity: 25 }]);
  const badRes = applySaleInventoryDeduction(sampleInventory, badTotals.lines);
  assert.equal(badRes.ok, false);
});

test('applyPurchaseInventoryUpdate adds stock ONLY when recorded as COGS', () => {
  const purchaseLines = [
    {
      itemId: 'inv-cement',
      sku: 'CEM-OPC-50',
      name: 'OPC Cement 50kg Bag',
      unit: 'Bags',
      quantity: 50,
      unitCost: 820,
      lineTotal: 41000,
    },
  ];

  // Non-COGS purchase does NOT increment inventory
  const nonCogs = applyPurchaseInventoryUpdate(sampleInventory, purchaseLines, false);
  assert.equal(nonCogs[0].quantity, 100);
  assert.equal(nonCogs[0].costPrice, 800);

  // COGS purchase DOES increment inventory and updates unit cost
  const cogs = applyPurchaseInventoryUpdate(sampleInventory, purchaseLines, true);
  assert.equal(cogs[0].quantity, 150);
  assert.equal(cogs[0].costPrice, 820);
});

test('computeCreditPaymentUpdate transitions unpaid -> partial -> paid', () => {
  const baseSale: SaleRecord = {
    id: 'sale-1',
    receiptNumber: 'REC-001',
    saleType: 'credit',
    items: [],
    subtotal: 10000,
    vatAmount: 1500,
    totalAmount: 11500,
    costTotal: 8000,
    amountPaid: 0,
    balanceDue: 11500,
    creditStatus: 'unpaid',
    paymentMethod: 'Credit',
    customerName: 'Abebe Construction',
    payments: [],
    recordedByStaffId: 'staff-master',
    recordedByName: 'Mekdes',
    saleDate: '2026-12-01',
  };

  const p1 = computeCreditPaymentUpdate(baseSale, 5000, 'Bank Transfer', 'First deposit', 'Mekdes', '2026-12-02');
  assert.equal(p1.ok, true);
  if (p1.ok) {
    assert.equal(p1.updatedSale.creditStatus, 'partial');
    assert.equal(p1.updatedSale.amountPaid, 5000);
    assert.equal(p1.updatedSale.balanceDue, 6500);

    const p2 = computeCreditPaymentUpdate(p1.updatedSale, 7000, 'Cash', 'Final settlement', 'Mekdes', '2026-12-03');
    assert.equal(p2.ok, true);
    if (p2.ok) {
      assert.equal(p2.updatedSale.creditStatus, 'paid');
      assert.equal(p2.updatedSale.amountPaid, 11500);
      assert.equal(p2.updatedSale.balanceDue, 0);
      assert.equal(p2.updatedSale.payments.length, 2);
    }
  }
});

test('filterRecordsByPeriod handles Monthly, Date Range, Yearly, and YTD accurately', () => {
  const rows = [
    { id: '1', d: '2025-11-15' },
    { id: '2', d: '2026-01-10' },
    { id: '3', d: '2026-11-20' },
    { id: '4', d: '2026-12-02' },
    { id: '5', d: '2026-12-20' },
  ];

  const monthly: ReportFilter = {
    mode: 'monthly',
    year: 2026,
    month: 12,
    startDate: '',
    endDate: '',
    asOfDate: '',
  };
  assert.deepEqual(filterRecordsByPeriod(rows, (r) => r.d, monthly).map((r) => r.id), ['4', '5']);

  const range: ReportFilter = {
    mode: 'range',
    year: 2026,
    month: 12,
    startDate: '2026-01-01',
    endDate: '2026-12-05',
    asOfDate: '',
  };
  assert.deepEqual(filterRecordsByPeriod(rows, (r) => r.d, range).map((r) => r.id), ['2', '3', '4']);

  const yearly: ReportFilter = {
    mode: 'yearly',
    year: 2026,
    month: 12,
    startDate: '',
    endDate: '',
    asOfDate: '',
  };
  assert.deepEqual(filterRecordsByPeriod(rows, (r) => r.d, yearly).map((r) => r.id), ['2', '3', '4', '5']);

  const ytd: ReportFilter = {
    mode: 'ytd',
    year: 2026,
    month: 12,
    startDate: '',
    endDate: '',
    asOfDate: '2026-12-02',
  };
  assert.deepEqual(filterRecordsByPeriod(rows, (r) => r.d, ytd).map((r) => r.id), ['2', '3', '4']);
});

test('buildInventoryValuation computes Cost Value and Sales Value accurately', () => {
  const val = buildInventoryValuation(sampleInventory);
  // 100*800 + 10*1200 = 80000 + 12000 = 92000
  assert.equal(val.costValue, 92000);
  // 100*1000 + 10*1500 = 115000
  assert.equal(val.salesValueExVat, 115000);
  assert.equal(val.salesValueInclVat, 132250);
  assert.equal(val.potentialMargin, 23000);
  assert.equal(val.lowStockCount, 1); // Steel rebar 10 <= 15
});

test('buildSalesReportSummary, buildPurchaseReportSummary, and summarizeExpensesByCategory aggregate cleanly', () => {
  const sales: SaleRecord[] = [
    {
      id: 's1',
      receiptNumber: 'R1',
      saleType: 'cash',
      items: [],
      subtotal: 1000,
      vatAmount: 150,
      totalAmount: 1150,
      costTotal: 700,
      amountPaid: 1150,
      balanceDue: 0,
      creditStatus: 'paid',
      paymentMethod: 'Cash',
      payments: [],
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
      saleDate: '2026-12-02',
    },
  ];
  const sSummary = buildSalesReportSummary(sales);
  assert.equal(sSummary.grossSalesInclVat, 1150);
  assert.equal(sSummary.vatCollected, 150);
  assert.equal(sSummary.grossProfit, 300);

  const purchases: PurchaseRecord[] = [
    {
      id: 'p1',
      invoiceNumber: 'INV-1',
      supplierName: 'Derba',
      isCogs: true,
      items: [
        {
          itemId: 'inv-cement',
          sku: 'CEM',
          name: 'Cement',
          unit: 'Bags',
          quantity: 10,
          unitCost: 800,
          lineTotal: 8000,
        },
      ],
      subtotal: 8000,
      vatAmount: 1200,
      totalAmount: 9200,
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
      purchaseDate: '2026-12-02',
    },
  ];
  const pSummary = buildPurchaseReportSummary(purchases);
  assert.equal(pSummary.cogsTotal, 9200);
  assert.equal(pSummary.unitsRestocked, 10);

  const expenses: ExpenseRecord[] = [
    {
      id: 'e1',
      category: 'Rent Expense',
      payee: 'Landlord',
      amount: 25000,
      expenseDate: '2026-12-01',
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
    },
    {
      id: 'e2',
      category: 'Utilities - Water',
      payee: 'AAWSA',
      amount: 850,
      expenseDate: '2026-12-01',
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
    },
    {
      id: 'e3',
      category: 'Utilities - Power',
      payee: 'EEU',
      amount: 2400,
      expenseDate: '2026-12-01',
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
    },
    {
      id: 'e4',
      category: 'Accountant Payment',
      payee: 'Dawit CPA',
      amount: 12000,
      expenseDate: '2026-12-01',
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
    },
  ];
  const eSummary = summarizeExpensesByCategory(expenses);
  assert.equal(eSummary['Rent Expense'], 25000);
  assert.equal(eSummary['Utilities - Water'], 850);
  assert.equal(eSummary['Utilities - Power'], 2400);
  assert.equal(eSummary['Accountant Payment'], 12000);
  assert.equal(eSummary.total, 40250);
});

test('hashPassword and verifyPassword validate Master User credentials safely', async () => {
  const { hash, salt } = await hashPassword('Mekdes@123');
  assert.equal(await verifyPassword('Mekdes@123', salt, hash), true);
  assert.equal(await verifyPassword('WrongPass', salt, hash), false);
});

test('validateSaleCheckoutInput restricts credit sales to nearby stores with required store details', () => {
  // Paid direct sale succeeds without optional customer details
  assert.deepEqual(
    validateSaleCheckoutInput({
      saleType: 'cash',
      lineCount: 1,
      totalAmount: 1150,
    }),
    { ok: true }
  );

  // Credit sale requires store name, phone, location, and due date
  assert.equal(
    validateSaleCheckoutInput({
      saleType: 'credit',
      lineCount: 1,
      totalAmount: 1150,
      customerName: '   ',
      customerPhone: '+251 911 00 11 22',
      customerSite: 'Bole Atlas',
      dueDate: '2026-12-20',
    }).ok,
    false
  );

  assert.equal(
    validateSaleCheckoutInput({
      saleType: 'credit',
      lineCount: 1,
      totalAmount: 1150,
      customerName: 'Bole Hardware Store',
      customerPhone: '+251 911 00 11 22',
      customerSite: '',
      dueDate: '2026-12-20',
    }).ok,
    false
  );

  assert.equal(
    validateSaleCheckoutInput({
      saleType: 'credit',
      lineCount: 1,
      totalAmount: 1150,
      initialDeposit: 1200,
      customerName: 'Bole Hardware Store',
      customerPhone: '+251 911 00 11 22',
      customerSite: 'Bole Atlas',
      dueDate: '2026-12-20',
    }).ok,
    false
  );

  assert.deepEqual(
    validateSaleCheckoutInput({
      saleType: 'credit',
      lineCount: 1,
      totalAmount: 1150,
      initialDeposit: 500,
      customerName: 'Bole Hardware Store',
      customerPhone: '+251 911 00 11 22',
      customerSite: 'Bole Atlas',
      dueDate: '2026-12-20',
    }),
    { ok: true }
  );
});

test('extractNearbyStoreProfiles deduplicates nearby stores from credit sales only', () => {
  const sampleSales: SaleRecord[] = [
    {
      id: 's-cash',
      receiptNumber: 'CMN-2026-1',
      saleType: 'cash',
      items: [],
      subtotal: 100,
      vatAmount: 15,
      totalAmount: 115,
      costTotal: 80,
      amountPaid: 115,
      balanceDue: 0,
      creditStatus: 'paid',
      paymentMethod: 'Cash',
      customerName: 'Direct Retail Walk-in',
      payments: [],
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
      saleDate: '2026-12-01',
    },
    {
      id: 's-credit-1',
      receiptNumber: 'CMN-2026-2',
      saleType: 'credit',
      items: [],
      subtotal: 1000,
      vatAmount: 150,
      totalAmount: 1150,
      costTotal: 800,
      amountPaid: 0,
      balanceDue: 1150,
      creditStatus: 'unpaid',
      paymentMethod: 'Credit',
      customerName: 'Bole Hardware Store',
      customerPhone: '+251 911 22 33 44',
      customerSite: 'Bole Atlas',
      payments: [],
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
      saleDate: '2026-12-02',
    },
    {
      id: 's-credit-2',
      receiptNumber: 'CMN-2026-3',
      saleType: 'credit',
      items: [],
      subtotal: 500,
      vatAmount: 75,
      totalAmount: 575,
      costTotal: 400,
      amountPaid: 0,
      balanceDue: 575,
      creditStatus: 'unpaid',
      paymentMethod: 'Credit',
      customerName: 'bole hardware store',
      customerPhone: '+251 911 22 33 44',
      customerSite: 'Bole Atlas',
      payments: [],
      recordedByStaffId: 'u1',
      recordedByName: 'Mekdes',
      saleDate: '2026-12-03',
    },
  ];
  const stores = extractNearbyStoreProfiles(sampleSales);
  assert.equal(stores.length, 1);
  assert.equal(stores[0].name, 'Bole Hardware Store');
  assert.equal(stores[0].location, 'Bole Atlas');
});

test('buildVatReportSummary computes MOR VAT payable, receivable, and Carry Forward VAT Balance across months', () => {
  const makeSale = (id: string, saleDate: string, vatAmount: number): SaleRecord => ({
    id,
    receiptNumber: `CMN-${id}`,
    saleType: 'cash',
    items: [],
    subtotal: Math.round((vatAmount / 0.15) * 100) / 100,
    vatAmount,
    totalAmount: Math.round(((vatAmount / 0.15) + vatAmount) * 100) / 100,
    costTotal: 0,
    amountPaid: Math.round(((vatAmount / 0.15) + vatAmount) * 100) / 100,
    balanceDue: 0,
    creditStatus: 'paid',
    paymentMethod: 'Cash',
    payments: [],
    recordedByStaffId: 'u1',
    recordedByName: 'Mekdes',
    saleDate,
  });

  const makePurchase = (id: string, purchaseDate: string, vatAmount: number): PurchaseRecord => ({
    id,
    invoiceNumber: `PO-${id}`,
    supplierName: 'Derba Cement',
    isCogs: true,
    items: [],
    subtotal: Math.round((vatAmount / 0.15) * 100) / 100,
    vatAmount,
    totalAmount: Math.round(((vatAmount / 0.15) + vatAmount) * 100) / 100,
    recordedByStaffId: 'u1',
    recordedByName: 'Mekdes',
    purchaseDate,
  });

  const vatSales: SaleRecord[] = [
    makeSale('s-oct', '2026-10-12', 10000), // Oct payable = 10,000
    // Nov empty gap month to verify carry forward stays intact
    makeSale('s-dec', '2026-12-05', 18000), // Dec payable = 18,000
    makeSale('s-jan', '2027-01-10', 22000), // Jan payable = 22,000
  ];

  const vatPurchases: PurchaseRecord[] = [
    makePurchase('p-oct', '2026-10-03', 16000), // Oct receivable = 16,000 -> Carry forward = 6,000
    makePurchase('p-dec', '2026-12-02', 8000),  // Dec receivable = 8,000 + 6,000 CF = 14,000 -> Actual Payable = 4,000, CF = 0
    makePurchase('p-jan', '2027-01-04', 25000), // Jan receivable = 25,000 -> Carry forward = 3,000
  ];

  // October 2026: Receivable > Payable => Actual VAT Payable = 0, Carry Forward = 6,000
  const octSummary = buildVatReportSummary(vatSales, vatPurchases, {
    mode: 'monthly',
    year: 2026,
    month: 10,
    startDate: '',
    endDate: '',
    asOfDate: '',
  });
  assert.equal(octSummary.openingCarryForward, 0);
  assert.equal(octSummary.vatPayable, 10000);
  assert.equal(octSummary.vatReceivable, 16000);
  assert.equal(octSummary.actualVatPayableToMor, 0);
  assert.equal(octSummary.carryForwardBalance, 6000);

  // November 2026 (gap month): preserves 6,000 Carry Forward
  const novSummary = buildVatReportSummary(vatSales, vatPurchases, {
    mode: 'monthly',
    year: 2026,
    month: 11,
    startDate: '',
    endDate: '',
    asOfDate: '',
  });
  assert.equal(novSummary.openingCarryForward, 6000);
  assert.equal(novSummary.actualVatPayableToMor, 0);
  assert.equal(novSummary.carryForwardBalance, 6000);

  // December 2026: deducts 6,000 prior CF + 8,000 Dec Receivable = 14,000 from 18,000 Payable => 4,000 Actual Payable
  const decSummary = buildVatReportSummary(vatSales, vatPurchases, {
    mode: 'monthly',
    year: 2026,
    month: 12,
    startDate: '',
    endDate: '',
    asOfDate: '',
  });
  assert.equal(decSummary.openingCarryForward, 6000);
  assert.equal(decSummary.vatPayable, 18000);
  assert.equal(decSummary.vatReceivable, 8000);
  assert.equal(decSummary.totalDeductibleVat, 14000);
  assert.equal(decSummary.actualVatPayableToMor, 4000);
  assert.equal(decSummary.carryForwardBalance, 0);

  // January 2027: starts with 0 CF, excess 25,000 - 22,000 => 3,000 Carry Forward
  const janSummary = buildVatReportSummary(vatSales, vatPurchases, {
    mode: 'monthly',
    year: 2027,
    month: 1,
    startDate: '',
    endDate: '',
    asOfDate: '',
  });
  assert.equal(janSummary.openingCarryForward, 0);
  assert.equal(janSummary.actualVatPayableToMor, 0);
  assert.equal(janSummary.carryForwardBalance, 3000);

  // Full Year 2026 check: conservation identity holds across months
  const year2026Summary = buildVatReportSummary(vatSales, vatPurchases, {
    mode: 'yearly',
    year: 2026,
    month: 12,
    startDate: '',
    endDate: '',
    asOfDate: '',
  });
  assert.equal(year2026Summary.vatPayable, 28000);
  assert.equal(year2026Summary.vatReceivable, 24000);
  assert.equal(year2026Summary.actualVatPayableToMor, 4000);
  assert.equal(year2026Summary.carryForwardBalance, 0);
});

