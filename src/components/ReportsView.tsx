import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { ReportFilter, ReportPeriodMode } from '../types/pos';
import { downloadExcelWorkbook, downloadTablePdf } from '../utils/documentExport';
import {
  buildInventoryValuation,
  buildPurchaseReportSummary,
  buildSalesReportSummary,
  buildVatReportSummary,
  filterRecordsByPeriod,
  formatMoney,
  todayIsoDate,
} from '../utils/posMath';

type ReportTab = 'sales' | 'purchases' | 'vat' | 'valuation';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMonthKeyLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIndex = Number(match[2]) - 1;
  const monthName = MONTHS[monthIndex] ?? match[2];
  return `${monthName} ${match[1]}`;
}

export function ReportsView() {
  const { sales, purchases, inventory, workspace } = usePosStore();

  const today = todayIsoDate();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));

  const [activeTab, setActiveTab] = useState<ReportTab>('sales');
  const [filter, setFilter] = useState<ReportFilter>({
    mode: 'monthly',
    year: currentYear,
    month: currentMonth,
    startDate: `${currentYear}-01-01`,
    endDate: today,
    asOfDate: today,
  });

  const filteredSales = useMemo(
    () => filterRecordsByPeriod(sales, (s) => s.saleDate, filter),
    [sales, filter]
  );

  const filteredPurchases = useMemo(
    () => filterRecordsByPeriod(purchases, (p) => p.purchaseDate, filter),
    [purchases, filter]
  );

  const salesSummary = useMemo(() => buildSalesReportSummary(filteredSales), [filteredSales]);
  const purchaseSummary = useMemo(
    () => buildPurchaseReportSummary(filteredPurchases),
    [filteredPurchases]
  );
  const valuationSummary = useMemo(
    () => buildInventoryValuation(inventory, workspace.vatRate),
    [inventory, workspace.vatRate]
  );
  const vatSummary = useMemo(
    () => buildVatReportSummary(sales, purchases, filter),
    [sales, purchases, filter]
  );

  const periodDescription = useMemo(() => {
    if (filter.mode === 'monthly') return `${MONTHS[filter.month - 1]} ${filter.year}`;
    if (filter.mode === 'yearly') return `Full Year ${filter.year}`;
    if (filter.mode === 'ytd') return `YTD (${filter.year}-01-01 to ${filter.asOfDate})`;
    return `${filter.startDate} to ${filter.endDate}`;
  }, [filter]);

  const handleExportExcel = () => {
    if (activeTab === 'sales') {
      downloadExcelWorkbook({
        filename: `cimen-sales-report-${filter.mode}.xlsx`,
        sheetName: 'Sales Report',
        headers: ['Receipt', 'Date', 'Type', 'Customer / Store', 'Subtotal Excl VAT', 'VAT 15%', 'Total Incl VAT', 'Paid', 'Balance'],
        rows: filteredSales.map((s) => [
          s.receiptNumber,
          s.saleDate,
          s.saleType === 'credit' ? 'Store Credit' : s.paymentMethod,
          s.customerName || (s.saleType === 'credit' ? 'Nearby Store' : 'Direct Customer'),
          s.subtotal,
          s.vatAmount,
          s.totalAmount,
          s.amountPaid,
          s.balanceDue,
        ]),
      });
    } else if (activeTab === 'purchases') {
      downloadExcelWorkbook({
        filename: `cimen-purchase-report-${filter.mode}.xlsx`,
        sheetName: 'Purchase Report',
        headers: ['Invoice', 'Date', 'Supplier', 'COGS Added to Stock', 'Subtotal', 'VAT', 'Total'],
        rows: filteredPurchases.map((p) => [
          p.invoiceNumber,
          p.purchaseDate,
          p.supplierName,
          p.isCogs ? 'Yes' : 'No',
          p.subtotal,
          p.vatAmount,
          p.totalAmount,
        ]),
      });
    } else if (activeTab === 'vat') {
      downloadExcelWorkbook({
        filename: `cimen-vat-report-${filter.mode}.xlsx`,
        sheetName: 'MOR VAT Declaration',
        headers: [
          'Month',
          'Prior Carry Forward',
          'VAT Payable (Sales)',
          'VAT Receivable (Purchases)',
          'Total Deductible VAT',
          'Actual VAT Payable to MOR',
          'Carry Forward VAT Balance',
        ],
        rows: vatSummary.months.map((m) => [
          formatMonthKeyLabel(m.monthKey),
          m.openingCarryForward,
          m.vatPayable,
          m.vatReceivable,
          m.totalDeductibleVat,
          m.actualVatPayableToMor,
          m.closingCarryForward,
        ]),
        extraSheets: [
          {
            sheetName: 'VAT Payable (Sales)',
            headers: ['Date', 'Receipt No.', 'Type', 'Customer / Store', 'Taxable Subtotal', 'VAT Payable (15%)', 'Gross Total'],
            rows: filteredSales.map((s) => [
              s.saleDate,
              s.receiptNumber,
              s.saleType === 'credit' ? 'Store Credit' : s.paymentMethod,
              s.customerName || (s.saleType === 'credit' ? 'Nearby Store' : 'Direct Customer'),
              s.subtotal,
              s.vatAmount,
              s.totalAmount,
            ]),
          },
          {
            sheetName: 'VAT Receivable (Purchases)',
            headers: ['Date', 'Invoice No.', 'Supplier', 'Classification', 'Taxable Subtotal', 'VAT Receivable', 'Gross Total'],
            rows: filteredPurchases.map((p) => [
              p.purchaseDate,
              p.invoiceNumber,
              p.supplierName,
              p.isCogs ? 'COGS Stocked' : 'Non-COGS',
              p.subtotal,
              p.vatAmount,
              p.totalAmount,
            ]),
          },
        ],
      });
    } else {
      downloadExcelWorkbook({
        filename: 'cimen-inventory-valuation.xlsx',
        sheetName: 'Inventory Valuation',
        headers: ['SKU', 'Material', 'Category', 'Qty', 'Unit', 'Unit Cost', 'Cost Value', 'Selling Price Excl VAT', 'Sales Value Excl VAT', 'Sales Value Incl 15% VAT'],
        rows: inventory.map((i) => [
          i.sku,
          i.name,
          i.category,
          i.quantity,
          i.unit,
          i.costPrice,
          i.quantity * i.costPrice,
          i.sellingPrice,
          i.quantity * i.sellingPrice,
          i.quantity * i.sellingPrice * (1 + workspace.vatRate),
        ]),
      });
    }
  };

  const handleExportPdf = () => {
    if (activeTab === 'sales') {
      downloadTablePdf({
        filename: `cimen-sales-report-${filter.mode}.pdf`,
        title: 'Sales Report',
        subtitle: `Period: ${periodDescription}`,
        summaryItems: [
          { label: 'Gross Sales', value: formatMoney(salesSummary.grossSalesInclVat) },
          { label: 'Net Sales (Excl. VAT)', value: formatMoney(salesSummary.netSalesExVat) },
          { label: '15% VAT', value: formatMoney(salesSummary.vatCollected) },
          { label: 'Credit Due', value: formatMoney(salesSummary.creditOutstanding) },
        ],
        headers: ['Date', 'Receipt', 'Type', 'Customer / Store', 'Net (Excl. VAT)', 'VAT 15%', 'Gross Total', 'Balance Due'],
        rows: filteredSales.map((s) => [
          s.saleDate,
          s.receiptNumber,
          s.saleType === 'credit' ? 'Store Credit' : s.paymentMethod,
          s.customerName || (s.saleType === 'credit' ? 'Nearby Store' : 'Direct Customer'),
          formatMoney(s.subtotal),
          formatMoney(s.vatAmount),
          formatMoney(s.totalAmount),
          formatMoney(s.balanceDue),
        ]),
        rightAlignedColumns: [4, 5, 6, 7],
      });
    } else if (activeTab === 'purchases') {
      downloadTablePdf({
        filename: `cimen-purchase-report-${filter.mode}.pdf`,
        title: 'Purchase Report',
        subtitle: `Period: ${periodDescription}`,
        summaryItems: [
          { label: 'Total Purchases', value: formatMoney(purchaseSummary.totalPurchases) },
          { label: 'COGS Purchases', value: formatMoney(purchaseSummary.cogsTotal) },
          { label: 'Non-COGS Purchases', value: formatMoney(purchaseSummary.nonCogsTotal) },
        ],
        headers: ['Date', 'Invoice', 'Supplier', 'Classification', 'Subtotal', 'VAT', 'Total'],
        rows: filteredPurchases.map((p) => [
          p.purchaseDate,
          p.invoiceNumber,
          p.supplierName,
          p.isCogs ? 'COGS Stocked' : 'Non-COGS',
          formatMoney(p.subtotal),
          formatMoney(p.vatAmount),
          formatMoney(p.totalAmount),
        ]),
        rightAlignedColumns: [4, 5, 6],
      });
    } else if (activeTab === 'vat') {
      downloadTablePdf({
        filename: `cimen-vat-report-${filter.mode}.pdf`,
        title: 'MOR VAT Declaration Report',
        subtitle: `Period: ${periodDescription}`,
        summaryItems: [
          { label: 'VAT Payable (Sales)', value: formatMoney(vatSummary.vatPayable) },
          { label: 'VAT Receivable (Purchases)', value: formatMoney(vatSummary.vatReceivable) },
          { label: 'Prior Carry Forward', value: formatMoney(vatSummary.openingCarryForward) },
          { label: 'Actual VAT Payable to MOR', value: formatMoney(vatSummary.actualVatPayableToMor) },
          { label: 'Carry Forward VAT Balance', value: formatMoney(vatSummary.carryForwardBalance) },
        ],
        headers: [
          'Month',
          'Prior Carry Forward',
          'VAT Payable (Sales)',
          'VAT Receivable (Purchases)',
          'Total Deductible',
          'Actual Payable to MOR',
          'Carry Forward Balance',
        ],
        rows: vatSummary.months.map((m) => [
          formatMonthKeyLabel(m.monthKey),
          formatMoney(m.openingCarryForward),
          formatMoney(m.vatPayable),
          formatMoney(m.vatReceivable),
          formatMoney(m.totalDeductibleVat),
          formatMoney(m.actualVatPayableToMor),
          formatMoney(m.closingCarryForward),
        ]),
        rightAlignedColumns: [1, 2, 3, 4, 5, 6],
      });
    } else {
      downloadTablePdf({
        filename: 'cimen-inventory-valuation.pdf',
        title: 'Inventory Valuation Report',
        subtitle: `${valuationSummary.skuCount} SKUs · ${valuationSummary.totalUnits} total units`,
        summaryItems: [
          { label: 'Total Cost Value', value: formatMoney(valuationSummary.costValue) },
          { label: 'Sales Value (Excl. VAT)', value: formatMoney(valuationSummary.salesValueExVat) },
          { label: 'Sales Value (Incl. 15% VAT)', value: formatMoney(valuationSummary.salesValueInclVat) },
          { label: 'Potential Margin', value: formatMoney(valuationSummary.potentialMargin) },
        ],
        headers: ['SKU', 'Material', 'Category', 'Stock Qty', 'Cost Value', 'Sales (Excl. VAT)', 'Sales (Incl. 15% VAT)'],
        rows: inventory.map((i) => [
          i.sku,
          i.name,
          i.category,
          `${i.quantity} ${i.unit}`,
          formatMoney(i.quantity * i.costPrice),
          formatMoney(i.quantity * i.sellingPrice),
          formatMoney(i.quantity * i.sellingPrice * (1 + workspace.vatRate)),
        ]),
        rightAlignedColumns: [3, 4, 5, 6],
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            Financial Reports &amp; Inventory Valuation
          </h1>
          <p className="text-sm text-[#686D76]">
            Generate Sales, Purchase, VAT (MOR), and Inventory Valuation reports across Monthly, Date Range, Yearly, and YTD periods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3.5 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Report Tabs + Period Filter Bar */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg p-4 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEEEEE] rounded-md self-start max-w-full">
            {(
              [
                { id: 'sales', label: 'Sales Report' },
                { id: 'purchases', label: 'Purchase Report' },
                { id: 'vat', label: 'VAT Report' },
                { id: 'valuation', label: 'Inventory Valuation' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#373A40] text-white'
                    : 'text-[#686D76] hover:text-[#373A40]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab !== 'valuation' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEEEEE] rounded-md">
                {(
                  [
                    { id: 'monthly', label: 'Monthly' },
                    { id: 'range', label: 'Date Range' },
                    { id: 'yearly', label: 'Yearly' },
                    { id: 'ytd', label: 'YTD' },
                  ] as Array<{ id: ReportPeriodMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setFilter((f) => ({ ...f, mode: mode.id }))}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      filter.mode === mode.id
                        ? 'bg-white text-[#373A40]'
                        : 'text-[#686D76] hover:text-[#373A40]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {filter.mode === 'monthly' && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Report month"
                    value={filter.month}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, month: Number(e.target.value) }))
                    }
                    className="px-2.5 py-1.5 text-xs border border-[#D6D8DC] rounded-md bg-white"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Report year"
                    type="number"
                    min={2020}
                    max={2099}
                    value={filter.year}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, year: Number(e.target.value) || currentYear }))
                    }
                    className="w-20 px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded-md"
                  />
                </div>
              )}

              {filter.mode === 'yearly' && (
                <input
                  aria-label="Report year"
                  type="number"
                  min={2020}
                  max={2099}
                  value={filter.year}
                  onChange={(e) =>
                    setFilter((f) => ({ ...f, year: Number(e.target.value) || currentYear }))
                  }
                  className="w-24 px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded-md"
                />
              )}

              {filter.mode === 'ytd' && (
                <div className="flex items-center gap-2 text-xs text-[#686D76]">
                  <span>As of:</span>
                  <input
                    aria-label="YTD end date"
                    type="date"
                    value={filter.asOfDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setFilter((f) => ({
                        ...f,
                        asOfDate: d,
                        year: d ? Number(d.slice(0, 4)) : f.year,
                      }));
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded-md"
                  />
                </div>
              )}

              {filter.mode === 'range' && (
                <div className="flex items-center gap-2 text-xs text-[#686D76]">
                  <input
                    aria-label="Start date"
                    type="date"
                    value={filter.startDate}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded-md"
                  />
                  <span>to</span>
                  <input
                    aria-label="End date"
                    type="date"
                    value={filter.endDate}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, endDate: e.target.value }))
                    }
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded-md"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* SALES REPORT */}
      {activeTab === 'sales' && (
        <div className="space-y-6">
          <div className="text-xs font-medium text-[#686D76]">
            Sales Report Period: {periodDescription}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Gross Sales (Incl. 15% VAT)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(salesSummary.grossSalesInclVat)}
              </div>
              <div className="text-xs text-[#686D76] mt-1">
                {salesSummary.transactionCount} transactions ({salesSummary.cashCount} cash · {salesSummary.creditCount} credit)
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Net Sales (Excl. VAT)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(salesSummary.netSalesExVat)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                15% VAT Collected: {formatMoney(salesSummary.vatCollected)}
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Estimated Gross Profit</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(salesSummary.grossProfit)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                COGS: {formatMoney(salesSummary.cogsTotal)}
              </div>
            </div>
            <div className="bg-[#373A40] text-white rounded-lg p-4">
              <div className="text-xs text-[#D6D8DC]">Collected vs Credit Due</div>
              <div className="text-xl font-semibold font-mono mt-1 tabular-nums">
                {formatMoney(salesSummary.cashCollected)}
              </div>
              <div className="text-xs text-[#D6D8DC] mt-1 tabular-nums">
                Credit Receivable: {formatMoney(salesSummary.creditOutstanding)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Receipt</th>
                    <th className="py-3 px-4">Type / Customer</th>
                    <th className="py-3 px-4 text-right">Net (Excl. VAT)</th>
                    <th className="py-3 px-4 text-right">VAT (15%)</th>
                    <th className="py-3 px-4 text-right">Gross Total</th>
                    <th className="py-3 px-4 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE]">
                  {filteredSales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#686D76]">
                        No sales recorded in {periodDescription}.
                      </td>
                    </tr>
                  ) : (
                    filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-4 font-mono text-xs text-[#686D76]">
                          {s.saleDate}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#373A40]">
                          {s.receiptNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-sm text-[#373A40]">
                            {s.customerName || (s.saleType === 'credit' ? 'Nearby Store' : 'Direct Customer')}
                          </div>
                          <div className="text-xs text-[#686D76]">
                            {s.saleType === 'credit' ? 'Store Credit' : s.paymentMethod} · By {s.recordedByName}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(s.subtotal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(s.vatAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                          {formatMoney(s.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                          {formatMoney(s.balanceDue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PURCHASE REPORT */}
      {activeTab === 'purchases' && (
        <div className="space-y-6">
          <div className="text-xs font-medium text-[#686D76]">
            Purchase Report Period: {periodDescription}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Total Purchases</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(purchaseSummary.totalPurchases)}
              </div>
              <div className="text-xs text-[#686D76] mt-1">
                {purchaseSummary.purchaseCount} supplier invoices
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">COGS Purchases (Added to Inventory)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(purchaseSummary.cogsTotal)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                {purchaseSummary.cogsCount} orders · {purchaseSummary.unitsRestocked} units restocked
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Non-COGS Purchases</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(purchaseSummary.nonCogsTotal)}
              </div>
              <div className="text-xs text-[#686D76] mt-1">
                {purchaseSummary.nonCogsCount} non-stock orders
              </div>
            </div>
            <div className="bg-[#373A40] text-white rounded-lg p-4">
              <div className="text-xs text-[#D6D8DC]">Input VAT Recorded</div>
              <div className="text-xl font-semibold font-mono mt-1 tabular-nums">
                {formatMoney(purchaseSummary.totalVatInput)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">COGS Classification</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                    <th className="py-3 px-4 text-right">VAT</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE]">
                  {filteredPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#686D76]">
                        No purchases recorded in {periodDescription}.
                      </td>
                    </tr>
                  ) : (
                    filteredPurchases.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                          {p.purchaseDate}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-medium text-[#373A40] whitespace-nowrap">
                          {p.invoiceNumber}
                        </td>
                        <td className="py-3 px-4 text-sm text-[#373A40]">{p.supplierName}</td>
                        <td className="py-3 px-4 text-xs">
                          {p.isCogs ? 'COGS (Added to Inventory)' : 'Non-COGS (Not in Inventory)'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(p.subtotal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(p.vatAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                          {formatMoney(p.totalAmount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VAT REPORT (MOR DECLARATION) */}
      {activeTab === 'vat' && (
        <div className="space-y-6">
          <div className="text-xs font-medium text-[#686D76]">
            MOR VAT Declaration Report Period: {periodDescription}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">VAT Payable (Sales)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(vatSummary.vatPayable)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                {vatSummary.salesCount} sales · Payable to MOR
              </div>
            </div>

            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">VAT Receivable (Purchases)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(vatSummary.vatReceivable)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                {vatSummary.purchaseCount} purchases · Prior Carry Forward: {formatMoney(vatSummary.openingCarryForward)}
              </div>
            </div>

            <div className="bg-[#373A40] text-white rounded-lg p-4">
              <div className="text-xs text-[#D6D8DC]">Actual VAT Payable to MOR</div>
              <div className="text-xl font-semibold font-mono mt-1 tabular-nums">
                {formatMoney(vatSummary.actualVatPayableToMor)}
              </div>
              <div className="text-xs text-[#D6D8DC] mt-1">
                {vatSummary.actualVatPayableToMor > 0
                  ? 'Net amount due to MOR in VAT declaration'
                  : 'Offset by VAT Receivable & Carry Forward'}
              </div>
            </div>

            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Carry Forward VAT Balance</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(vatSummary.carryForwardBalance)}
              </div>
              <div className="text-xs text-[#686D76] mt-1">
                {vatSummary.carryForwardBalance > 0
                  ? 'Included in next month VAT calculation'
                  : 'No excess VAT receivable to carry forward'}
              </div>
            </div>
          </div>

          {/* MOR Formula Summary Card */}
          <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEEEEE] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#373A40]">
                  MOR VAT Declaration Calculation
                </h2>
                <p className="text-xs text-[#686D76]">
                  VAT Payable (Sales) − (VAT Receivable (Purchases) + Prior Carry Forward) = Actual VAT Payable to MOR
                </p>
              </div>
              <span className="text-xs font-mono text-[#686D76] whitespace-nowrap">
                {vatSummary.carryForwardBalance > 0 && vatSummary.actualVatPayableToMor === 0
                  ? 'Status: Carry Forward Balance'
                  : vatSummary.actualVatPayableToMor > 0
                  ? 'Status: Payable to MOR'
                  : 'Status: Balanced'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm tabular-nums">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 py-1.5 border-b border-[#EEEEEE]">
                  <span className="text-[#686D76]">VAT Payable (Recorded on Sales)</span>
                  <span className="font-mono font-medium text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.vatPayable)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5 border-b border-[#EEEEEE]">
                  <span className="text-[#686D76]">(-) VAT Receivable (Recorded on Purchases)</span>
                  <span className="font-mono text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.vatReceivable)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5 border-b border-[#EEEEEE]">
                  <span className="text-[#686D76]">(-) Opening Carry Forward VAT Balance</span>
                  <span className="font-mono text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.openingCarryForward)}
                  </span>
                </div>
              </div>

              <div className="space-y-2 bg-[#F8F9FA] border border-[#EEEEEE] rounded-md p-3.5 flex flex-col justify-center">
                <div className="flex items-center justify-between gap-3 text-xs text-[#686D76]">
                  <span>Total Deductible Input VAT (Receivable + Carry Forward)</span>
                  <span className="font-mono font-medium text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.totalDeductibleVat)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#D6D8DC]">
                  <span className="font-semibold text-[#373A40]">Actual VAT Payable to MOR</span>
                  <span className="font-mono font-semibold text-base text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.actualVatPayableToMor)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[#686D76]">
                    Carry Forward VAT Balance (Next Month)
                  </span>
                  <span className="font-mono font-semibold text-[#373A40] whitespace-nowrap shrink-0">
                    {formatMoney(vatSummary.carryForwardBalance)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly MOR Declaration Schedule */}
          <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#D6D8DC]">
              <h2 className="text-sm font-semibold text-[#373A40]">
                Monthly MOR VAT Declaration Schedule
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                    <th className="py-3 px-4">Month</th>
                    <th className="py-3 px-4 text-right">Prior Carry Forward</th>
                    <th className="py-3 px-4 text-right">VAT Payable (Sales)</th>
                    <th className="py-3 px-4 text-right">VAT Receivable (Purchases)</th>
                    <th className="py-3 px-4 text-right">Total Deductible</th>
                    <th className="py-3 px-4 text-right">Actual Payable to MOR</th>
                    <th className="py-3 px-4 text-right">Carry Forward Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE]">
                  {vatSummary.months.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#686D76]">
                        No monthly VAT declarations in {periodDescription}.
                      </td>
                    </tr>
                  ) : (
                    vatSummary.months.map((row) => (
                      <tr key={row.monthKey} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-4 font-medium text-[#373A40] whitespace-nowrap">
                          {formatMonthKeyLabel(row.monthKey)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(row.openingCarryForward)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                          {formatMoney(row.vatPayable)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                          {formatMoney(row.vatReceivable)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {formatMoney(row.totalDeductibleVat)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#373A40] whitespace-nowrap">
                          {formatMoney(row.actualVatPayableToMor)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                          {formatMoney(row.closingCarryForward)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Underlying Sales (Payable) & Purchase (Receivable) VAT Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#D6D8DC] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#373A40]">
                  VAT Payable Invoices — Sales ({filteredSales.length})
                </h3>
                <span className="text-xs font-mono text-[#373A40] tabular-nums">
                  {formatMoney(vatSummary.vatPayable)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EEEEEE] text-[#686D76]">
                      <th className="py-2.5 px-4">Date / Receipt</th>
                      <th className="py-2.5 px-4 text-right">Taxable Subtotal</th>
                      <th className="py-2.5 px-4 text-right">VAT Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEEEE]">
                    {filteredSales.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-[#686D76]">
                          No sales recorded in {periodDescription}.
                        </td>
                      </tr>
                    ) : (
                      filteredSales.map((s) => (
                        <tr key={s.id} className="hover:bg-[#FAFAFA]">
                          <td className="py-2.5 px-4">
                            <div className="font-mono font-medium text-[#373A40]">{s.receiptNumber}</div>
                            <div className="text-[#686D76]">
                              {s.saleDate} · {s.customerName || (s.saleType === 'credit' ? 'Nearby Store' : 'Direct Customer')}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                            {formatMoney(s.subtotal)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                            {formatMoney(s.vatAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#D6D8DC] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#373A40]">
                  VAT Receivable Invoices — Purchases ({filteredPurchases.length})
                </h3>
                <span className="text-xs font-mono text-[#373A40] tabular-nums">
                  {formatMoney(vatSummary.vatReceivable)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EEEEEE] text-[#686D76]">
                      <th className="py-2.5 px-4">Date / Invoice</th>
                      <th className="py-2.5 px-4 text-right">Taxable Subtotal</th>
                      <th className="py-2.5 px-4 text-right">VAT Receivable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEEEE]">
                    {filteredPurchases.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-[#686D76]">
                          No purchases recorded in {periodDescription}.
                        </td>
                      </tr>
                    ) : (
                      filteredPurchases.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAFAFA]">
                          <td className="py-2.5 px-4">
                            <div className="font-mono font-medium text-[#373A40]">{p.invoiceNumber}</div>
                            <div className="text-[#686D76]">
                              {p.purchaseDate} · {p.supplierName}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                            {formatMoney(p.subtotal)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                            {formatMoney(p.vatAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INVENTORY VALUATION */}
      {activeTab === 'valuation' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Total Cost Value</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(valuationSummary.costValue)}
              </div>
              <div className="text-xs text-[#686D76] mt-1 tabular-nums">
                {valuationSummary.skuCount} SKUs · {valuationSummary.totalUnits} total units
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Total Sales Value (Excl. VAT)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(valuationSummary.salesValueExVat)}
              </div>
            </div>
            <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
              <div className="text-xs text-[#686D76]">Total Sales Value (Incl. 15% VAT)</div>
              <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
                {formatMoney(valuationSummary.salesValueInclVat)}
              </div>
            </div>
            <div className="bg-[#373A40] text-white rounded-lg p-4">
              <div className="text-xs text-[#D6D8DC]">Potential Gross Margin</div>
              <div className="text-xl font-semibold font-mono mt-1 tabular-nums">
                {formatMoney(valuationSummary.potentialMargin)}
              </div>
            </div>
          </div>

          {/* Category Valuation Bars (Corporate Grayscale) */}
          <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#373A40]">
              Valuation by Material Category (Cost Value vs. Sales Value)
            </h2>
            <div className="space-y-3">
              {valuationSummary.byCategory.map((cat) => {
                const maxVal = Math.max(
                  ...valuationSummary.byCategory.map((c) => c.salesValueExVat),
                  1
                );
                const costPct = Math.round((cat.costValue / maxVal) * 100);
                const salesPct = Math.round((cat.salesValueExVat / maxVal) * 100);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex flex-wrap justify-between text-xs gap-2">
                      <span className="font-medium text-[#373A40]">
                        {cat.category} ({cat.skuCount} {cat.skuCount === 1 ? 'SKU' : 'SKUs'})
                      </span>
                      <span className="font-mono tabular-nums text-[#686D76]">
                        Cost: {formatMoney(cat.costValue)} · Sales (Excl. VAT): {formatMoney(cat.salesValueExVat)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 bg-[#EEEEEE] rounded overflow-hidden">
                        <div
                          className="h-full bg-[#373A40]"
                          style={{ width: `${Math.max(2, salesPct)}%` }}
                        />
                      </div>
                      <div className="h-1.5 bg-[#EEEEEE] rounded overflow-hidden">
                        <div
                          className="h-full bg-[#686D76]"
                          style={{ width: `${Math.max(2, costPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-6 text-xs text-[#686D76] pt-2 border-t border-[#EEEEEE]">
              <span className="flex items-center gap-2">
                <span className="inline-block w-3 h-2 bg-[#373A40]" />
                Sales Value (Excl. VAT)
              </span>
              <span className="flex items-center gap-2">
                <span className="inline-block w-3 h-2 bg-[#686D76]" />
                Cost Value
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                    <th className="py-3 px-4">SKU</th>
                    <th className="py-3 px-4">Material</th>
                    <th className="py-3 px-4 text-right">Stock Qty</th>
                    <th className="py-3 px-4 text-right">Cost Value</th>
                    <th className="py-3 px-4 text-right">Sales Value (Excl. VAT)</th>
                    <th className="py-3 px-4 text-right">Sales Value (Incl. 15% VAT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEEEEE]">
                  {inventory.map((item) => {
                    const costVal = item.quantity * item.costPrice;
                    const salesEx = item.quantity * item.sellingPrice;
                    const salesIncl = salesEx * (1 + workspace.vatRate);
                    return (
                      <tr key={item.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                          {item.sku}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#373A40]">
                          {item.name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                          {formatMoney(costVal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                          {formatMoney(salesEx)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                          {formatMoney(salesIncl)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
