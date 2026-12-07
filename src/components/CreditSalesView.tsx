import React, { useMemo, useState } from 'react';
import { CreditCard, Search, X } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { SaleRecord } from '../types/pos';
import { formatMoney, roundMoney } from '../utils/posMath';

export function CreditSalesView() {
  const { sales, recordCreditPayment } = usePosStore();

  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'paid'>('all');
  const [storeQuery, setStoreQuery] = useState('');
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const creditSales = useMemo(
    () => sales.filter((s) => s.saleType === 'credit'),
    [sales]
  );

  const summary = useMemo(() => {
    let totalBilled = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    for (const s of creditSales) {
      totalBilled += s.totalAmount;
      totalCollected += s.amountPaid;
      totalOutstanding += s.balanceDue;
    }
    return {
      count: creditSales.length,
      totalBilled: roundMoney(totalBilled),
      totalCollected: roundMoney(totalCollected),
      totalOutstanding: roundMoney(totalOutstanding),
    };
  }, [creditSales]);

  const filtered = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return creditSales.filter((s) => {
      if (statusFilter === 'open' && s.creditStatus === 'paid') return false;
      if (statusFilter === 'paid' && s.creditStatus !== 'paid') return false;
      if (q) {
        const hay = `${s.customerName || ''} ${s.customerSite || ''} ${s.customerPhone || ''} ${s.receiptNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [creditSales, statusFilter, storeQuery]);

  const openPaymentModal = (sale: SaleRecord) => {
    setSelectedSale(sale);
    setPayAmount(String(sale.balanceDue));
    setPayMethod('Cash');
    setPayNote('');
    setPayError(null);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    setPayError(null);
    const num = Number(payAmount);
    if (Number.isNaN(num) || num <= 0) {
      setPayError('Enter a valid payment amount.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordCreditPayment(selectedSale.id, num, payMethod, payNote);
      if (!res.ok) {
        setPayError(res.error || 'Could not record payment.');
        return;
      }
      setSelectedSale(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#373A40]">
          Store Credit Sales &amp; Receivables
        </h1>
        <p className="text-sm text-[#686D76]">
          Track nearby partner store credit accounts, due dates, partial deposits, and full settlements. Credit is issued strictly to nearby stores, not direct customers.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Partner Store Accounts</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {summary.count}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Total Store Credit (Incl. VAT)</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(summary.totalBilled)}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Collected Payments</div>
          <div className="text-xl font-semibold font-mono text-emerald-800 mt-1 tabular-nums">
            {formatMoney(summary.totalCollected)}
          </div>
        </div>
        <div className="bg-[#373A40] text-white rounded-lg p-4">
          <div className="text-xs text-[#D6D8DC]">Outstanding Receivables</div>
          <div className="text-xl font-semibold font-mono mt-1 tabular-nums">
            {formatMoney(summary.totalOutstanding)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEEEEE] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#373A40] shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#373A40]">
              Nearby Store Credit Ledger ({filtered.length})
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#686D76] absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="credit-store-search" className="sr-only">
                Search nearby store or receipt
              </label>
              <input
                id="credit-store-search"
                type="text"
                value={storeQuery}
                onChange={(e) => setStoreQuery(e.target.value)}
                placeholder="Search store or receipt..."
                className="w-full sm:w-52 pl-8 pr-3 py-1.5 text-xs bg-white border border-[#D6D8DC] rounded-md text-[#373A40] focus:outline-none focus:border-[#373A40]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EEEEEE] rounded-md self-start">
              {(
                [
                  { id: 'all', label: 'All Store Credit' },
                  { id: 'open', label: 'Open / Unsettled' },
                  { id: 'paid', label: 'Settled' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#373A40]'
                      : 'text-[#686D76] hover:text-[#373A40]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                <th className="py-3 px-4">Receipt / Date</th>
                <th className="py-3 px-4">Nearby Store &amp; Location</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4 text-right">Total (Incl. VAT)</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#686D76]">
                    No credit sales found for this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-medium text-[#373A40]">
                        {sale.receiptNumber}
                      </div>
                      <div className="font-mono text-xs text-[#686D76]">{sale.saleDate}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#373A40]">
                        {sale.customerName || 'Unnamed Store'}
                      </div>
                      <div className="text-xs text-[#686D76]">
                        {[sale.customerPhone, sale.customerSite].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                      {sale.dueDate || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                      {formatMoney(sale.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                      {formatMoney(sale.amountPaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#373A40] whitespace-nowrap">
                      {formatMoney(sale.balanceDue)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      {sale.creditStatus === 'paid' ? (
                        <span className="text-emerald-800">Settled</span>
                      ) : sale.creditStatus === 'partial' ? (
                        <span className="text-amber-700">Partial</span>
                      ) : (
                        <span className="text-red-700">Unpaid</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {sale.creditStatus !== 'paid' ? (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(sale)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded transition-colors whitespace-nowrap"
                        >
                          Record Payment
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(sale)}
                          className="px-3 py-1.5 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded transition-colors whitespace-nowrap"
                        >
                          Payment Log
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit Payment / History Modal */}
      {selectedSale && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="credit-pay-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#EEEEEE] pb-3">
              <div>
                <h2 id="credit-pay-title" className="text-base font-semibold text-[#373A40]">
                  {selectedSale.receiptNumber} · {selectedSale.customerName || 'Nearby Store'}
                </h2>
                <p className="text-xs text-[#686D76] font-mono tabular-nums mt-0.5">
                  {selectedSale.customerSite ? `${selectedSale.customerSite} · ` : ''}
                  Balance Due: {formatMoney(selectedSale.balanceDue)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close credit payment modal"
                onClick={() => setSelectedSale(null)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedSale.payments.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#373A40]">Payment History</div>
                <div className="border border-[#EEEEEE] rounded-md divide-y divide-[#EEEEEE] max-h-36 overflow-y-auto">
                  {selectedSale.payments.map((p) => (
                    <div key={p.id} className="px-3 py-2 text-xs flex justify-between items-center tabular-nums">
                      <div>
                        <div className="font-medium text-[#373A40]">
                          {p.method} · {p.date}
                        </div>
                        {p.note && <div className="text-[#686D76]">{p.note}</div>}
                      </div>
                      <span className="font-mono font-medium text-[#373A40]">
                        {formatMoney(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedSale.creditStatus !== 'paid' && (
              <form onSubmit={handleRecordPayment} className="space-y-3 pt-1">
                {payError && (
                  <div role="alert" className="p-2.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded">
                    {payError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cred-amt" className="block text-xs font-medium text-[#373A40] mb-1">
                      Payment Amount (ETB)
                    </label>
                    <input
                      id="cred-amt"
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="cred-method" className="block text-xs font-medium text-[#373A40] mb-1">
                      Method
                    </label>
                    <select
                      id="cred-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md bg-white"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Telebirr">Telebirr</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="cred-note" className="block text-xs font-medium text-[#373A40] mb-1">
                    Note / Reference
                  </label>
                  <input
                    id="cred-note"
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="e.g. CBE transfer ref #9912"
                    className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSale(null)}
                    className="px-4 py-2 text-xs font-medium border border-[#D6D8DC] rounded-md hover:bg-[#EEEEEE]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
                  >
                    {submitting ? 'Recording...' : 'Apply Payment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
