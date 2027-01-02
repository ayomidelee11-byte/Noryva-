import { useEffect, useMemo, useState } from 'react';
import {
  Info,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURRENCY_LIST,
  convertCurrency,
  formatCurrency,
  formatDateShort,
} from '@/src/lib/currency';
import { clearUserDraft, loadUserDraft, saveUserDraft } from '@/src/lib/sessionState';
import {
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  type CurrencyCode,
  type DeductibilityStatus,
  type ExpenseTransaction,
  type IncomeTransaction,
  type TransactionStatus,
} from '@/src/types';

interface IncomeProps {
  userId: string;
  mode: 'income';
  reportingCurrency: CurrencyCode | '';
  items: IncomeTransaction[];
  onAdd: (data: Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

interface ExpenseProps {
  userId: string;
  mode: 'expenses';
  reportingCurrency: CurrencyCode | '';
  items: ExpenseTransaction[];
  onAdd: (data: Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (id: string, data: Partial<Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

interface TransactionDraft {
  amount: string;
  currency: CurrencyCode | '';
  date: string;
  counterparty: string;
  category: string;
  paymentMethod: string;
  status: TransactionStatus;
  deductibility: DeductibilityStatus;
  receiptNote: string;
  notes: string;
}

type TransactionsViewProps = IncomeProps | ExpenseProps;

export function TransactionsView(props: TransactionsViewProps) {
  const isIncome = props.mode === 'income';
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form state
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode | ''>(props.reportingCurrency || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [counterparty, setCounterparty] = useState('');
  const [category, setCategory] = useState<string>(categories[0]);
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [status, setStatus] = useState<TransactionStatus>('verified');
  const [deductibility, setDeductibility] = useState<DeductibilityStatus>('unreviewed');
  const [receiptNote, setReceiptNote] = useState('');
  const [notes, setNotes] = useState('');
  const [hasDraft, setHasDraft] = useState(false);

  const draftKey = `tx-${props.mode}`;

  useEffect(() => {
    setHasDraft(Boolean(loadUserDraft<TransactionDraft>(props.userId, draftKey)));
  }, [props.userId, draftKey]);

  useEffect(() => {
    if (!modalOpen || editingId) return;
    const isEmpty = !amount && !counterparty.trim() && !receiptNote.trim() && !notes.trim();
    if (isEmpty) {
      clearUserDraft(props.userId, draftKey);
      setHasDraft(false);
      return;
    }
    saveUserDraft<TransactionDraft>(props.userId, draftKey, {
      amount,
      currency,
      date,
      counterparty,
      category,
      paymentMethod,
      status,
      deductibility,
      receiptNote,
      notes,
    });
    setHasDraft(true);
  }, [
    modalOpen,
    editingId,
    props.userId,
    draftKey,
    amount,
    currency,
    date,
    counterparty,
    category,
    paymentMethod,
    status,
    deductibility,
    receiptNote,
    notes,
  ]);

  const currentMonthKey = new Date().toISOString().slice(0, 7);

  const summary = useMemo(() => {
    const items = props.items as Array<IncomeTransaction | ExpenseTransaction>;
    const thisMonthTotal = items
      .filter((item) => item.date.startsWith(currentMonthKey))
      .reduce(
        (acc, item) =>
          acc + (props.reportingCurrency ? convertCurrency(item.amount, item.currency, props.reportingCurrency) : item.amount),
        0
      );
    const needsReview = items.filter((item) => item.status === 'needs_review').length;
    return {
      thisMonthTotal,
      count: items.length,
      needsReview,
    };
  }, [props.items, props.reportingCurrency, currentMonthKey]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (props.items as Array<IncomeTransaction | ExpenseTransaction>).filter((item) => {
      const label = 'source' in item ? item.source : item.vendor;
      if (q && !label.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q) && !(item.notes || '').toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (dateFrom && item.date < dateFrom) return false;
      if (dateTo && item.date > dateTo) return false;
      return true;
    });
  }, [props.items, search, categoryFilter, statusFilter, dateFrom, dateTo]);

  const openAddModal = () => {
    setEditingId(null);
    const saved = loadUserDraft<TransactionDraft>(props.userId, draftKey);
    if (saved) {
      setAmount(saved.amount || '');
      setCurrency(saved.currency || props.reportingCurrency);
      setDate(saved.date || new Date().toISOString().slice(0, 10));
      setCounterparty(saved.counterparty || '');
      setCategory(saved.category || categories[0]);
      setPaymentMethod(saved.paymentMethod || PAYMENT_METHODS[0]);
      setStatus(saved.status || 'verified');
      setDeductibility(saved.deductibility || 'unreviewed');
      setReceiptNote(saved.receiptNote || '');
      setNotes(saved.notes || '');
      setHasDraft(true);
    } else {
      setAmount('');
      setCurrency(props.reportingCurrency);
      setDate(new Date().toISOString().slice(0, 10));
      setCounterparty('');
      setCategory(categories[0]);
      setPaymentMethod(PAYMENT_METHODS[0]);
      setStatus('verified');
      setDeductibility('unreviewed');
      setReceiptNote('');
      setNotes('');
    }
    setFormError(null);
    setModalOpen(true);
  };

  const discardAddDraft = () => {
    clearUserDraft(props.userId, draftKey);
    setHasDraft(false);
    setAmount('');
    setCurrency(props.reportingCurrency);
    setDate(new Date().toISOString().slice(0, 10));
    setCounterparty('');
    setCategory(categories[0]);
    setPaymentMethod(PAYMENT_METHODS[0]);
    setStatus('verified');
    setDeductibility('unreviewed');
    setReceiptNote('');
    setNotes('');
    setFormError(null);
  };

  const openEditModal = (item: IncomeTransaction | ExpenseTransaction) => {
    setEditingId(item.id);
    setAmount(String(item.amount));
    setCurrency(item.currency);
    setDate(item.date);
    setCounterparty('source' in item ? item.source : item.vendor);
    setCategory(item.category);
    setPaymentMethod(item.paymentMethod);
    setStatus(item.status);
    setDeductibility('deductibility' in item ? item.deductibility : 'unreviewed');
    setReceiptNote('receiptNote' in item ? item.receiptNote || '' : '');
    setNotes(item.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Enter a valid amount greater than zero.');
      return;
    }
    if (!counterparty.trim()) {
      setFormError(isIncome ? 'Enter an income source.' : 'Enter a vendor or payee.');
      return;
    }
    if (!currency) {
      setFormError('Select a currency for this transaction.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Choose a valid date.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (props.mode === 'income') {
        const payload = {
          amount: numericAmount,
          currency,
          date,
          source: counterparty.trim().slice(0, FIELD_LIMITS.source),
          category,
          paymentMethod,
          status,
          notes: notes.trim().slice(0, FIELD_LIMITS.notes),
        };
        if (editingId) {
          await props.onUpdate(editingId, payload);
        } else {
          await props.onAdd(payload);
        }
      } else {
        const payload = {
          amount: numericAmount,
          currency,
          date,
          vendor: counterparty.trim().slice(0, FIELD_LIMITS.vendor),
          category,
          paymentMethod,
          deductibility,
          status,
          receiptNote: receiptNote.trim().slice(0, FIELD_LIMITS.receiptNote),
          notes: notes.trim().slice(0, FIELD_LIMITS.notes),
        };
        if (editingId) {
          await props.onUpdate(editingId, payload);
        } else {
          await props.onAdd(payload);
        }
      }
      if (!editingId) {
        clearUserDraft(props.userId, draftKey);
        setHasDraft(false);
      }
      setModalOpen(false);
    } catch {
      setFormError('Could not save this transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await props.onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {isIncome ? 'Income Management' : 'Expense Management'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {isIncome
              ? 'Track retainers, invoices, product revenue, and other incoming funds.'
              : 'Record business costs and track receipt notes separately from tax eligibility.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 rounded-full transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {isIncome ? 'Add Income' : 'Add Expense'}
          {hasDraft && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#111418]/15">Draft</span>}
        </button>
      </div>

      {/* Expense Tax Tip */}
      {!isIncome && (
        <div className="noryva-card rounded-3xl px-5 py-3.5 flex items-center gap-3 text-xs text-[var(--text-primary)]">
          <Info className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
          <span>
            <strong>Important:</strong> Transaction categories are separate from tax deductibility. Mark each expense&apos;s deductibility status after reviewing it against your jurisdiction&apos;s rules.
          </span>
        </div>
      )}

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="noryva-card noryva-card-lift rounded-3xl p-5">
          <p className="eyebrow-label">Total This Month</p>
          <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-1.5">
            {formatCurrency(summary.thisMonthTotal, props.reportingCurrency)}
          </p>
        </div>
        <div className="noryva-card noryva-card-lift rounded-3xl p-5">
          <p className="eyebrow-label">Transactions</p>
          <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-1.5">
            {summary.count}
          </p>
        </div>
        <div className="noryva-card noryva-card-lift rounded-3xl p-5">
          <p className="eyebrow-label">Needs Review</p>
          <p className={`font-display text-2xl font-bold tabular-nums mt-1.5 ${summary.needsReview > 0 ? 'text-[#B45309] dark:text-[#FBBF24]' : 'text-[#059669] dark:text-[#34D399]'}`}>
            {summary.needsReview}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="noryva-card rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-[var(--border-hairline)] grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isIncome ? 'Search source, category, notes...' : 'Search vendor, category, notes...'}
              className="w-full h-9 pl-9 pr-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="md:col-span-3 h-9 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
            aria-label="Filter by status"
            className="md:col-span-2 h-9 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
          >
            <option value="all">All statuses</option>
            <option value="verified">Verified</option>
            <option value="needs_review">Needs Review</option>
          </select>

          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="flex-1 min-w-0 w-full h-9 px-2 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="flex-1 min-w-0 w-full h-9 px-2 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-display text-base font-semibold text-[var(--text-primary)]">
              No matching {isIncome ? 'income' : 'expense'} records
            </p>
            <p className="text-sm text-[var(--text-secondary)] mt-1 mb-5">
              {props.items.length === 0
                ? `Log your first ${isIncome ? 'income entry' : 'business expense'} to start tracking cash flow.`
                : 'Try adjusting your search or date filters.'}
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 rounded-full cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isIncome ? 'Add Income' : 'Add Expense'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-panel-subtle)] text-left text-xs text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">{isIncome ? 'Source' : 'Vendor'}</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  {!isIncome && <th className="py-3 px-4 font-medium">Tax Treatment</th>}
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredItems.map((item) => {
                  const label = 'source' in item ? item.source : item.vendor;
                  return (
                    <tr key={item.id} className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors">
                      <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                        {formatDateShort(item.date)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">{label}</p>
                        {'receiptNote' in item && item.receiptNote && (
                          <p className="text-[11px] text-[var(--text-secondary)] truncate max-w-[200px]">
                            Receipt: {item.receiptNote}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[var(--text-primary)] whitespace-nowrap">{item.category}</td>
                      <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">{item.paymentMethod}</td>
                      {!isIncome && 'deductibility' in item && (
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              item.deductibility === 'deductible'
                                ? 'text-[#10B981] font-medium'
                                : item.deductibility === 'non_deductible'
                                  ? 'text-[var(--text-secondary)]'
                                  : 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                            }
                          >
                            {item.deductibility === 'deductible'
                              ? 'Deductible'
                              : item.deductibility === 'non_deductible'
                                ? 'Non-deductible'
                                : 'Unreviewed'}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={item.status === 'verified' ? 'text-[#10B981] font-medium' : 'text-[#D97706] dark:text-[#FBBF24] font-medium'}>
                          {item.status === 'verified' ? 'Verified' : 'Needs Review'}
                        </span>
                      </td>
                      <td className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${isIncome ? 'text-[#059669] dark:text-[#34D399]' : 'text-[var(--accent-danger)]'}`}>
                        {isIncome ? '' : '-'}
                        {formatCurrency(item.amount, item.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
                          aria-label={`Edit ${label}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: item.id, label })}
                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--accent-danger)] hover:bg-[var(--accent-danger)]/10 rounded-full ml-1 cursor-pointer"
                          aria-label={`Delete ${label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-panel)] rounded-3xl max-w-lg w-full border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {editingId
                  ? `Edit ${isIncome ? 'Income' : 'Expense'}`
                  : `Add ${isIncome ? 'Income' : 'Expense'}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {!editingId && hasDraft && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[var(--bg-panel-subtle)] text-xs text-[var(--text-secondary)]">
                  <span>Unfinished draft saved for your account</span>
                  <button
                    type="button"
                    onClick={discardAddDraft}
                    className="font-bold text-[var(--accent-danger)] hover:underline cursor-pointer shrink-0"
                  >
                    Discard
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Amount</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-10 px-3 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Currency</span>
                  <select
                    required
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode | '')}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  >
                    <option value="">Select currency</option>
                    {CURRENCY_LIST.map((c) => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Date</span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    {isIncome ? 'Source' : 'Vendor'}
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={isIncome ? FIELD_LIMITS.source : FIELD_LIMITS.vendor}
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder={isIncome ? 'e.g., Client Retainer' : 'e.g., Cloud Hosting'}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Payment Method</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>{pm}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Review Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  >
                    <option value="verified">Verified</option>
                    <option value="needs_review">Needs Review</option>
                  </select>
                </label>

                {!isIncome && (
                  <label className="block">
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Tax Deductibility</span>
                    <select
                      value={deductibility}
                      onChange={(e) => setDeductibility(e.target.value as DeductibilityStatus)}
                      className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    >
                      <option value="unreviewed">Unreviewed</option>
                      <option value="deductible">Potentially Deductible</option>
                      <option value="non_deductible">Non-deductible</option>
                    </select>
                  </label>
                )}
              </div>

              {!isIncome && (
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Receipt Reference / Attachment Note</span>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.receiptNote}
                    value={receiptNote}
                    onChange={(e) => setReceiptNote(e.target.value)}
                    placeholder="e.g., Invoice #2026-041 stored in archive"
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                </label>
              )}

              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Notes</span>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.notes}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional context for reporting or tax review"
                  className="w-full p-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)] resize-none"
                />
              </label>

              {formError && (
                <p className="text-xs text-[var(--accent-danger)] bg-[var(--accent-danger)]/10 border border-[var(--accent-danger)]/25 px-3 py-2 rounded-xl">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 disabled:opacity-60 rounded-full cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingId ? 'Save Changes' : `Save ${isIncome ? 'Income' : 'Expense'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-panel)] rounded-3xl max-w-sm w-full p-6 border border-[var(--border-hairline)] shadow-2xl">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">Delete transaction?</h3>
            <p className="text-sm text-[var(--text-secondary)] mt-2">
              This will permanently remove <strong className="text-[var(--text-primary)]">{deleteTarget.label}</strong> from your ledger and update your tax estimates.
            </p>
            <div className="flex items-center justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#C4211D] hover:opacity-90 disabled:opacity-60 rounded-full cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
