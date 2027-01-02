import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CURRENCY_LIST, formatCurrency, formatDateShort } from '@/src/lib/currency';
import { calculateTaxEstimate, TAX_RULES } from '@/src/lib/taxEngine';
import {
  buildStatementRowDrafts,
  CLASSIFICATION_META,
  computeConfirmedAnalytics,
  detectStatementFileType,
  enforceTaxableGuard,
  isNonTaxableClassification,
  MAX_STATEMENT_BYTES,
  parseSpreadsheetBuffer,
  type RawSheetTable,
  type StatementClassification,
  type StatementColumnMapping,
  type StatementFileType,
} from '@/src/lib/statementParser';
import {
  confirmStatementRow,
  createBankStatementWithRows,
  deleteBankStatement,
  getStatementSignedUrl,
  loadBankStatementsData,
  requestAiCategorySuggestions,
  requestAiPdfExtraction,
  syncStatementCounts,
  updateBankStatementRow,
  type BankStatementRecord,
  type BankStatementRowRecord,
} from '@/src/lib/bankStatements';
import type {
  CountryCode,
  CurrencyCode,
  DeductibilityStatus,
  ExpenseTransaction,
  FilingStatus,
  IncomeTransaction,
} from '@/src/types';

interface BankStatementsViewProps {
  uid: string;
  countryCode: CountryCode | '';
  filingStatus: FilingStatus;
  reportingCurrency: CurrencyCode | '';
  existingIncome: IncomeTransaction[];
  existingExpenses: ExpenseTransaction[];
  onIncomeAdded: (created: IncomeTransaction) => void;
  onExpenseAdded: (created: ExpenseTransaction) => void;
  onToast: (message: string) => void;
}

