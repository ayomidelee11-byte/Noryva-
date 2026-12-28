import { useState } from 'react';
import {
  CalendarCheck,
  CheckSquare,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { formatDateShort, formatDateTime } from '@/src/lib/currency';
import { TAX_RULES } from '@/src/lib/taxEngine';
import {
  FIELD_LIMITS,
  type CalendarItem,
  type CountryCode,
  type ExportEvent,
} from '@/src/types';

interface ReportsCalendarViewProps {
  countryCode: CountryCode;
  calendarItems: CalendarItem[];
  exportEvents: ExportEvent[];
  exportBusy: 'CSV' | 'PDF' | 'PNG' | null;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onAddCalendarItem: (payload: Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleCalendarItem: (id: string, completed: boolean) => Promise<void>;
  onDeleteCalendarItem: (id: string) => Promise<void>;
}

export function ReportsCalendarView({
  countryCode,
  calendarItems,
  exportEvents,
  exportBusy,
  onExportCsv,
  onExportPdf,
  onExportPng,
  onAddCalendarItem,
  onToggleCalendarItem,
  onDeleteCalendarItem,
}: ReportsCalendarViewProps) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('Estimated Tax');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);

  const rule = TAX_RULES[countryCode] || TAX_RULES.US;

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
          Generate downloadable financial packs and track filing compliance milestones for {rule.countryName}.
        </p>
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

      {/* Compliance Calendar + Recent Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CalendarCheck className="w-5 h-5 text-[var(--accent-cobalt)]" />
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">Compliance Reminder Calendar</h2>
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
              <option>Corporate Tax</option>
              <option>Bookkeeping</option>
            </select>
            <button
              type="submit"
              disabled={adding}
              className="sm:col-span-2 h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Add
            </button>
          </form>

          {calendarItems.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
              No reminders added yet. Add a filing deadline above to stay on track.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {calendarItems.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleCalendarItem(item.id, !item.completed)}
                    className="flex items-start gap-3 text-left flex-1 cursor-pointer"
                  >
                    {item.completed ? (
                      <CheckSquare className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-5 h-5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className={`text-sm font-medium ${item.completed ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)]'}`}>
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                        Due {formatDateShort(item.dueDate)} · {item.category} · {item.countryCode}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCalendarItem(item.id)}
                    className="p-1.5 text-[var(--text-secondary)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg cursor-pointer"
                    aria-label={`Remove ${item.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6">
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
    </div>
  );
}
