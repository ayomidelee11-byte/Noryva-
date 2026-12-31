import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  FileText,
  FolderArchive,
  Info,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatDateShort } from '@/src/lib/currency';
import {
  deleteReceiptFromVault,
  getReceiptSignedUrl,
  uploadReceiptToVault,
  type ReceiptVaultRecord,
} from '@/src/lib/workspacePrefs';
import type { ExpenseTransaction } from '@/src/types';

interface ReceiptVaultViewProps {
  uid: string;
  receipts: ReceiptVaultRecord[];
  storageReady: boolean;
  expenses: ExpenseTransaction[];
  onReceiptsChange: (next: ReceiptVaultRecord[]) => void;
  onToast: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReceiptVaultView({
  uid,
  receipts,
  storageReady,
  expenses,
  onReceiptsChange,
  onToast,
}: ReceiptVaultViewProps) {
  const currentYear = new Date().getFullYear();
  const [taxYear, setTaxYear] = useState(currentYear);
  const [deductibility, setDeductibility] = useState<ReceiptVaultRecord['deductibility']>('deductible');
  const [expenseId, setExpenseId] = useState('');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterDed, setFilterDed] = useState<string>('all');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewRecord, setPreviewRecord] = useState<ReceiptVaultRecord | null>(null);
  const [previewBusy, setPreviewBusy] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const expenseLookup = useMemo(() => {
    const m = new Map<string, ExpenseTransaction>();
    for (const e of expenses) m.set(e.id, e);
    return m;
  }, [expenses]);

  const yearOptions = useMemo(() => {
    const set = new Set<number>([currentYear, currentYear - 1, currentYear - 2]);
    for (const r of receipts) set.add(r.taxYear);
    return [...set].sort((a, b) => b - a);
  }, [currentYear, receipts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return receipts.filter((r) => {
      if (filterYear !== 'all' && String(r.taxYear) !== filterYear) return false;
      if (filterDed !== 'all' && r.deductibility !== filterDed) return false;
      if (q) {
        const exp = r.expenseId ? expenseLookup.get(r.expenseId) : undefined;
        const hay = `${r.fileName} ${r.notes || ''} ${exp?.vendor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [receipts, filterYear, filterDed, query, expenseLookup]);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const created = await uploadReceiptToVault({
        uid,
        file,
        taxYear,
        deductibility,
        expenseId: expenseId || undefined,
        notes,
      });
      onReceiptsChange([created, ...receipts]);
      setNotes('');
      setExpenseId('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      onToast(
        created.storageMode === 'supabase'
          ? 'Receipt saved privately to your Supabase Vault.'
          : 'Receipt metadata saved locally on this device.'
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (record: ReceiptVaultRecord) => {
    setPreviewBusy(record.id);
    try {
      const url = await getReceiptSignedUrl(record);
      if (!url) {
        onToast('Preview is unavailable for this file on this device.');
        return;
      }
      setPreviewRecord(record);
      setPreviewUrl(url);
    } finally {
      setPreviewBusy(null);
    }
  };

  const handleDelete = async (record: ReceiptVaultRecord) => {
    await deleteReceiptFromVault(uid, record);
    onReceiptsChange(receipts.filter((r) => r.id !== record.id));
    onToast('Receipt removed.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Private Receipt Vault
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
            Receipt Vault
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Store receipts for tax evidence, link them to expense entries, and include them in your tax-ready report index.
          </p>
        </div>
        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
          {receipts.length} {receipts.length === 1 ? 'receipt' : 'receipts'} stored
        </span>
      </div>

      {!storageReady && (
        <div className="noryva-card p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
          <Info className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">Private cloud storage setup pending:</strong> Run <code className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]">docs/GLOBAL_TAX_EXPANSION_SQL.sql</code> in Supabase to enable cross-device private file uploads. Until then, receipt records stay saved locally on this browser.
          </p>
        </div>
      )}

      {/* Upload Form */}
      <div className="noryva-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
          Add a receipt (JPG, PNG, WebP, or PDF · max 5 MB)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Tax year</span>
            <select
              value={taxYear}
              onChange={(e) => setTaxYear(Number(e.target.value))}
              className="w-full h-11 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] tabular-nums"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Deductibility</span>
            <select
              value={deductibility}
              onChange={(e) => setDeductibility(e.target.value as ReceiptVaultRecord['deductibility'])}
              className="w-full h-11 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
            >
              <option value="deductible">Potentially deductible</option>
              <option value="unreviewed">Unreviewed</option>
              <option value="non_deductible">Non-deductible</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Link to expense (optional)</span>
            <select
              value={expenseId}
              onChange={(e) => setExpenseId(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
            >
              <option value="">No linked expense</option>
              {expenses.slice(0, 40).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.vendor} ({e.date})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Note (optional)</span>
            <input
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Office rent receipt Q1"
              className="w-full h-11 px-3.5 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
            />
          </label>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="sr-only"
          onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 disabled:opacity-60 cursor-pointer"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? 'Uploading...' : 'Upload receipt'}
          </button>
          <label className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer hover:opacity-90">
            <Camera className="w-4 h-4" />
            Take photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {uploadError && (
          <p className="text-xs font-semibold text-[var(--accent-danger)]">{uploadError}</p>
        )}
      </div>

      {/* Filters & Stored List */}
      <div className="noryva-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search receipts..."
              className="w-full h-10 pl-10 pr-4 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-full text-[var(--text-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              aria-label="Filter by tax year"
              className="h-10 px-3 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-full text-[var(--text-primary)] tabular-nums"
            >
              <option value="all">All years</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
            <select
              value={filterDed}
              onChange={(e) => setFilterDed(e.target.value)}
              aria-label="Filter by deductibility"
              className="h-10 px-3 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-full text-[var(--text-primary)]"
            >
              <option value="all">All types</option>
              <option value="deductible">Deductible</option>
              <option value="unreviewed">Unreviewed</option>
              <option value="non_deductible">Non-deductible</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <FolderArchive className="w-7 h-7 text-[var(--text-secondary)] mx-auto" />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {receipts.length === 0 ? 'No receipts uploaded yet.' : 'No receipts match your filters.'}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {receipts.length === 0
                ? 'Upload an invoice, rent receipt, or expense photo above to keep tax proof ready.'
                : 'Try clearing the search or selecting All years.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {filtered.map((rec) => {
              const linked = rec.expenseId ? expenseLookup.get(rec.expenseId) : undefined;
              return (
                <li key={rec.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate">{rec.fileName}</p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                        {rec.taxYear} · {rec.deductibility.replace('_', ' ')} · {formatBytes(rec.fileSize)} · {formatDateShort(rec.createdAt.slice(0, 10))}
                        {rec.storageMode === 'local' ? ' · Local' : ' · Cloud'}
                      </p>
                      {(linked || rec.notes) && (
                        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {linked ? `Linked to ${linked.vendor}` : ''}
                          {linked && rec.notes ? ' · ' : ''}
                          {rec.notes || ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={previewBusy === rec.id}
                      onClick={() => handlePreview(rec)}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] cursor-pointer hover:opacity-85"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec)}
                      aria-label={`Delete ${rec.fileName}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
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

      {/* Secure Preview Modal */}
      {previewUrl && previewRecord && (
        <div className="fixed inset-0 z-50 bg-black/70 p-4 flex items-center justify-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl max-h-[90vh] bg-[var(--bg-panel)] rounded-3xl overflow-hidden flex flex-col border border-[var(--border-hairline)]">
            <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-[var(--text-primary)] truncate">{previewRecord.fileName}</p>
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl(null);
                  setPreviewRecord(null);
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                aria-label="Close receipt preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-[var(--bg-panel-subtle)] flex items-center justify-center">
              {previewRecord.mimeType === 'application/pdf' ? (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold"
                >
                  Open PDF in new tab
                </a>
              ) : (
                <img
                  src={previewUrl}
                  alt={previewRecord.fileName}
                  className="max-h-[70vh] w-auto rounded-2xl object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default ReceiptVaultView;