type ReviewFilter = 'all' | 'pending' | 'flagged' | 'confirmed' | 'excluded';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BankStatementsView({
  uid,
  countryCode,
  filingStatus,
  reportingCurrency,
  existingIncome,
  existingExpenses,
  onIncomeAdded,
  onExpenseAdded,
  onToast,
}: BankStatementsViewProps) {
  const [statements, setStatements] = useState<BankStatementRecord[]>([]);
  const [rows, setRows] = useState<BankStatementRowRecord[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedStatementId, setSelectedStatementId] = useState<string>('all');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');

  // Upload & mapping state
  const [stmtCurrency, setStmtCurrency] = useState<CurrencyCode | ''>(reportingCurrency || '');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFileType, setPendingFileType] = useState<StatementFileType | null>(null);
  const [parsedTable, setParsedTable] = useState<RawSheetTable | null>(null);
  const [mapping, setMapping] = useState<StatementColumnMapping | null>(null);
  const [pdfAiConsent, setPdfAiConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Review & AI suggestion state
  const [promoteToLedger, setPromoteToLedger] = useState(true);
  const [catAiConsent, setCatAiConsent] = useState(false);
  const [catAiBusy, setCatAiBusy] = useState(false);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    setStmtCurrency(reportingCurrency);
  }, [reportingCurrency]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadBankStatementsData(uid)
      .then((res) => {
        if (!active) return;
        setStatements(res.statements);
        setRows(res.rows);
        setStorageReady(res.storageReady);
        if (res.statements.length > 0 && selectedStatementId === 'all') {
          setSelectedStatementId(res.statements[0].id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  const activeStatement = useMemo(
    () => statements.find((s) => s.id === selectedStatementId) || null,
    [statements, selectedStatementId]
  );

  const scopedRows = useMemo(() => {
    const base =
      selectedStatementId === 'all'
        ? rows
        : rows.filter((r) => r.statementId === selectedStatementId);
    return base;
  }, [rows, selectedStatementId]);

  const filteredRows = useMemo(() => {
    return scopedRows.filter((r) => {
      if (reviewFilter === 'pending') return r.reviewStatus === 'pending';
      if (reviewFilter === 'flagged') return r.isDuplicate || r.parseStatus === 'unreadable';
      if (reviewFilter === 'confirmed') return r.reviewStatus === 'confirmed';
      if (reviewFilter === 'excluded') return r.reviewStatus === 'excluded';
      return true;
    });
  }, [scopedRows, reviewFilter]);

  const analytics = useMemo(() => computeConfirmedAnalytics(scopedRows), [scopedRows]);

  const activeRule = countryCode ? TAX_RULES[countryCode] || null : null;
  const confirmedTaxEstimate = useMemo(() => {
    if (!countryCode || !activeRule) return null;
    return calculateTaxEstimate({
      countryCode,
      filingStatus,
      declaredIncome: analytics.taxableIncome,
      eligibleAdjustments: analytics.deductibleExpenses,
    });
  }, [countryCode, activeRule, filingStatus, analytics.taxableIncome, analytics.deductibleExpenses]);

  const existingFingerprints = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.fingerprint) set.add(r.fingerprint);
    }
    return set;
  }, [rows]);

  const resetPendingUpload = () => {
    setPendingFile(null);
    setPendingFileType(null);
    setParsedTable(null);
    setMapping(null);
    setPdfAiConsent(false);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChosen = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    setPdfAiConsent(false);
    const detected = detectStatementFileType(file.name, file.type);
    if (!detected) {
      setUploadError('Unsupported file type. Please upload a CSV, Excel (.xlsx / .xls), or PDF bank statement.');
      return;
    }
    if (file.size > MAX_STATEMENT_BYTES) {
      setUploadError('File exceeds the 5 MB limit. Try splitting older months into a smaller statement.');
      return;
    }

    setPendingFile(file);
    setPendingFileType(detected);

    if (detected === 'pdf') {
      setParsedTable(null);
      setMapping(null);
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const table = parseSpreadsheetBuffer(buffer, { isCsv: detected === 'csv' });
      setParsedTable(table);
      setMapping(table.detectedMapping);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not read this spreadsheet. Please check the file format.'
      );
      setParsedTable(null);
      setMapping(null);
    }
  };

  const handleImportSpreadsheet = async () => {
    if (!pendingFile || !pendingFileType || !parsedTable || !mapping) return;
    if (!stmtCurrency) {
      setUploadError('Please select a statement currency before importing.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const drafts = buildStatementRowDrafts({
        rawRows: parsedTable.rows,
        mapping,
        currency: stmtCurrency,
        existingFingerprints,
        existingIncome,
        existingExpenses,
      });
      if (drafts.length === 0) {
        setUploadError('No transaction rows were found with this column mapping.');
        return;
      }
      const { statement, rows: savedRows } = await createBankStatementWithRows({
        uid,
        file: pendingFile,
        fileType: pendingFileType,
        currency: stmtCurrency,
        drafts,
        aiConsent: { granted: false },
      });
      setStatements((prev) => [statement, ...prev]);
      setRows((prev) => [...savedRows, ...prev]);
      setSelectedStatementId(statement.id);
      setReviewFilter('all');
      resetPendingUpload();
      const dupes = savedRows.filter((r) => r.isDuplicate).length;
      const unreadable = savedRows.filter((r) => r.parseStatus === 'unreadable').length;
      onToast(
        `Imported ${savedRows.length} rows locally (${dupes} duplicate, ${unreadable} unreadable flagged for review).`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to import statement.');
    } finally {
      setUploading(false);
    }
  };

  const handleExtractPdfWithAi = async () => {
    if (!pendingFile || pendingFileType !== 'pdf') return;
    if (!pdfAiConsent) {
      setUploadError('Please check the consent box before sending your PDF to Google Gemini API.');
      return;
    }
    if (!stmtCurrency) {
      setUploadError('Please select a statement currency before extracting transactions.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const extracted = await requestAiPdfExtraction({
        aiConsent: true,
        file: pendingFile,
        currency: stmtCurrency,
      });
      if (extracted.length === 0) {
        setUploadError('No transactions could be extracted from this PDF. Try uploading a CSV or Excel export instead.');
        return;
      }
      const syntheticRows = extracted.map((r) => [
        r.txDate || '',
        r.description || '',
        r.moneyIn || 0,
        r.moneyOut || 0,
      ]);
      const drafts = buildStatementRowDrafts({
        rawRows: syntheticRows,
        mapping: {
          dateCol: 0,
          descriptionCol: 1,
          moneyInCol: 2,
          moneyOutCol: 3,
          amountCol: null,
        },
        currency: stmtCurrency,
        existingFingerprints,
        existingIncome,
        existingExpenses,
      });
      const { statement, rows: savedRows } = await createBankStatementWithRows({
        uid,
        file: pendingFile,
        fileType: 'pdf',
        currency: stmtCurrency,
        drafts,
        aiConsent: {
          granted: true,
          scope: 'extract_pdf',
          provider: 'Google Gemini API',
        },
      });
      setStatements((prev) => [statement, ...prev]);
      setRows((prev) => [...savedRows, ...prev]);
      setSelectedStatementId(statement.id);
      setReviewFilter('all');
      resetPendingUpload();
      onToast(`Extracted ${savedRows.length} rows from PDF. Please review every entry before confirming.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      setUploading(false);
    }
  };

  const getStatementMode = (statementId: string): 'supabase' | 'local' =>
    statements.find((s) => s.id === statementId)?.storageMode || 'local';

  const handleRowChange = async (
    row: BankStatementRowRecord,
    patch: Parameters<typeof updateBankStatementRow>[2]
  ) => {
    try {
      const updated = await updateBankStatementRow(uid, row, patch, getStatementMode(row.statementId));
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update row.');
    }
  };

  const handleConfirmSingle = async (row: BankStatementRowRecord) => {
    setConfirmBusyId(row.id);
    try {
      const result = await confirmStatementRow({
        uid,
        row,
        storageMode: getStatementMode(row.statementId),
        promoteToLedger,
      });
      const nextRows = rows.map((r) => (r.id === row.id ? result.row : r));
      setRows(nextRows);
      if (result.createdIncome) onIncomeAdded(result.createdIncome);
      if (result.createdExpense) onExpenseAdded(result.createdExpense);
      const stmt = statements.find((s) => s.id === row.statementId);
      if (stmt) {
        const updatedStmt = await syncStatementCounts(
          uid,
          stmt,
          nextRows.filter((r) => r.statementId === stmt.id)
        );
        setStatements((prev) => prev.map((s) => (s.id === stmt.id ? updatedStmt : s)));
      }
      onToast(
        result.createdIncome
          ? 'Row confirmed and added to Income ledger.'
          : result.createdExpense
            ? 'Row confirmed and added to Expenses ledger.'
            : 'Row confirmed (excluded from taxable income).'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not confirm row.');
    } finally {
      setConfirmBusyId(null);
    }
  };

  const handleBulkConfirmPending = async () => {
    const candidates = scopedRows.filter(
      (r) =>
        r.reviewStatus === 'pending' &&
        !r.isDuplicate &&
        r.parseStatus === 'ok' &&
        r.classification !== 'unclassified' &&
        r.txDate &&
        (r.moneyIn > 0 || r.moneyOut > 0)
    );
    if (candidates.length === 0) {
      onToast('Classify pending rows (excluding duplicates and unreadable rows) before bulk confirming.');
      return;
    }
    setBulkBusy(true);
    try {
      let currentRows = [...rows];
      let confirmedCount = 0;
      for (const row of candidates) {
        const result = await confirmStatementRow({
          uid,
          row,
          storageMode: getStatementMode(row.statementId),
          promoteToLedger,
        });
        currentRows = currentRows.map((r) => (r.id === row.id ? result.row : r));
        if (result.createdIncome) onIncomeAdded(result.createdIncome);
        if (result.createdExpense) onExpenseAdded(result.createdExpense);
        confirmedCount += 1;
      }
      setRows(currentRows);
      if (activeStatement) {
        const updatedStmt = await syncStatementCounts(
          uid,
          activeStatement,
          currentRows.filter((r) => r.statementId === activeStatement.id)
        );
        setStatements((prev) => prev.map((s) => (s.id === activeStatement.id ? updatedStmt : s)));
      }
      onToast(`Confirmed ${confirmedCount} reviewed ${confirmedCount === 1 ? 'row' : 'rows'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk confirmation encountered an error.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExcludeAllFlagged = async () => {
    const flagged = scopedRows.filter(
      (r) => (r.isDuplicate || r.parseStatus === 'unreadable') && r.reviewStatus !== 'excluded'
    );
    if (flagged.length === 0) {
      onToast('No active flagged rows to exclude.');
      return;
    }
    setBulkBusy(true);
    try {
      let currentRows = [...rows];
      for (const row of flagged) {
        const updated = await updateBankStatementRow(
          uid,
          row,
          { reviewStatus: 'excluded' },
          getStatementMode(row.statementId)
        );
        currentRows = currentRows.map((r) => (r.id === row.id ? updated : r));
      }
      setRows(currentRows);
      onToast(`Excluded ${flagged.length} duplicate/unreadable ${flagged.length === 1 ? 'row' : 'rows'}.`);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRunAiCategorySuggest = async () => {
    if (!catAiConsent) {
      onToast('Please tick the AI consent checkbox before requesting AI suggestions.');
      return;
    }
    const targets = scopedRows.filter(
      (r) => r.reviewStatus === 'pending' && r.parseStatus === 'ok'
    );
    if (targets.length === 0) {
      onToast('No pending readable rows need category suggestions.');
      return;
    }
    const effectiveCurrency = activeStatement?.currency || stmtCurrency;
    if (!effectiveCurrency) {
      onToast('Please select a statement currency first.');
      return;
    }
    setCatAiBusy(true);
    try {
      const suggestions = await requestAiCategorySuggestions({
        aiConsent: true,
        currency: effectiveCurrency,
        rows: targets.map((t) => ({
          id: t.id,
          description: t.description,
          moneyIn: t.moneyIn,
          moneyOut: t.moneyOut,
        })),
      });
      const map = new Map(suggestions.map((s) => [s.id, s]));
      let applied = 0;
      const updatedList: BankStatementRowRecord[] = [];
      for (const row of rows) {
        const hit = map.get(row.id);
        if (!hit) {
          updatedList.push(row);
          continue;
        }
        const safeTaxable = enforceTaxableGuard(hit.classification, hit.classification === 'taxable_income');
        const updated = await updateBankStatementRow(
          uid,
          row,
          {
            classification: hit.classification,
            isTaxableIncome: safeTaxable,
            deductibility: hit.deductibility,
            suggestedCategory: hit.category,
            category: hit.category,
            suggestionSource: 'ai_gemini',
            notes: hit.reason || row.notes,
          },
          getStatementMode(row.statementId)
        );
        updatedList.push(updated);
        applied += 1;
      }
      setRows(updatedList);
      onToast(`Applied ${applied} AI suggestions. Review and edit any row before confirming.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI category suggestion failed.');
    } finally {
      setCatAiBusy(false);
    }
  };

  const handleDownloadStatement = async (stmt: BankStatementRecord) => {
    const url = await getStatementSignedUrl(stmt);
    if (!url) {
      onToast('Cloud download is only available after running docs/BANK_STATEMENT_SQL.sql in Supabase.');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDeleteStatement = async (stmt: BankStatementRecord) => {
    try {
      await deleteBankStatement(uid, stmt);
      const nextStmts = statements.filter((s) => s.id !== stmt.id);
      setStatements(nextStmts);
      setRows((prev) => prev.filter((r) => r.statementId !== stmt.id));
      if (selectedStatementId === stmt.id) {
        setSelectedStatementId(nextStmts[0]?.id || 'all');
      }
      setDeleteConfirmId(null);
      onToast('Bank statement and its review rows deleted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete statement.');
    }
  };

  const displayCurrency = activeStatement?.currency || stmtCurrency;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Private Review &amp; Cash Flow
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
            Bank Statement Upload
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Upload CSV, Excel, or PDF statements. Review duplicates, separate loans and own transfers, and confirm rows before they affect tax estimates.
          </p>
        </div>
        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
          {statements.length} {statements.length === 1 ? 'statement' : 'statements'} saved
        </span>
      </div>

      {/* Explicit security / no-credentials notice */}
      <div className="noryva-card p-4 sm:p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[var(--text-primary)] shrink-0 mt-0.5" />
        <div className="text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
          <p className="font-bold text-[var(--text-primary)]">
            Your bank login details are never requested
          </p>
          <p>
            Never enter bank passwords, card PINs, OTPs, or BVN anywhere in Noryva. CSV and Excel files are parsed privately inside your browser—nothing is sent to any AI provider unless you explicitly opt in below. You can delete any uploaded statement at any time.
          </p>
        </div>
      </div>

      {!storageReady && !loading && (
        <div className="noryva-card p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
          <Info className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">Private cloud storage setup pending:</strong> Run{' '}
            <code className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]">
              docs/BANK_STATEMENT_SQL.sql
            </code>{' '}
            in Supabase SQL Editor to enable cross-device private file storage. Until then, uploaded statement reviews stay saved locally in this browser.
          </p>
        </div>
      )}

      {/* Upload Panel */}
      <div className="noryva-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              1. Upload a statement (CSV &amp; Excel recommended, then PDF · max 5 MB)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Accepts `.csv`, `.xlsx`, `.xls`, and `.pdf`.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            Currency
            <select
              value={stmtCurrency}
              onChange={(e) => setStmtCurrency(e.target.value as CurrencyCode | '')}
              className="h-9 px-3 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold"
            >
              <option value="">Select currency</option>
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </label>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
          className="sr-only"
          onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
        />

        {!pendingFile ? (
          <div className="border-2 border-dashed border-[var(--border-hairline)] rounded-3xl p-6 sm:p-8 text-center bg-[var(--bg-panel-subtle)]/60">
            <FileSpreadsheet className="w-8 h-8 text-[var(--text-secondary)] mx-auto mb-2.5" />
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Drop or select your bank statement file
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-md mx-auto">
              CSV &amp; Excel stay 100% local in your browser during parsing. PDF extraction requires your explicit AI consent.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Choose statement file
            </button>
          </div>
        ) : (
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                  {pendingFileType === 'pdf' ? (
                    <FileText className="w-4 h-4 text-[var(--text-primary)]" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4 text-[var(--text-primary)]" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {pendingFile.name}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {pendingFileType?.toUpperCase()} · {formatBytes(pendingFile.size)}
                    {parsedTable ? ` · ${parsedTable.rows.length} rows detected` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetPendingUpload}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel)] cursor-pointer"
                aria-label="Cancel selected file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* CSV / Excel Column Mapper */}
            {parsedTable && mapping && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Date column
                    </span>
                    <select
                      value={mapping.dateCol}
                      onChange={(e) => setMapping({ ...mapping, dateCol: Number(e.target.value) })}
                      className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                    >
                      {parsedTable.headers.map((h, i) => (
                        <option key={`d-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Description column
                    </span>
                    <select
                      value={mapping.descriptionCol}
                      onChange={(e) =>
                        setMapping({ ...mapping, descriptionCol: Number(e.target.value) })
                      }
                      className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                    >
                      {parsedTable.headers.map((h, i) => (
                        <option key={`desc-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Money In / Credit
                    </span>
                    <select
                      value={mapping.moneyInCol ?? -1}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMapping({
                          ...mapping,
                          moneyInCol: v >= 0 ? v : null,
                          amountCol: v >= 0 ? null : mapping.amountCol,
                        });
                      }}
                      className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                    >
                      <option value={-1}>Not used</option>
                      {parsedTable.headers.map((h, i) => (
                        <option key={`in-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Money Out / Debit
                    </span>
                    <select
                      value={mapping.moneyOutCol ?? -1}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMapping({
                          ...mapping,
                          moneyOutCol: v >= 0 ? v : null,
                          amountCol: v >= 0 ? null : mapping.amountCol,
                        });
                      }}
                      className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                    >
                      <option value={-1}>Not used</option>
                      {parsedTable.headers.map((h, i) => (
                        <option key={`out-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Single signed Amount
                    </span>
                    <select
                      value={mapping.amountCol ?? -1}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMapping({
                          ...mapping,
                          amountCol: v >= 0 ? v : null,
                          moneyInCol: v >= 0 ? null : mapping.moneyInCol,
                          moneyOutCol: v >= 0 ? null : mapping.moneyOutCol,
                        });
                      }}
                      className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                    >
                      <option value={-1}>Not used</option>
                      {parsedTable.headers.map((h, i) => (
                        <option key={`amt-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Preview Date</th>
                        <th className="px-3 py-2 font-semibold">Preview Description</th>
                        <th className="px-3 py-2 font-semibold text-right">Raw In / Amt</th>
                        <th className="px-3 py-2 font-semibold text-right">Raw Out</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {parsedTable.rows.slice(0, 3).map((r, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                            {String(r[mapping.dateCol] ?? '')}
                          </td>
                          <td className="px-3 py-2 max-w-xs truncate">
                            {String(r[mapping.descriptionCol] ?? '')}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {mapping.amountCol !== null
                              ? String(r[mapping.amountCol] ?? '')
                              : mapping.moneyInCol !== null
                                ? String(r[mapping.moneyInCol] ?? '')
                                : '—'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {mapping.moneyOutCol !== null
                              ? String(r[mapping.moneyOutCol] ?? '')
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleImportSpreadsheet}
                    className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 disabled:opacity-60 cursor-pointer"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {uploading ? 'Parsing locally...' : 'Parse & Review Rows'}
                  </button>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    No AI provider is called for CSV or Excel parsing.
                  </span>
                </div>
              </div>
            )}

            {/* PDF Explicit AI Consent Gate */}
            {pendingFileType === 'pdf' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
                      <p className="font-bold text-[var(--text-primary)]">
                        AI Disclosure &amp; Consent for PDF Statements
                      </p>
                      <p>
                        To read transactions from a PDF statement, Noryva sends this file to our AI provider (<strong>Google Gemini API</strong>, configured with <code>store: false</code>) strictly to extract date, description, money in, and money out. Account numbers are excluded from the output, and nothing is saved to your tax totals until you review and confirm each row. Prefer zero AI processing? Export a CSV or Excel statement from your bank instead.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdfAiConsent}
                      onChange={(e) => setPdfAiConsent(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#111418]"
                    />
                    <span>
                      I understand and consent to sending this PDF statement to Google Gemini API for transaction extraction.
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={uploading || !pdfAiConsent}
                    onClick={handleExtractPdfWithAi}
                    className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 disabled:opacity-50 cursor-pointer"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {uploading ? 'Extracting PDF rows...' : 'Extract PDF with AI'}
                  </button>
                  <button
                    type="button"
                    onClick={resetPendingUpload}
                    className="px-4 min-h-[44px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    Use CSV/Excel instead
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {uploadError && (
          <p className="text-xs font-semibold text-[var(--accent-danger)]">{uploadError}</p>
        )}
      </div>

      {/* Confirmed-Only Summary Metrics */}
      {statements.length > 0 && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Showing:</span>
              <select
                value={selectedStatementId}
                onChange={(e) => setSelectedStatementId(e.target.value)}
                aria-label="Select bank statement"
                className="h-10 px-4 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="all">All uploaded statements ({rows.length} rows)</option>
                {statements.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fileName} ({s.confirmedRows}/{s.totalRows} confirmed)
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-[var(--text-secondary)] tabular-nums">
              {analytics.confirmedCount} confirmed · {analytics.pendingCount} pending · {analytics.duplicateCount} duplicate · {analytics.unreadableCount} unreadable
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="noryva-card p-5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Confirmed Taxable Income
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                {formatCurrency(analytics.taxableIncome, displayCurrency)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Confirmed credits marked taxable only
              </p>
            </div>

            <div className="noryva-card p-5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Non-Taxable Credits Excluded
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                {formatCurrency(analytics.nonTaxableCredits, displayCurrency)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Loans, own transfers, refunds, capital &amp; gifts
              </p>
            </div>

            <div className="noryva-card p-5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Confirmed Money Out
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                {formatCurrency(analytics.totalMoneyOut, displayCurrency)}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1 tabular-nums">
                {formatCurrency(analytics.deductibleExpenses, displayCurrency)} marked deductible
              </p>
            </div>

            <div className="noryva-card p-5">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Estimated Tax (Confirmed Only)
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] mt-1 tabular-nums">
                {confirmedTaxEstimate && activeRule
                  ? formatCurrency(confirmedTaxEstimate.estimatedTax, activeRule.currency)
                  : '—'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                {activeRule
                  ? `Estimates only · ${activeRule.ruleVersion}`
                  : 'Select your country in Settings first'}
              </p>
            </div>
          </div>

          {/* Confirmed-only Cash Flow & Spending Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="noryva-card p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    Cash Flow (Confirmed Rows Only)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Taxable credits, non-taxable credits, and money out by month.
                  </p>
                </div>
                <BarChart3 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              </div>

              {analytics.monthlySeries.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-center text-xs text-[var(--text-secondary)] px-4">
                  Confirm reviewed rows below to populate your cash flow chart.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="#64748b" />
                      <YAxis tick={{ fontSize: 11 }} stroke="#64748b" width={54} />
                      <Tooltip
                        formatter={(value: unknown) =>
                          formatCurrency(Number(value) || 0, displayCurrency)
                        }
                      />
                      <Bar dataKey="taxableIncome" name="Taxable Income" fill="#84cc16" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="nonTaxableCredits" name="Non-Taxable Credits" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="moneyOut" name="Money Out" fill="#ef4444" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="noryva-card p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    Spending by Category (Confirmed Only)
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Top confirmed debit categories. Unconfirmed rows are excluded.
                  </p>
                </div>
              </div>

              {analytics.spendingByCategory.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-center text-xs text-[var(--text-secondary)] px-4">
                  Confirm debit rows below to see spending by category.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.spendingByCategory} layout="vertical" margin={{ left: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                      <XAxis type="number" tick={{ fontSize: 11 }} stroke="#64748b" />
                      <YAxis
                        type="category"
                        dataKey="category"
                        tick={{ fontSize: 11 }}
                        stroke="#64748b"
                        width={110}
                      />
                      <Tooltip
                        formatter={(value: unknown) =>
                          formatCurrency(Number(value) || 0, displayCurrency)
                        }
                      />
                      <Bar dataKey="amount" name="Confirmed Spend" fill="#0D1326" radius={[0, 8, 8, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Review & Edit Table */}
          <div className="noryva-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  2. Review &amp; Correct Transactions Before Saving
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Not every credit is taxable income. Mark loans, own transfers, refunds, and capital accurately.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoteToLedger}
                  onChange={(e) => setPromoteToLedger(e.target.checked)}
                  className="w-4 h-4 accent-[#111418]"
                />
                Also add confirmed income &amp; business expenses to main ledger
              </label>
            </div>

            {/* Optional AI Category Suggestion Bar (explicit opt-in) */}
            <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={catAiConsent}
                  onChange={(e) => setCatAiConsent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418] shrink-0"
                />
                <span>
                  <strong className="text-[var(--text-primary)]">Optional AI suggestions:</strong>{' '}
                  I consent to sending redacted row descriptions (long account/card/BVN digits masked) and amounts to Google Gemini API (<code>store: false</code>) to suggest categories.
                </span>
              </label>
              <button
                type="button"
                disabled={!catAiConsent || catAiBusy}
                onClick={handleRunAiCategorySuggest}
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs font-bold text-[var(--text-primary)] disabled:opacity-50 cursor-pointer shrink-0"
              >
                {catAiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {catAiBusy ? 'Suggesting...' : 'Suggest categories with AI'}
              </button>
            </div>

            {/* Filter & Bulk Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `All (${scopedRows.length})`],
                    ['pending', `Pending (${analytics.pendingCount})`],
                    ['flagged', `Flagged (${scopedRows.filter((r) => r.isDuplicate || r.parseStatus === 'unreadable').length})`],
                    ['confirmed', `Confirmed (${analytics.confirmedCount})`],
                    ['excluded', `Excluded (${analytics.excludedCount})`],
                  ] as Array<[ReviewFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReviewFilter(key)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                      reviewFilter === key
                        ? 'bg-[#0D1326] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                        : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleExcludeAllFlagged}
                  className="px-3.5 min-h-[38px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-panel-subtle)]"
                >
                  Exclude flagged
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleBulkConfirmPending}
                  className="px-4 min-h-[38px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer disabled:opacity-60"
                >
                  Confirm classified pending
                </button>
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                No rows match this filter.
              </p>
            ) : (
              <div className="overflow-x-auto -mx-5 sm:mx-0 px-5 sm:px-0">
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="py-2.5 pr-3 font-semibold">Date</th>
                      <th className="py-2.5 pr-3 font-semibold">Description &amp; Flags</th>
                      <th className="py-2.5 pr-3 font-semibold text-right">Money In</th>
                      <th className="py-2.5 pr-3 font-semibold text-right">Money Out</th>
                      <th className="py-2.5 pr-3 font-semibold">Classification</th>
                      <th className="py-2.5 pr-3 font-semibold">Category</th>
                      <th className="py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredRows.map((row) => {
                      const isLocked = row.reviewStatus === 'confirmed';
                      const nonTaxable = isNonTaxableClassification(row.classification);
                      return (
                        <tr
                          key={row.id}
                          className={
                            row.reviewStatus === 'excluded'
                              ? 'opacity-60'
                              : row.parseStatus === 'unreadable'
                                ? 'bg-amber-500/5'
                                : ''
                          }
                        >
                          <td className="py-3 pr-3 align-top whitespace-nowrap">
                            <input
                              type="date"
                              disabled={isLocked}
                              value={row.txDate || ''}
                              onChange={(e) =>
                                handleRowChange(row, {
                                  txDate: e.target.value || null,
                                  parseStatus: e.target.value ? 'ok' : 'unreadable',
                                })
                              }
                              className="h-9 px-2 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs tabular-nums"
                            />
                          </td>

                          <td className="py-3 pr-3 align-top max-w-[260px]">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={row.description}
                              onChange={(e) =>
                                handleRowChange(row, { description: e.target.value })
                              }
                              className="w-full h-9 px-2.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)]"
                            />
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {row.parseStatus === 'unreadable' && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  <AlertTriangle className="w-3 h-3" />
                                  Unreadable: {row.parseIssue || 'Check date/amount'}
                                </span>
                              )}
                              {row.isDuplicate && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  <AlertTriangle className="w-3 h-3" />
                                  Possible duplicate: {row.duplicateReason}
                                </span>
                              )}
                              {row.suggestionSource === 'ai_gemini' && (
                                <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                  AI-suggested
                                </span>
                              )}
                              {nonTaxable && row.moneyIn > 0 && (
                                <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                  Excluded from taxable income
                                </span>
                              )}
                              {row.linkedTransactionId && (
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  Saved to ledger
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 pr-3 align-top text-right tabular-nums whitespace-nowrap">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={isLocked}
                              value={row.moneyIn || ''}
                              placeholder="0"
                              onChange={(e) =>
                                handleRowChange(row, { moneyIn: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-24 h-9 px-2 text-right rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-semibold tabular-nums"
                            />
                          </td>

                          <td className="py-3 pr-3 align-top text-right tabular-nums whitespace-nowrap">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={isLocked}
                              value={row.moneyOut || ''}
                              placeholder="0"
                              onChange={(e) =>
                                handleRowChange(row, { moneyOut: Math.max(0, Number(e.target.value) || 0) })
                              }
                              className="w-24 h-9 px-2 text-right rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-semibold tabular-nums"
                            />
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <select
                              disabled={isLocked}
                              value={row.classification}
                              onChange={(e) => {
                                const cls = e.target.value as StatementClassification;
                                handleRowChange(row, {
                                  classification: cls,
                                  isTaxableIncome: enforceTaxableGuard(cls, cls === 'taxable_income'),
                                  deductibility:
                                    cls === 'business_expense'
                                      ? row.deductibility === 'non_deductible'
                                        ? 'unreviewed'
                                        : row.deductibility
                                      : 'non_deductible',
                                });
                              }}
                              className="h-9 px-2.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)]"
                            >
                              {Object.entries(CLASSIFICATION_META).map(([key, meta]) => (
                                <option key={key} value={key}>
                                  {meta.label}
                                </option>
                              ))}
                            </select>
                            {row.classification === 'business_expense' && (
                              <select
                                disabled={isLocked}
                                value={row.deductibility}
                                onChange={(e) =>
                                  handleRowChange(row, {
                                    deductibility: e.target.value as DeductibilityStatus,
                                  })
                                }
                                className="mt-1.5 block w-full h-8 px-2 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]"
                              >
                                <option value="deductible">Deductible</option>
                                <option value="unreviewed">Unreviewed</option>
                                <option value="non_deductible">Non-deductible</option>
                              </select>
                            )}
                          </td>

                          <td className="py-3 pr-3 align-top">
                            <input
                              type="text"
                              disabled={isLocked}
                              value={row.category}
                              onChange={(e) => handleRowChange(row, { category: e.target.value })}
                              className="w-36 h-9 px-2.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]"
                            />
                          </td>

                          <td className="py-3 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {row.reviewStatus === 'confirmed' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRowChange(row, { reviewStatus: 'pending' })}
                                  className="px-3 min-h-[34px] rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Confirmed
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={confirmBusyId === row.id}
                                    onClick={() => handleConfirmSingle(row)}
                                    className="px-3 min-h-[34px] rounded-full bg-[#CCFF33] text-[#111418] text-[11px] font-bold hover:brightness-95 cursor-pointer"
                                  >
                                    {confirmBusyId === row.id ? '...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRowChange(row, {
                                        reviewStatus:
                                          row.reviewStatus === 'excluded' ? 'pending' : 'excluded',
                                      })
                                    }
                                    className="px-2.5 min-h-[34px] rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] text-[11px] font-semibold cursor-pointer hover:text-[var(--text-primary)]"
                                  >
                                    {row.reviewStatus === 'excluded' ? 'Restore' : 'Exclude'}
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Private Statements List with Download & Delete */}
          <div className="noryva-card p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Uploaded Statement Files (Private)
            </h2>
            <ul className="divide-y divide-[var(--border-hairline)]">
              {statements.map((stmt) => (
                <li
                  key={stmt.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {stmt.fileName}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                      {stmt.fileType.toUpperCase()} · {formatBytes(stmt.fileSize)} · {stmt.confirmedRows}/{stmt.totalRows} confirmed · {formatDateShort(stmt.createdAt.slice(0, 10))} ·{' '}
                      {stmt.aiConsentGranted ? 'AI consented' : 'Local only (no AI)'} ·{' '}
                      {stmt.storageMode === 'supabase' ? 'Cloud private' : 'Browser local'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {stmt.storageMode === 'supabase' && (
                      <button
                        type="button"
                        onClick={() => handleDownloadStatement(stmt)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-full bg-[var(--bg-panel-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    )}
                    {deleteConfirmId === stmt.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteStatement(stmt)}
                          className="px-3 min-h-[36px] rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="px-2.5 min-h-[36px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(stmt.id)}
                        aria-label={`Delete ${stmt.fileName}`}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default BankStatementsView;
