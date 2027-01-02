import { isSupabaseConfigured, supabase, addIncomeDoc, addExpenseDoc } from '@/src/lib/supabase';
import {
  enforceTaxableGuard,
  MAX_STATEMENT_BYTES,
  redactSensitiveDigits,
  type ParsedStatementRowDraft,
  type StatementClassification,
  type StatementFileType,
  type StatementParseStatus,
  type StatementReviewStatus,
  type StatementSuggestionSource,
} from '@/src/lib/statementParser';
import type { CurrencyCode, DeductibilityStatus, ExpenseTransaction, IncomeTransaction } from '@/src/types';

export const BANK_STATEMENTS_BUCKET = 'bank-statements';

export interface BankStatementRecord {
  id: string;
  userId: string;
  fileName: string;
  fileType: StatementFileType;
  mimeType: string;
  fileSize: number;
  storagePath?: string;
  currency: CurrencyCode;
  totalRows: number;
  flaggedDuplicateRows: number;
  unreadableRows: number;
  confirmedRows: number;
  status: 'parsing' | 'reviewing' | 'completed' | 'error';
  aiConsentGranted: boolean;
  aiConsentScope?: 'suggest_categories' | 'extract_pdf' | 'both' | null;
  aiConsentAt?: string | null;
  aiProvider?: string | null;
  storageMode: 'supabase' | 'local';
  createdAt: string;
  updatedAt: string;
}

export interface BankStatementRowRecord {
  id: string;
  statementId: string;
  userId: string;
  rowIndex: number;
  txDate: string | null;
  description: string;
  rawExcerpt?: string;
  moneyIn: number;
  moneyOut: number;
  currency: CurrencyCode;
  fingerprint: string | null;
  parseStatus: StatementParseStatus;
  parseIssue: string | null;
  isDuplicate: boolean;
  duplicateReason: string | null;
  classification: StatementClassification;
  isTaxableIncome: boolean;
  deductibility: DeductibilityStatus;
  suggestedCategory: string | null;
  suggestionSource: StatementSuggestionSource;
  category: string;
  notes: string;
  reviewStatus: StatementReviewStatus;
  linkedTransactionTable?: 'income_transactions' | 'expense_transactions' | null;
  linkedTransactionId?: string | null;
  confirmedAt?: string | null;
}

function localStatementsKey(uid: string): string {
  return `noryva-bank-statements-v1:${uid}`;
}

function localRowsKey(uid: string): string {
  return `noryva-bank-statement-rows-v1:${uid}`;
}

