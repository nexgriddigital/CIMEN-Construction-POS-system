import React, { useMemo, useState } from 'react';
import { Receipt, Trash2 } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../types/pos';
import {
  formatMoney,
  summarizeExpensesByCategory,
  todayIsoDate,
} from '../utils/posMath';

export function ExpensesView() {
  const { expenses, recordExpense, deleteExpense } = usePosStore();

  const [category, setCategory] = useState<ExpenseCategory>('Rent Expense');
  const [payee, setPayee] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [description, setDescription] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const summary = useMemo(() => summarizeExpensesByCategory(expenses), [expenses]);

  const filteredExpenses = useMemo(() => {
    if (filterCategory === 'All') return expenses;
    return expenses.filter((e) => e.category === filterCategory);
  }, [expenses, filterCategory]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmt = Number(amount);
    if (!payee.trim()) {
      setError('Payee / vendor name is required.');
      return;
    }
    if (Number.isNaN(numAmt) || numAmt <= 0) {
      setError('Expense amount must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await recordExpense({
        category,
        payee: payee.trim(),
        referenceNumber: referenceNumber.trim() || undefined,
        description: description.trim() || undefined,
        amount: numAmt,
        expenseDate,
      });
      setPayee('');
      setAmount('');
      setReferenceNumber('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#373A40]">
          Operating Expenses
        </h1>
        <p className="text-sm text-[#686D76]">
          Track Rent Expense, Utilities (Water &amp; Power), Accountant Payments, and general overhead.
        </p>
      </div>

      {/* Category Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Rent Expense</div>
          <div className="text-lg font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(summary['Rent Expense'])}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Utilities · Water</div>
          <div className="text-lg font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(summary['Utilities - Water'])}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Utilities · Power</div>
          <div className="text-lg font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(summary['Utilities - Power'])}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Accountant Payment</div>
          <div className="text-lg font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(summary['Accountant Payment'])}
          </div>
        </div>
        <div className="bg-[#373A40] text-white rounded-lg p-4">
          <div className="text-xs text-[#D6D8DC]">Total Expenses</div>
          <div className="text-lg font-semibold font-mono mt-1 tabular-nums">
            {formatMoney(summary.total)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-4 bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#EEEEEE] pb-3">
            <Receipt className="w-4 h-4 text-[#373A40]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#373A40]">
              Record Expense
            </h2>
          </div>

          {error && (
            <div role="alert" className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="exp-cat" className="block text-xs font-medium text-[#373A40] mb-1">
              Expense Category *
            </label>
            <select
              id="exp-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-payee" className="block text-xs font-medium text-[#373A40] mb-1">
              Payee / Provider *
            </label>
            <input
              id="exp-payee"
              type="text"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              placeholder="e.g. EEU, AAWSA, Landlord, Accountant"
              className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-amount" className="block text-xs font-medium text-[#373A40] mb-1">
                Amount (ETB) *
              </label>
              <input
                id="exp-amount"
                type="number"
                min={0.01}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                required
              />
            </div>
            <div>
              <label htmlFor="exp-date" className="block text-xs font-medium text-[#373A40] mb-1">
                Date *
              </label>
              <input
                id="exp-date"
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="exp-ref" className="block text-xs font-medium text-[#373A40] mb-1">
              Receipt / Voucher Reference
            </label>
            <input
              id="exp-ref"
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. VCH-2026-08"
              className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
            />
          </div>

          <div>
            <label htmlFor="exp-desc" className="block text-xs font-medium text-[#373A40] mb-1">
              Description
            </label>
            <input
              id="exp-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional payment note..."
              className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-50 text-white text-xs font-medium rounded-md transition-colors"
          >
            {submitting ? 'Saving Expense...' : 'Record Expense'}
          </button>
        </form>

        <div className="xl:col-span-8 bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EEEEEE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#373A40]">
              Expense Ledger ({filteredExpenses.length})
            </h2>
            <select
              aria-label="Filter expenses by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#D6D8DC] rounded-md bg-white"
            >
              <option value="All">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Payee &amp; Notes</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE]">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#686D76]">
                      No expenses recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                        {exp.expenseDate}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#373A40] whitespace-nowrap">
                        {exp.category}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-[#373A40]">{exp.payee}</div>
                        <div className="text-xs text-[#686D76]">
                          {[exp.referenceNumber, exp.description].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                        {formatMoney(exp.amount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          aria-label={`Delete expense ${exp.payee}`}
                          onClick={() => void deleteExpense(exp.id)}
                          className="p-1.5 text-[#686D76] hover:text-red-700 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
  );
}
