import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarPlus,
  CheckSquare,
  Download,
  FileBarChart2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Headphones,
  Loader2,
  Plus,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { formatDateShort, formatDateTime } from '@/src/lib/currency';
import { clearUserDraft, loadUserDraft, saveUserDraft } from '@/src/lib/sessionState';
import { TAX_RULES } from '@/src/lib/taxEngine';
import {
  downloadIcsFile,
  getStatutoryDeadlinesForCountry,
  type AccountMode,
} from '@/src/lib/countryTaxModules';
import {
  FIELD_LIMITS,
  type CalendarItem,
  type CountryCode,
  type ExportEvent,
} from '@/src/types';

export interface PriorityTicketItem {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  slaLabel: string;
  createdAt: string;
}

interface ReportsCalendarViewProps {
  userId: string;
  countryCode: CountryCode | '';
  accountMode: AccountMode;
  receiptCount: number;
  calendarItems: CalendarItem[];
  exportEvents: ExportEvent[];
  exportBusy: 'CSV' | 'PDF' | 'PNG' | 'QUARTERLY' | 'ANNUAL' | 'PACK' | null;
  supportTickets: PriorityTicketItem[];
  onExportCsv: () => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onExportQuarterlyReport: (year: number, quarter: 1 | 2 | 3 | 4) => Promise<void>;
  onExportAnnualReport: (year: number) => Promise<void>;
  onExportTaxReadyPack: (year: number) => Promise<void>;
  onExportReceiptIndexCsv: () => void;
  onSeedStatutoryDeadlines: () => Promise<void>;
  onSubmitSupportTicket: (payload: {
    subject: string;
    category: 'Tax Calculation' | 'Reports & Exports' | 'Billing & Plan' | 'Account & Security' | 'General';
    message: string;
  }) => Promise<boolean>;
  onAddCalendarItem: (payload: Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleCalendarItem: (id: string, completed: boolean) => Promise<void>;
  onDeleteCalendarItem: (id: string) => Promise<void>;
}

function getDaysUntil(dueDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function ReportsCalendarView({
  userId,
  countryCode,
  accountMode,
  receiptCount,
  calendarItems,
  exportEvents,
  exportBusy,
  supportTickets,
  onExportCsv,
  onExportPdf,
  onExportPng,
  onExportQuarterlyReport,
  onExportAnnualReport,
  onExportTaxReadyPack,
  onExportReceiptIndexCsv,
  onSeedStatutoryDeadlines,
  onSubmitSupportTicket,
  onAddCalendarItem,
  onToggleCalendarItem,
  onDeleteCalendarItem,
}: ReportsCalendarViewProps) {
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1, currentYear + 2];

  const calDraft = loadUserDraft<{ title: string; dueDate: string; category: string; notes: string }>(
    userId,
    'calendar-add'
  );
  const [title, setTitle] = useState(calDraft?.title || '');
  const [dueDate, setDueDate] = useState(calDraft?.dueDate || new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState(calDraft?.category || 'Estimated Tax');
  const [notes, setNotes] = useState(calDraft?.notes || '');

  useEffect(() => {
    if (!title.trim() && !notes.trim()) {
      clearUserDraft(userId, 'calendar-add');
      return;
    }
    saveUserDraft(userId, 'calendar-add', { title, dueDate, category, notes });
  }, [userId, title, dueDate, category, notes]);
  const [adding, setAdding] = useState(false);
  const [seedingDates, setSeedingDates] = useState(false);
  const [calFilter, setCalFilter] = useState<'all' | 'overdue' | 'soon' | 'completed'>('all');

  const [qYear, setQYear] = useState(currentYear);
  const [quarter, setQuarter] = useState<1 | 2 | 3 | 4>(
    (Math.floor(new Date().getMonth() / 3) + 1) as 1 | 2 | 3 | 4
  );
  const [annualYear, setAnnualYear] = useState(currentYear);
  const [packYear, setPackYear] = useState(currentYear);

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<
    'Tax Calculation' | 'Reports & Exports' | 'Billing & Plan' | 'Account & Security' | 'General'
  >('Tax Calculation');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);

  const rule = countryCode ? TAX_RULES[countryCode] || null : null;
  const statutoryPreviewCount = getStatutoryDeadlinesForCountry(countryCode, accountMode).length;

  const filteredCalendar = useMemo(() => {
    return calendarItems.filter((item) => {
      if (calFilter === 'completed') return item.completed;
      if (calFilter === 'overdue') return !item.completed && getDaysUntil(item.dueDate) < 0;
      if (calFilter === 'soon') {
        const d = getDaysUntil(item.dueDate);
        return !item.completed && d >= 0 && d <= 30;
      }
      return true;
    });
  }, [calendarItems, calFilter]);

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketError(null);
    if (ticketSubject.trim().length < 3 || ticketMessage.trim().length < 10) {
      setTicketError('Add a short subject (3+ chars) and details (10+ chars).');
      return;
    }
    setSubmittingTicket(true);
    try {
      const ok = await onSubmitSupportTicket({
        subject: ticketSubject.trim(),
        category: ticketCategory,
        message: ticketMessage.trim(),
      });
      if (ok) {
        setTicketSubject('');
        setTicketMessage('');
      }
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : 'Unable to send support request.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setAdding(true);
    try {
      await onAddCalendarItem({
        title: title.trim().slice(0, FIELD_LIMITS.calendarTitle),
        dueDate,
        countryCode,
        category,
        completed: false,
        notes: notes.trim().slice(0, FIELD_LIMITS.calendarNotes),
      });
      clearUserDraft(userId, 'calendar-add');
      setTitle('');
      setNotes('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] tracking-tight">
          Reports &amp; Tax Calendar
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          {rule
            ? `Generate downloadable financial packs and track filing compliance milestones for ${rule.countryName}.`
            : 'Generate downloadable financial packs and select your country in Settings to load filing milestones.'}
        </p>
      </div>

      {/* Tax-Ready Report Pack (Combines ledger, formulas, legal source, last checked & Receipt index) */}
      <div className="noryva-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Tax-Ready Report Pack · {accountMode === 'business' ? 'Business' : 'Individual'} · {receiptCount} receipts indexed
          </p>
          <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
            Download complete Tax-Ready Pack
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Combines your income &amp; expense totals, deductible pool, estimated tax, formula, legal source, date last checked, and Receipt Vault index in one PDF ready to share with your accountant.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Tax-ready report year"
            value={packYear}
            onChange={(e) => setPackYear(Number(e.target.value))}
            className="h-10 px-3 text-xs font-semibold bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-full tabular-nums"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => onExportTaxReadyPack(packYear)}
            className="inline-flex items-center gap-1.5 px-5 min-h-[40px] text-xs font-bold rounded-full bg-[#CCFF33] text-[#111418] hover:brightness-95 cursor-pointer disabled:opacity-50"
          >
            {exportBusy === 'PACK' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderArchive className="w-4 h-4" />}
            Download Tax-Ready PDF
          </button>
          <button
            type="button"
            onClick={onExportReceiptIndexCsv}
            className="inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-semibold rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
          >
            Receipt CSV
          </button>
        </div>
      </div>

      {/* Export Actions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#10B981]/12 text-[#10B981] flex items-center justify-center mb-4">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Download CSV Ledger</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              UTF-8 encoded with BOM so currencies and symbols open cleanly in Excel and Google Sheets.
            </p>
          </div>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={onExportCsv}
            className="mt-5 w-full py-2.5 text-sm font-semibold text-[var(--text-primary)] bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] hover:border-[#10B981] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportBusy === 'CSV' && <Loader2 className="w-4 h-4 animate-spin" />}
            Download CSV
          </button>
        </div>

        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#EF4444]/12 text-[#EF4444] flex items-center justify-center mb-4">
              <FileText className="w-5 h-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Export PDF Summary</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              Includes KPI totals, assumptions, rule version, timestamp, and an illustrative estimate watermark.
            </p>
          </div>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={onExportPdf}
            className="mt-5 w-full py-2.5 text-sm font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportBusy === 'PDF' && <Loader2 className="w-4 h-4 animate-spin" />}
            Export PDF
          </button>
        </div>

        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-lg bg-[#2563EB]/12 dark:bg-[#3B82F6]/15 text-[var(--accent-cobalt)] flex items-center justify-center mb-4">
              <FileImage className="w-5 h-5" />
            </div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Save Dashboard PNG</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              High-resolution snapshot of the workspace canvas with hovering assistant and overlays automatically hidden.
            </p>
          </div>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={onExportPng}
            className="mt-5 w-full py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportBusy === 'PNG' && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Dashboard PNG
          </button>
        </div>
      </div>

      {/* Quarterly & Annual Tax Reports (Quarterly & Yearly plans) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="w-10 h-10 rounded-lg bg-[#EAB308]/15 text-[#CA8A04] dark:text-[#EAB308] flex items-center justify-center">
                <FileBarChart2 className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Quarterly &amp; Yearly</span>
            </div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Quarterly Tax Summary Report</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              Generate a Q1–Q4 tax summary PDF with income, deductible pool, estimated quarterly tax, and top categories.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Quarterly report year"
                value={qYear}
                onChange={(e) => setQYear(Number(e.target.value))}
                className="h-9 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg tabular-nums"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <select
                aria-label="Quarterly report quarter"
                value={quarter}
                onChange={(e) => setQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                className="h-9 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg"
              >
                <option value={1}>Q1 (Jan – Mar)</option>
                <option value={2}>Q2 (Apr – Jun)</option>
                <option value={3}>Q3 (Jul – Sep)</option>
                <option value={4}>Q4 (Oct – Dec)</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => onExportQuarterlyReport(qYear, quarter)}
            className="mt-5 w-full py-2.5 text-sm font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportBusy === 'QUARTERLY' && <Loader2 className="w-4 h-4 animate-spin" />}
            Export Q{quarter} {qYear} PDF
          </button>
        </div>

        <div className="bg-[var(--bg-panel)] border border-[#EAB308]/60 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="w-10 h-10 rounded-lg bg-[#EAB308]/15 text-[#CA8A04] dark:text-[#EAB308] flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-[#CA8A04] dark:text-[#EAB308]">Yearly plan</span>
            </div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Annual Tax Report</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              Full-year PDF pack combining Q1–Q4 comparisons, deductible adjustments, effective tax rate, and methodology notes.
            </p>
            <div className="mt-4">
              <select
                aria-label="Annual report tax year"
                value={annualYear}
                onChange={(e) => setAnnualYear(Number(e.target.value))}
                className="h-9 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg tabular-nums"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>Tax Year {y}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() => onExportAnnualReport(annualYear)}
            className="mt-5 w-full py-2.5 text-sm font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
          >
            {exportBusy === 'ANNUAL' && <Loader2 className="w-4 h-4 animate-spin" />}
            Export {annualYear} Annual PDF
          </button>
        </div>
      </div>

      {/* Compliance Calendar + Recent Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 min-w-0 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <CalendarCheck className="w-5 h-5 text-[var(--text-primary)]" />
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Compliance Reminder Calendar</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seedingDates}
                onClick={async () => {
                  setSeedingDates(true);
                  try {
                    await onSeedStatutoryDeadlines();
                  } finally {
                    setSeedingDates(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-[11px] font-semibold rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:opacity-85 cursor-pointer disabled:opacity-60"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Load {countryCode} dates ({statutoryPreviewCount})
              </button>
              {calendarItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadIcsFile(calendarItems, `noryva-${countryCode.toLowerCase()}-deadlines.ics`)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-[11px] font-bold rounded-full bg-[#CCFF33] text-[#111418] hover:brightness-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .ics
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'overdue' as const, label: 'Overdue' },
                { id: 'soon' as const, label: 'Next 30 days' },
                { id: 'completed' as const, label: 'Completed' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCalFilter(f.id)}
                  className={`px-3 min-h-[32px] rounded-full text-[11px] font-semibold cursor-pointer ${
                    calFilter === f.id
                      ? 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                      : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
              {calendarItems.filter((c) => c.completed).length} / {calendarItems.length} completed
            </span>
          </div>

          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.calendarTitle}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add compliance milestone or reminder..."
              className="sm:col-span-5 h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="sm:col-span-3 h-10 px-2.5 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="sm:col-span-2 h-10 px-2 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            >
              <option>Estimated Tax</option>
              <option>Annual Return</option>
              <option>VAT / Indirect</option>
              <option>Withholding Tax</option>
              <option>PAYE / Payroll</option>
              <option>Corporate Tax</option>
              <option>Bookkeeping</option>
            </select>
            <button
              type="submit"
              disabled={adding}
              className="sm:col-span-2 h-10 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 rounded-full cursor-pointer disabled:opacity-60"
            >
              {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Add
            </button>
          </form>

          {filteredCalendar.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
              {calendarItems.length === 0
                ? `No reminders added yet. Click "Load ${countryCode} dates" or add a custom deadline above.`
                : 'No reminders match the selected filter.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {filteredCalendar.map((item) => {
                const days = getDaysUntil(item.dueDate);
                const statusLabel = item.completed
                  ? 'Completed'
                  : days < 0
                    ? `Overdue (${Math.abs(days)}d)`
                    : days === 0
                      ? 'Due today'
                      : days <= 14
                        ? `Due in ${days}d`
                        : `In ${days}d`;
                return (
                  <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleCalendarItem(item.id, !item.completed)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      {item.completed ? (
                        <CheckSquare className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-5 h-5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className={`text-sm font-medium ${item.completed ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)]'}`}>
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                          Due {formatDateShort(item.dueDate)} · {item.category} · {item.countryCode} ·{' '}
                          <span className={!item.completed && days < 0 ? 'text-[var(--accent-danger)] font-bold' : !item.completed && days <= 14 ? 'text-[var(--text-primary)] font-bold' : ''}>
                            {statusLabel}
                          </span>
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadIcsFile([item], `noryva-${item.dueDate}.ics`)}
                        className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
                        aria-label={`Download .ics reminder for ${item.title}`}
                        title="Add to calendar (.ics)"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCalendarItem(item.id)}
                        className="p-2 text-[var(--text-secondary)] hover:text-[var(--accent-danger)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 min-w-0 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-4">Recent Export History</h2>
          {exportEvents.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Your CSV, PDF, and PNG downloads will be logged here for quick audit reference.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {exportEvents.slice(0, 10).map((ev) => (
                <li key={ev.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{ev.format} Export</p>
                    <p className="text-[var(--text-secondary)]">{ev.scope} · {ev.recordCount} records</p>
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {formatDateTime(ev.createdAt).split(',')[0]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Priority Support Desk (Yearly plan) */}
      <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#EAB308]/15 text-[#CA8A04] dark:text-[#EAB308] flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Priority Support</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Direct queue with a response target under 4 business hours for Yearly plan members.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#CA8A04] dark:text-[#EAB308]">Yearly plan</span>
        </div>

        <form onSubmit={handleTicketSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            maxLength={120}
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="Subject (e.g. Help checking my Ghana PAYE band)"
            className="md:col-span-6 h-10 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
          />
          <select
            value={ticketCategory}
            onChange={(e) =>
              setTicketCategory(
                e.target.value as 'Tax Calculation' | 'Reports & Exports' | 'Billing & Plan' | 'Account & Security' | 'General'
              )
            }
            className="md:col-span-3 h-10 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
          >
            <option value="Tax Calculation">Tax Calculation</option>
            <option value="Reports & Exports">Reports &amp; Exports</option>
            <option value="Billing & Plan">Billing &amp; Plan</option>
            <option value="Account & Security">Account &amp; Security</option>
            <option value="General">General</option>
          </select>
          <button
            type="submit"
            disabled={submittingTicket}
            className="md:col-span-3 h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg cursor-pointer disabled:opacity-60"
          >
            {submittingTicket ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Send Priority Request
          </button>
          <textarea
            rows={2}
            maxLength={1500}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Describe your question or report issue..."
            className="md:col-span-12 p-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)] resize-none"
          />
        </form>

        {ticketError && (
          <p className="text-xs text-[#DC2626] dark:text-[#F87171]">{ticketError}</p>
        )}

        {supportTickets.length > 0 && (
          <div className="border-t border-[var(--border-hairline)] pt-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Your Priority Requests</h3>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {supportTickets.map((t) => (
                <li key={t.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      <span className="tabular-nums text-[var(--text-secondary)] mr-2">{t.id}</span>
                      {t.subject}
                    </p>
                    <p className="text-[var(--text-secondary)] mt-0.5">
                      {t.category} · {t.slaLabel}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#10B981] shrink-0">
                    {t.status.replace('_', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