function readLocalStatements(uid: string): BankStatementRecord[] {
  try {
    const raw = window.localStorage.getItem(localStatementsKey(uid));
    return raw ? (JSON.parse(raw) as BankStatementRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStatements(uid: string, list: BankStatementRecord[]): void {
  try {
    window.localStorage.setItem(localStatementsKey(uid), JSON.stringify(list.slice(0, 30)));
  } catch {
    // Ignore quota errors
  }
}

function readLocalRows(uid: string): BankStatementRowRecord[] {
  try {
    const raw = window.localStorage.getItem(localRowsKey(uid));
    return raw ? (JSON.parse(raw) as BankStatementRowRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRows(uid: string, list: BankStatementRowRecord[]): void {
  try {
    window.localStorage.setItem(localRowsKey(uid), JSON.stringify(list.slice(0, 1500)));
  } catch {
    // Ignore quota errors
  }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `st-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapStatementRow(r: Record<string, unknown>): BankStatementRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    fileName: String(r.file_name),
    fileType: r.file_type as StatementFileType,
    mimeType: String(r.mime_type || 'application/octet-stream'),
    fileSize: Number(r.file_size) || 0,
    storagePath: r.storage_path ? String(r.storage_path) : undefined,
    currency: (r.currency as CurrencyCode) || ('' as CurrencyCode),
    totalRows: Number(r.total_rows) || 0,
    flaggedDuplicateRows: Number(r.flagged_duplicate_rows) || 0,
    unreadableRows: Number(r.unreadable_rows) || 0,
    confirmedRows: Number(r.confirmed_rows) || 0,
    status: (r.status as BankStatementRecord['status']) || 'reviewing',
    aiConsentGranted: Boolean(r.ai_consent_granted),
    aiConsentScope: (r.ai_consent_scope as BankStatementRecord['aiConsentScope']) || null,
    aiConsentAt: r.ai_consent_at ? String(r.ai_consent_at) : null,
    aiProvider: r.ai_provider ? String(r.ai_provider) : null,
    storageMode: 'supabase',
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapStagingRow(r: Record<string, unknown>): BankStatementRowRecord {
  const classification = (r.classification as StatementClassification) || 'unclassified';
  return {
    id: String(r.id),
    statementId: String(r.statement_id),
    userId: String(r.user_id),
    rowIndex: Number(r.row_index) || 0,
    txDate: r.tx_date ? String(r.tx_date) : null,
    description: String(r.description || ''),
    rawExcerpt: r.raw_excerpt ? String(r.raw_excerpt) : undefined,
    moneyIn: Number(r.money_in) || 0,
    moneyOut: Number(r.money_out) || 0,
    currency: (r.currency as CurrencyCode) || ('' as CurrencyCode),
    fingerprint: r.fingerprint ? String(r.fingerprint) : null,
    parseStatus: r.parse_status === 'unreadable' ? 'unreadable' : 'ok',
    parseIssue: r.parse_issue ? String(r.parse_issue) : null,
    isDuplicate: Boolean(r.is_duplicate),
    duplicateReason: r.duplicate_reason ? String(r.duplicate_reason) : null,
    classification,
    isTaxableIncome: enforceTaxableGuard(classification, Boolean(r.is_taxable_income)),
    deductibility: (r.deductibility as DeductibilityStatus) || 'unreviewed',
    suggestedCategory: r.suggested_category ? String(r.suggested_category) : null,
    suggestionSource: (r.suggestion_source as StatementSuggestionSource) || 'none',
    category: String(r.category || 'Uncategorized'),
    notes: r.notes ? String(r.notes) : '',
    reviewStatus: (r.review_status as StatementReviewStatus) || 'pending',
    linkedTransactionTable:
      r.linked_transaction_table === 'income_transactions' ||
      r.linked_transaction_table === 'expense_transactions'
        ? r.linked_transaction_table
        : null,
    linkedTransactionId: r.linked_transaction_id ? String(r.linked_transaction_id) : null,
    confirmedAt: r.confirmed_at ? String(r.confirmed_at) : null,
  };
}

export async function loadBankStatementsData(uid: string): Promise<{
  statements: BankStatementRecord[];
  rows: BankStatementRowRecord[];
  storageReady: boolean;
}> {
  const localStmts = readLocalStatements(uid);
  const localRows = readLocalRows(uid);
  if (!isSupabaseConfigured) {
    return { statements: localStmts, rows: localRows, storageReady: false };
  }

  try {
    const [stmtRes, rowRes] = await Promise.all([
      supabase
        .from('bank_statements')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('bank_statement_rows')
        .select('*')
        .eq('user_id', uid)
        .order('row_index', { ascending: true })
        .limit(2000),
    ]);

    if (stmtRes.error || rowRes.error) {
      return { statements: localStmts, rows: localRows, storageReady: false };
    }

    const cloudStmts = (stmtRes.data || []).map((r) => mapStatementRow(r as Record<string, unknown>));
    const cloudRows = (rowRes.data || []).map((r) => mapStagingRow(r as Record<string, unknown>));

    const mergedStmts = [
      ...cloudStmts,
      ...localStmts.filter((ls) => !cloudStmts.some((cs) => cs.id === ls.id)),
    ];
    const mergedRows = [
      ...cloudRows,
      ...localRows.filter((lr) => !cloudRows.some((cr) => cr.id === lr.id)),
    ];
    return { statements: mergedStmts, rows: mergedRows, storageReady: true };
  } catch {
    return { statements: localStmts, rows: localRows, storageReady: false };
  }
}

export async function createBankStatementWithRows(params: {
  uid: string;
  file: File;
  fileType: StatementFileType;
  currency: CurrencyCode;
  drafts: ParsedStatementRowDraft[];
  aiConsent?: {
    granted: boolean;
    scope?: 'suggest_categories' | 'extract_pdf' | 'both';
    provider?: string;
  };
}): Promise<{ statement: BankStatementRecord; rows: BankStatementRowRecord[] }> {
  const { uid, file, fileType, currency, drafts, aiConsent } = params;
  if (file.size > MAX_STATEMENT_BYTES) {
    throw new Error('File is too large. Please upload a statement under 5 MB.');
  }

  const statementId = makeUuid();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
  const nowIso = new Date().toISOString();
  const duplicateCount = drafts.filter((d) => d.isDuplicate).length;
  const unreadableCount = drafts.filter((d) => d.parseStatus === 'unreadable').length;

  if (isSupabaseConfigured) {
    const storagePath = `${uid}/${statementId}-${safeName}`;
    try {
      const contentType =
        file.type ||
        (fileType === 'csv'
          ? 'text/csv'
          : fileType === 'pdf'
            ? 'application/pdf'
            : fileType === 'xls'
              ? 'application/vnd.ms-excel'
              : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      const { error: uploadErr } = await supabase.storage
        .from(BANK_STATEMENTS_BUCKET)
        .upload(storagePath, file, { contentType, upsert: false });

      if (!uploadErr) {
        const { data: stmtData, error: stmtErr } = await supabase
          .from('bank_statements')
          .insert({
            id: statementId,
            user_id: uid,
            file_name: safeName,
            file_type: fileType,
            mime_type: contentType,
            file_size: file.size,
            storage_path: storagePath,
            currency,
            total_rows: drafts.length,
            flagged_duplicate_rows: duplicateCount,
            unreadable_rows: unreadableCount,
            confirmed_rows: 0,
            status: 'reviewing',
            ai_consent_granted: Boolean(aiConsent?.granted),
            ai_consent_scope: aiConsent?.granted ? aiConsent.scope || null : null,
            ai_consent_at: aiConsent?.granted ? nowIso : null,
            ai_provider: aiConsent?.granted ? aiConsent.provider || 'Google Gemini API' : null,
          })
          .select('*')
          .single();

        if (!stmtErr && stmtData) {
          const insertPayload = drafts.map((d) => ({
            statement_id: statementId,
            user_id: uid,
            row_index: d.rowIndex,
            tx_date: d.txDate,
            description: d.description.slice(0, 500),
            raw_excerpt: d.rawExcerpt.slice(0, 600),
            money_in: d.moneyIn,
            money_out: d.moneyOut,
            currency: d.currency,
            fingerprint: d.fingerprint,
            parse_status: d.parseStatus,
            parse_issue: d.parseIssue ? d.parseIssue.slice(0, 240) : null,
            is_duplicate: d.isDuplicate,
            duplicate_reason: d.duplicateReason ? d.duplicateReason.slice(0, 200) : null,
            classification: d.classification,
            is_taxable_income: enforceTaxableGuard(d.classification, d.isTaxableIncome),
            deductibility: d.deductibility,
            suggested_category: d.suggestedCategory ? d.suggestedCategory.slice(0, 64) : null,
            suggestion_source: d.suggestionSource,
            category: (d.category || 'Uncategorized').slice(0, 64),
            notes: d.notes ? d.notes.slice(0, 500) : null,
            review_status: d.reviewStatus,
          }));

          const insertedRows: BankStatementRowRecord[] = [];
          const chunkSize = 100;
          for (let i = 0; i < insertPayload.length; i += chunkSize) {
            const chunk = insertPayload.slice(i, i + chunkSize);
            const { data: rData, error: rErr } = await supabase
              .from('bank_statement_rows')
              .insert(chunk)
              .select('*');
            if (rErr) {
              throw new Error(rErr.message);
            }
            for (const row of rData || []) {
              insertedRows.push(mapStagingRow(row as Record<string, unknown>));
            }
          }

          return {
            statement: mapStatementRow(stmtData as Record<string, unknown>),
            rows: insertedRows,
          };
        }

        // Roll back orphaned file if metadata insert fails
        await supabase.storage.from(BANK_STATEMENTS_BUCKET).remove([storagePath]).catch(() => undefined);
      }
    } catch {
      // Fall back gracefully when bank-statements SQL isn't run yet
    }
  }

  // Local fallback so the feature works smoothly before SQL migration is run
  const localStmt: BankStatementRecord = {
    id: statementId,
    userId: uid,
    fileName: safeName,
    fileType,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    currency,
    totalRows: drafts.length,
    flaggedDuplicateRows: duplicateCount,
    unreadableRows: unreadableCount,
    confirmedRows: 0,
    status: 'reviewing',
    aiConsentGranted: Boolean(aiConsent?.granted),
    aiConsentScope: aiConsent?.granted ? aiConsent.scope || null : null,
    aiConsentAt: aiConsent?.granted ? nowIso : null,
    aiProvider: aiConsent?.granted ? aiConsent.provider || 'Google Gemini API' : null,
    storageMode: 'local',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const localRows: BankStatementRowRecord[] = drafts.map((d) => ({
    id: makeUuid(),
    statementId,
    userId: uid,
    rowIndex: d.rowIndex,
    txDate: d.txDate,
    description: d.description,
    rawExcerpt: d.rawExcerpt,
    moneyIn: d.moneyIn,
    moneyOut: d.moneyOut,
    currency: d.currency,
    fingerprint: d.fingerprint,
    parseStatus: d.parseStatus,
    parseIssue: d.parseIssue,
    isDuplicate: d.isDuplicate,
    duplicateReason: d.duplicateReason,
    classification: d.classification,
    isTaxableIncome: enforceTaxableGuard(d.classification, d.isTaxableIncome),
    deductibility: d.deductibility,
    suggestedCategory: d.suggestedCategory,
    suggestionSource: d.suggestionSource,
    category: d.category || 'Uncategorized',
    notes: d.notes || '',
    reviewStatus: d.reviewStatus,
    linkedTransactionTable: null,
    linkedTransactionId: null,
    confirmedAt: null,
  }));

  writeLocalStatements(uid, [localStmt, ...readLocalStatements(uid)]);
  writeLocalRows(uid, [...localRows, ...readLocalRows(uid)]);
  return { statement: localStmt, rows: localRows };
}

export async function updateBankStatementRow(
  uid: string,
  row: BankStatementRowRecord,
  patch: Partial<
    Pick<
      BankStatementRowRecord,
      | 'txDate'
      | 'description'
      | 'moneyIn'
      | 'moneyOut'
      | 'classification'
      | 'isTaxableIncome'
      | 'deductibility'
      | 'category'
      | 'notes'
      | 'reviewStatus'
      | 'parseStatus'
      | 'parseIssue'
      | 'suggestedCategory'
      | 'suggestionSource'
    >
  >,
  storageMode: 'supabase' | 'local'
): Promise<BankStatementRowRecord> {
  const nextClassification = patch.classification ?? row.classification;
  const nextTaxable = enforceTaxableGuard(
    nextClassification,
    patch.isTaxableIncome ?? row.isTaxableIncome
  );
  const next: BankStatementRowRecord = {
    ...row,
    ...patch,
    classification: nextClassification,
    isTaxableIncome: nextTaxable,
  };

  if (storageMode === 'supabase' && isSupabaseConfigured) {
    const dbPatch: Record<string, unknown> = {
      classification: next.classification,
      is_taxable_income: next.isTaxableIncome,
      deductibility: next.deductibility,
      category: (next.category || 'Uncategorized').slice(0, 64),
      notes: next.notes ? next.notes.slice(0, 500) : null,
      review_status: next.reviewStatus,
      tx_date: next.txDate,
      description: next.description.slice(0, 500),
      money_in: next.moneyIn,
      money_out: next.moneyOut,
      parse_status: next.parseStatus,
      parse_issue: next.parseIssue,
      suggested_category: next.suggestedCategory,
      suggestion_source: next.suggestionSource,
    };
    const { error } = await supabase
      .from('bank_statement_rows')
      .update(dbPatch)
      .eq('id', row.id)
      .eq('user_id', uid);
    if (error) throw new Error(error.message);
  } else {
    const existing = readLocalRows(uid);
    writeLocalRows(
      uid,
      existing.map((r) => (r.id === row.id ? next : r))
    );
  }

  return next;
}

/**
 * Confirms a reviewed row and optionally promotes it into the main Noryva ledger
 * (income_transactions for taxable_income, expense_transactions for business_expense).
 * Idempotent via linkedTransactionId so double-clicking never duplicates ledger rows.
 */
export async function confirmStatementRow(params: {
  uid: string;
  row: BankStatementRowRecord;
  storageMode: 'supabase' | 'local';
  promoteToLedger: boolean;
}): Promise<{
  row: BankStatementRowRecord;
  createdIncome?: IncomeTransaction;
  createdExpense?: ExpenseTransaction;
}> {
  const { uid, row, storageMode, promoteToLedger } = params;
  if (!row.txDate) {
    throw new Error('Please set a valid date before confirming this row.');
  }
  if (row.moneyIn <= 0 && row.moneyOut <= 0) {
    throw new Error('Please enter a positive Money In or Money Out amount before confirming.');
  }

  const safeTaxable = enforceTaxableGuard(row.classification, row.isTaxableIncome);
  let linkedTable = row.linkedTransactionTable || null;
  let linkedId = row.linkedTransactionId || null;
  let createdIncome: IncomeTransaction | undefined;
  let createdExpense: ExpenseTransaction | undefined;

  if (promoteToLedger && !linkedId) {
    if (row.moneyIn > 0 && safeTaxable && row.classification === 'taxable_income') {
      createdIncome = await addIncomeDoc(uid, {
        amount: row.moneyIn,
        currency: row.currency,
        date: row.txDate,
        source: row.description.slice(0, 140) || 'Bank Statement Credit',
        category: row.category || 'Client Services',
        paymentMethod: 'Bank Transfer',
        status: 'verified',
        notes: row.notes ? `${row.notes} (From bank statement)` : 'Confirmed from bank statement upload.',
      });
      linkedTable = 'income_transactions';
      linkedId = createdIncome.id;
    } else if (row.moneyOut > 0 && row.classification === 'business_expense') {
      createdExpense = await addExpenseDoc(uid, {
        amount: row.moneyOut,
        currency: row.currency,
        date: row.txDate,
        vendor: row.description.slice(0, 140) || 'Bank Statement Debit',
        category: row.category || 'Operating Expenses',
        paymentMethod: 'Bank Transfer',
        deductibility: row.deductibility,
        status: 'verified',
        notes: row.notes ? `${row.notes} (From bank statement)` : 'Confirmed from bank statement upload.',
      });
      linkedTable = 'expense_transactions';
      linkedId = createdExpense.id;
    }
  }

  const nowIso = new Date().toISOString();
  const nextRow: BankStatementRowRecord = {
    ...row,
    parseStatus: 'ok',
    parseIssue: null,
    isTaxableIncome: safeTaxable,
    reviewStatus: 'confirmed',
    linkedTransactionTable: linkedTable,
    linkedTransactionId: linkedId,
    confirmedAt: nowIso,
  };

  if (storageMode === 'supabase' && isSupabaseConfigured) {
    const { error } = await supabase
      .from('bank_statement_rows')
      .update({
        tx_date: nextRow.txDate,
        description: nextRow.description.slice(0, 500),
        money_in: nextRow.moneyIn,
        money_out: nextRow.moneyOut,
        parse_status: 'ok',
        parse_issue: null,
        classification: nextRow.classification,
        is_taxable_income: nextRow.isTaxableIncome,
        deductibility: nextRow.deductibility,
        category: (nextRow.category || 'Uncategorized').slice(0, 64),
        notes: nextRow.notes ? nextRow.notes.slice(0, 500) : null,
        review_status: 'confirmed',
        linked_transaction_table: linkedTable,
        linked_transaction_id: linkedId,
        confirmed_at: nowIso,
      })
      .eq('id', row.id)
      .eq('user_id', uid);
    if (error) throw new Error(error.message);
  } else {
    const existing = readLocalRows(uid);
    writeLocalRows(
      uid,
      existing.map((r) => (r.id === row.id ? nextRow : r))
    );
  }

  return { row: nextRow, createdIncome, createdExpense };
}

export async function syncStatementCounts(
  uid: string,
  statement: BankStatementRecord,
  statementRows: BankStatementRowRecord[]
): Promise<BankStatementRecord> {
  const confirmedRows = statementRows.filter((r) => r.reviewStatus === 'confirmed').length;
  const pendingRows = statementRows.filter((r) => r.reviewStatus === 'pending').length;
  const status: BankStatementRecord['status'] =
    statementRows.length > 0 && pendingRows === 0 ? 'completed' : 'reviewing';
  const next: BankStatementRecord = {
    ...statement,
    confirmedRows,
    status,
    updatedAt: new Date().toISOString(),
  };

  if (statement.storageMode === 'supabase' && isSupabaseConfigured) {
    await supabase
      .from('bank_statements')
      .update({ confirmed_rows: confirmedRows, status })
      .eq('id', statement.id)
      .eq('user_id', uid);
  } else {
    writeLocalStatements(
      uid,
      readLocalStatements(uid).map((s) => (s.id === statement.id ? next : s))
    );
  }
  return next;
}

export async function getStatementSignedUrl(statement: BankStatementRecord): Promise<string | null> {
  if (statement.storageMode !== 'supabase' || !statement.storagePath || !isSupabaseConfigured) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from(BANK_STATEMENTS_BUCKET)
    .createSignedUrl(statement.storagePath, 120);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteBankStatement(uid: string, statement: BankStatementRecord): Promise<void> {
  if (statement.storageMode === 'supabase' && isSupabaseConfigured) {
    if (statement.storagePath) {
      await supabase.storage
        .from(BANK_STATEMENTS_BUCKET)
        .remove([statement.storagePath])
        .catch(() => undefined);
    }
    const { error } = await supabase
      .from('bank_statements')
      .delete()
      .eq('id', statement.id)
      .eq('user_id', uid);
    if (error) throw new Error(error.message);
  }
  writeLocalStatements(
    uid,
    readLocalStatements(uid).filter((s) => s.id !== statement.id)
  );
  writeLocalRows(
    uid,
    readLocalRows(uid).filter((r) => r.statementId !== statement.id)
  );
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) {
    headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  return headers;
}

export interface AiCategorySuggestionItem {
  id: string;
  classification: StatementClassification;
  category: string;
  deductibility: DeductibilityStatus;
  reason?: string;
}

export async function requestAiCategorySuggestions(params: {
  aiConsent: boolean;
  currency: CurrencyCode;
  rows: Array<{ id: string; description: string; moneyIn: number; moneyOut: number }>;
}): Promise<AiCategorySuggestionItem[]> {
  if (!params.aiConsent) {
    throw new Error('Explicit AI consent is required before sending statement descriptions.');
  }
  const redactedRows = params.rows.slice(0, 60).map((r) => ({
    id: r.id,
    description: redactSensitiveDigits(r.description).slice(0, 200),
    moneyIn: r.moneyIn,
    moneyOut: r.moneyOut,
  }));
  const headers = await getBearerHeaders();
  const res = await fetch('/api/statements/suggest-categories', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      aiConsent: true,
      currency: params.currency,
      rows: redactedRows,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not get AI category suggestions right now.');
  }
  return Array.isArray(data.suggestions) ? (data.suggestions as AiCategorySuggestionItem[]) : [];
}

export async function requestAiPdfExtraction(params: {
  aiConsent: boolean;
  file: File;
  currency: CurrencyCode;
}): Promise<
  Array<{
    txDate: string | null;
    description: string;
    moneyIn: number;
    moneyOut: number;
  }>
> {
  if (!params.aiConsent) {
    throw new Error('Explicit AI consent is required before sending a PDF statement to Google Gemini API.');
  }
  if (params.file.size > MAX_STATEMENT_BYTES) {
    throw new Error('PDF file exceeds the 5 MB limit.');
  }
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read PDF file.'));
    reader.readAsDataURL(params.file);
  });

  const headers = await getBearerHeaders();
  const res = await fetch('/api/statements/extract-pdf', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      aiConsent: true,
      fileName: params.file.name,
      mimeType: params.file.type || 'application/pdf',
      currency: params.currency,
      fileBase64: base64,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not extract transactions from this PDF.');
  }
  return Array.isArray(data.rows) ? data.rows : [];
}
