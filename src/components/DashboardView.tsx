import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CreditCard,
  PackagePlus,
  Receipt,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { AppSection } from '../types/pos';
import { formatMoney, todayIsoDate } from '../utils/posMath';
import {
  buildActivityFeed,
  buildDashboardMetrics,
  DashboardScope,
} from '../utils/posActivity';

interface DashboardViewProps {
  onNavigate: (section: AppSection) => void;
}

const SCOPE_OPTIONS: Array<{ id: DashboardScope; label: string }> = [
  { id: 'month', label: 'This Month' },
  { id: 'today', label: 'Today' },
  { id: 'all', label: 'All Recorded' },
];

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const {
    sales,
    purchases,
    expenses,
    inventory,
    deviceSessions,
    workspace,
  } = usePosStore();

  const [scope, setScope] = useState<DashboardScope>('month');
  const today = todayIsoDate();

  const metrics = useMemo(
    () =>
      buildDashboardMetrics({
        sales,
        purchases,
        expenses,
        inventory,
        deviceSessions,
        scope,
        referenceDate: today,
      }),
    [sales, purchases, expenses, inventory, deviceSessions, scope, today]
  );

  const recentActivities = useMemo(
    () =>
      buildActivityFeed({
        sales,
        purchases,
        expenses,
        inventory,
        deviceSessions,
      })
        .filter((ev) => ev.category !== 'session')
        .slice(0, 6),
    [sales, purchases, expenses, inventory, deviceSessions]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            Operations Dashboard
          </h1>
          <p className="text-sm text-[#686D76]">
            {workspace.name} · {metrics.scopeLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Dashboard reporting scope"
            className="flex items-center gap-1 p-1 bg-white border border-[#D6D8DC] rounded-md"
          >
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  scope === opt.id
                    ? 'bg-[#373A40] text-white'
                    : 'text-[#686D76] hover:text-[#373A40]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded-md transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-4 h-4" aria-hidden="true" />
            <span>New Sale in POS</span>
          </button>
        </div>
      </div>

      {/* Top 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-[#686D76]">Gross Sales (Incl. 15% VAT)</div>
          <div className="text-2xl font-semibold text-[#373A40] tabular-nums">
            {formatMoney(metrics.grossSalesInclVat, workspace.currency)}
          </div>
          <div className="text-xs text-[#686D76] tabular-nums">
            {metrics.salesCount} receipts · {metrics.cashSalesCount} cash ·{' '}
            {metrics.creditSalesCount} credit
          </div>
        </div>

        <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-[#686D76]">Cash Collected</div>
          <div className="text-2xl font-semibold text-[#373A40] tabular-nums">
            {formatMoney(metrics.cashCollected, workspace.currency)}
          </div>
          <div className="text-xs text-[#686D76] tabular-nums">
            15% Output VAT: {formatMoney(metrics.vatCollected, workspace.currency)}
          </div>
        </div>

        <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-[#686D76]">Open Credit Receivables</div>
          <div className="text-2xl font-semibold text-[#373A40] tabular-nums">
            {formatMoney(metrics.totalCreditOutstanding, workspace.currency)}
          </div>
          <div className="text-xs text-[#686D76] tabular-nums">
            {metrics.openCreditCount} unpaid/partial account
            {metrics.openCreditCount === 1 ? '' : 's'}
            {metrics.overdueCreditCount > 0
              ? ` · ${metrics.overdueCreditCount} overdue`
              : ''}
          </div>
        </div>

        <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-[#686D76]">Inventory Valuation (Cost)</div>
          <div className="text-2xl font-semibold text-[#373A40] tabular-nums">
            {formatMoney(metrics.valuation.costValue, workspace.currency)}
          </div>
          <div className="text-xs text-[#686D76] tabular-nums">
            {metrics.valuation.skuCount} SKUs · {metrics.lowStockItems.length} at or
            below reorder
          </div>
        </div>
      </div>

      {/* Main 2-Column Operational Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Financial Summary & Recent Activities */}
        <div className="xl:col-span-7 space-y-6">
          <section className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#373A40]">
                  Financial &amp; Margin Summary
                </h2>
                <p className="text-xs text-[#686D76]">
                  Revenue, COGS stock purchases, operating expenses, and net cash position for {metrics.scopeLabel}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="px-3 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Full Reports</span>
              </button>
            </div>

            <div className="divide-y divide-[#EEEEEE] text-sm">
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-[#686D76]">Net Sales (Excl. 15% VAT)</span>
                <span className="font-medium text-[#373A40] tabular-nums">
                  {formatMoney(metrics.netSalesExVat, workspace.currency)}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-[#686D76]">Cost of Goods Sold (Sold Materials)</span>
                <span className="font-medium text-[#373A40] tabular-nums">
                  {formatMoney(metrics.cogsCostOfGoodsSold, workspace.currency)}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-[#686D76]">Estimated Gross Profit</span>
                <span className="font-semibold text-[#373A40] tabular-nums">
                  {formatMoney(metrics.grossProfit, workspace.currency)}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-[#686D76]">
                  Purchases ({metrics.purchasesCount} · COGS{' '}
                  {formatMoney(metrics.cogsPurchasesTotal, workspace.currency)} / Non-COGS{' '}
                  {formatMoney(metrics.nonCogsPurchasesTotal, workspace.currency)})
                </span>
                <span className="font-medium text-[#373A40] tabular-nums">
                  {formatMoney(metrics.totalPurchases, workspace.currency)}
                </span>
              </div>
              <div className="px-5 py-3 flex items-center justify-between gap-4">
                <span className="text-[#686D76]">
                  Operating Expenses ({metrics.expensesCount} entries)
                </span>
                <span className="font-medium text-[#373A40] tabular-nums">
                  {formatMoney(metrics.totalExpenses, workspace.currency)}
                </span>
              </div>
              <div className="px-5 py-3.5 bg-[#F8F9FA] flex items-center justify-between gap-4">
                <span className="font-medium text-[#373A40]">
                  Net Operating Cash Flow (Collected &minus; Purchases &minus; Expenses)
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    metrics.netOperatingCashFlow >= 0
                      ? 'text-emerald-800'
                      : 'text-red-700'
                  }`}
                >
                  {metrics.netOperatingCashFlow > 0
                    ? `+${formatMoney(metrics.netOperatingCashFlow, workspace.currency)}`
                    : metrics.netOperatingCashFlow < 0
                      ? `-${formatMoney(Math.abs(metrics.netOperatingCashFlow), workspace.currency)}`
                      : formatMoney(0, workspace.currency)}
                </span>
              </div>
            </div>
          </section>

          <section className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#373A40]">
                  Recent Activities
                </h2>
                <p className="text-xs text-[#686D76]">
                  Latest POS sales, credit collections, stock purchases, and operating expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="px-3 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>View All Activities</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {recentActivities.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-[#686D76]">
                  No activity recorded yet in this workspace.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
                >
                  Record First Sale
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EEEEEE]">
                {recentActivities.map((ev) => (
                  <div
                    key={ev.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#FAFAFA]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#373A40] truncate">
                        {ev.title}
                      </div>
                      <div className="text-xs text-[#686D76] truncate">
                        {ev.date} · {ev.categoryLabel} · {ev.actor}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono font-medium text-[#373A40] tabular-nums">
                        {ev.amount === null
                          ? ev.statusLabel
                          : `${ev.amountDirection === 'outflow' ? '-' : ''}${formatMoney(
                              ev.amount,
                              workspace.currency
                            )}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(ev.targetSection)}
                        aria-label={`Open ${ev.title}`}
                        className="px-2.5 py-1 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded whitespace-nowrap"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 Columns: Stock Alerts, Credit Queue, and Shortcuts */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#373A40]">
                  Stock Alerts &amp; Reorder Queue ({metrics.lowStockItems.length})
                </h2>
                <p className="text-xs text-[#686D76]">
                  Materials at or below reorder threshold.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="px-3 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Inventory
              </button>
            </div>

            {metrics.lowStockItems.length === 0 ? (
              <div className="p-5 text-xs text-[#686D76]">
                All inventory items are currently above their reorder levels.
              </div>
            ) : (
              <div className="divide-y divide-[#EEEEEE]">
                {metrics.lowStockItems.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#373A40] truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-[#686D76] font-mono tabular-nums">
                        {item.sku} · {item.quantity} / {item.reorderLevel} {item.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('purchases')}
                      className="px-2.5 py-1.5 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded whitespace-nowrap shrink-0"
                    >
                      Restock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#373A40]">
                  Open Credit Receivables ({metrics.openCreditSales.length})
                </h2>
                <p className="text-xs text-[#686D76]">
                  Unpaid and partial contractor credit balances.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('credit')}
                className="px-3 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Credit Ledger
              </button>
            </div>

            {metrics.openCreditSales.length === 0 ? (
              <div className="p-5 text-xs text-[#686D76]">
                No open credit receivables at this time.
              </div>
            ) : (
              <div className="divide-y divide-[#EEEEEE]">
                {metrics.openCreditSales.slice(0, 5).map((sale) => (
                  <div
                    key={sale.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#373A40] truncate">
                        {sale.customerName || 'Credit Customer'}
                      </div>
                      <div className="text-xs text-[#686D76] tabular-nums">
                        {sale.receiptNumber} · Due {sale.dueDate || 'On request'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono font-semibold text-[#373A40] tabular-nums">
                        {formatMoney(sale.balanceDue, workspace.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('credit')}
                        className="px-2.5 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded whitespace-nowrap"
                      >
                        Collect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#373A40]">
              Quick Terminal Actions
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('purchases')}
                className="px-3 py-2.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md flex items-center gap-2 whitespace-nowrap"
              >
                <PackagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Log Purchase</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="px-3 py-2.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md flex items-center gap-2 whitespace-nowrap"
              >
                <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Log Expense</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('credit')}
                className="px-3 py-2.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md flex items-center gap-2 whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Collect Credit</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('staff')}
                className="px-3 py-2.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md flex items-center gap-2 whitespace-nowrap"
              >
                <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Staff &amp; Access</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
