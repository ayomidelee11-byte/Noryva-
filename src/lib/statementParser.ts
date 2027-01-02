import * as XLSX from 'xlsx';
import type { CurrencyCode, DeductibilityStatus, ExpenseTransaction, IncomeTransaction } from '@/src/types';

export type StatementFileType = 'csv' | 'xlsx' | 'xls' | 'pdf';

export type StatementClassification =
  | 'taxable_income'
  | 'own_transfer'
  | 'loan'
  | 'refund'
  | 'capital'
  | 'personal_gift'
  | 'business_expense'
  | 'personal_expense'
  | 'loan_repayment'
  | 'tax_payment'
  | 'unclassified';

export type StatementReviewStatus = 'pending' | 'confirmed' | 'excluded';
export type StatementParseStatus = 'ok' | 'unreadable';
export type StatementSuggestionSource = 'none' | 'local_rule' | 'ai_gemini';

export const NON_TAXABLE_CREDIT_CLASSIFICATIONS: ReadonlySet<StatementClassification> = new Set([
  'own_transfer',
  'loan',
  'refund',
  'capital',
  'personal_gift',
]);

export const CLASSIFICATION_META: Record<
  StatementClassification,
  { label: string; shortNote: string; side: 'credit' | 'debit' | 'both' }
> = {
  taxable_income: {
    label: 'Taxable Income',
    shortNote: 'Included in taxable income once confirmed.',
    side: 'credit',
  },
  own_transfer: {
    label: 'Own Account Transfer',
    shortNote: 'Excluded from taxable income (moving your own funds).',
    side: 'both',
  },
  loan: {
    label: 'Loan / Borrowing',
    shortNote: 'Excluded from taxable income (repayable funds).',
    side: 'credit',
  },
  refund: {
    label: 'Refund / Reversal',
    shortNote: 'Excluded from taxable income (returned payment).',
    side: 'credit',
  },
  capital: {
    label: 'Capital Injection',
    shortNote: 'Excluded from taxable income (owner funding).',
    side: 'credit',
  },
  personal_gift: {
    label: 'Personal Gift / Support',
    shortNote: 'Excluded from taxable income (non-business receipt).',
    side: 'credit',
  },
  business_expense: {
    label: 'Business Expense',
    shortNote: 'Can be marked deductible once reviewed.',
    side: 'debit',
  },
  personal_expense: {
    label: 'Personal Expense',
    shortNote: 'Tracked for cash flow, marked non-deductible.',
    side: 'debit',
  },
  loan_repayment: {
    label: 'Loan Repayment',
    shortNote: 'Cash outflow; principal is generally non-deductible.',
    side: 'debit',
  },
  tax_payment: {
    label: 'Tax Payment',
    shortNote: 'Tracked for cash flow, not an operating expense.',
    side: 'debit',
  },
  unclassified: {
    label: 'Needs Classification',
    shortNote: 'Review and assign a type before confirming.',
    side: 'both',
  },
};

export interface StatementColumnMapping {
  dateCol: number;
  descriptionCol: number;
  moneyInCol: number | null;
  moneyOutCol: number | null;
  amountCol: number | null;
}

export interface RawSheetTable {
  headers: string[];
  rows: unknown[][];
  headerRowIndex: number;
  detectedMapping: StatementColumnMapping;
}

export interface ParsedStatementRowDraft {
  rowIndex: number;
  txDate: string | null;
  description: string;
  rawExcerpt: string;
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
}

export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function detectStatementFileType(fileName: string, mimeType = ''): StatementFileType | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.csv') || mimeType === 'text/csv' || mimeType === 'application/csv') return 'csv';
  if (
    lower.endsWith('.xlsx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return 'xlsx';
  }
  if (lower.endsWith('.xls') || mimeType === 'application/vnd.ms-excel') return 'xls';
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  return null;
}

/**
 * Masks long digit sequences (account numbers, BVN, NIN, card numbers) before
 * any statement text is optionally sent to an AI provider after user consent.
 */
export function redactSensitiveDigits(input: string): string {
  if (!input) return '';
  return input
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[REDACTED-CARD]')
    .replace(/\b\d{10,12}\b/g, '[REDACTED-ACCT]')
    .replace(/\b(?:bvn|nin|pin|otp|cvv)\s*[:#=-]?\s*\d{3,12}\b/gi, '[REDACTED-ID]');
}

/**
 * Enforces the rule that non-taxable credits and outflows can never be counted
 * as taxable income.
 */
export function enforceTaxableGuard(
  classification: StatementClassification,
  requestedTaxable: boolean
): boolean {
  if (classification === 'taxable_income') return requestedTaxable;
  return false;
}

export function isNonTaxableClassification(classification: StatementClassification): boolean {
  return NON_TAXABLE_CREDIT_CLASSIFICATIONS.has(classification);
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function formatIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeStatementDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatIsoDate(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  }

  // Excel serial date number
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return formatIsoDate(parsed.y, parsed.m, parsed.d);
    }
  }

  const text = String(raw).trim();
  if (!text) return null;

  // YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return formatIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY (Nigerian/UK default) — switch if second part > 12
  const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    let a = Number(dmyMatch[1]);
    let b = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (b > 12 && a <= 12) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    return formatIsoDate(y, b, a);
  }

  // DD MMM YYYY or DD-MMM-YYYY
  const dMonY = text.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3,9})[\s,/-]+(\d{2,4})(?:\s.*)?$/);
  if (dMonY) {
    const month = MONTH_MAP[dMonY[2].toLowerCase()];
    if (month) {
      let y = Number(dMonY[3]);
      if (y < 100) y += 2000;
      return formatIsoDate(y, month, Number(dMonY[1]));
    }
  }

  // MMM DD, YYYY
  const monDY = text.match(/^([A-Za-z]{3,9})[\s-]+(\d{1,2})[\s,]+(\d{4})(?:\s.*)?$/);
  if (monDY) {
    const month = MONTH_MAP[monDY[1].toLowerCase()];
    if (month) {
      return formatIsoDate(Number(monDY[3]), month, Number(monDY[2]));
    }
  }

  return null;
}

/**
 * Parses money values such as "₦125,000.50", "(1,200.00)", "4500.00 DR", "-500".
 * Returns null if the string has non-blank unparseable content.
 */
export function parseStatementAmount(raw: unknown): { value: number; isDebitHint: boolean; isCreditHint: boolean } | null {
  if (raw === null || raw === undefined) return { value: 0, isDebitHint: false, isCreditHint: false };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return {
      value: Math.round(raw * 100) / 100,
      isDebitHint: raw < 0,
      isCreditHint: false,
    };
  }

  let s = String(raw).trim();
  if (!s || s === '-' || s === '--' || s.toLowerCase() === 'n/a' || s.toLowerCase() === 'nil') {
    return { value: 0, isDebitHint: false, isCreditHint: false };
  }

  let negative = false;
  let isDebitHint = false;
  let isCreditHint = false;

  if (/\bDR\b/i.test(s)) {
    isDebitHint = true;
    s = s.replace(/\bDR\b/gi, '').trim();
  }
  if (/\bCR\b/i.test(s)) {
    isCreditHint = true;
    s = s.replace(/\bCR\b/gi, '').trim();
  }
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Strip currency codes & symbols
  s = s.replace(/NGN|GHS|USD|CAD|CNY|GBP|EUR|KES|ZAR|AUD|KSh/gi, '');
  s = s.replace(/[₦₵$£€¥\s]/g, '');

  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    isCreditHint = true;
    s = s.slice(1);
  }

  // Handle commas: thousand separator vs decimal comma
  const commaCount = (s.match(/,/g) || []).length;
  const dotCount = (s.match(/\./g) || []).length;
  if (commaCount > 0 && dotCount === 0 && commaCount === 1 && /,\d{1,2}$/.test(s)) {
    s = s.replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }

  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const num = Number(s);
  if (!Number.isFinite(num)) return null;
  const signed = negative ? -num : num;
  return {
    value: Math.round(signed * 100) / 100,
    isDebitHint: isDebitHint || negative,
    isCreditHint,
  };
}

function scoreHeaderCell(cell: string, role: 'date' | 'desc' | 'in' | 'out' | 'amount'): number {
  const h = cell.trim().toLowerCase();
  if (!h) return 0;
  if (role === 'date') {
    if (/(trans(?:action)?\s*date|value\s*date|posting\s*date|^date$|txn\s*date)/.test(h)) return 10;
    if (h.includes('date')) return 6;
    return 0;
  }
  if (role === 'desc') {
    if (/(narration|description|particulars|details|memo|remarks|reference\s*desc)/.test(h)) return 10;
    if (/(desc|narr|remark|beneficiary|merchant|counterparty)/.test(h)) return 6;
    return 0;
  }
  if (role === 'in') {
    if (/(money\s*in|^credit$|^credits$|deposit|paid\s*in|inflow|credit\s*amount|lodgement)/.test(h)) return 10;
    if (/(credit|deposit|\bin\b)/.test(h) && !/card/.test(h)) return 6;
    return 0;
  }
  if (role === 'out') {
    if (/(money\s*out|^debit$|^debits$|withdrawal|paid\s*out|outflow|debit\s*amount)/.test(h)) return 10;
    if (/(debit|withdraw|\bout\b)/.test(h)) return 6;
    return 0;
  }
  if (role === 'amount') {
    if (/(^amount$|txn\s*amount|transaction\s*amount|^value$)/.test(h)) return 10;
    if (h.includes('amount')) return 5;
    return 0;
  }
  return 0;
}

export function detectColumnMapping(headers: string[]): StatementColumnMapping {
  const pickBest = (role: 'date' | 'desc' | 'in' | 'out' | 'amount', exclude: number[] = []): number => {
    let bestIdx = -1;
    let bestScore = 0;
    headers.forEach((h, idx) => {
      if (exclude.includes(idx)) return;
      const score = scoreHeaderCell(h, role);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    return bestIdx;
  };

  const dateCol = pickBest('date');
  const descriptionCol = pickBest('desc', dateCol >= 0 ? [dateCol] : []);
  const moneyInCol = pickBest('in', [dateCol, descriptionCol].filter((i) => i >= 0));
  const moneyOutCol = pickBest('out', [dateCol, descriptionCol, moneyInCol].filter((i) => i >= 0));
  const amountCol =
    moneyInCol >= 0 || moneyOutCol >= 0
      ? -1
      : pickBest('amount', [dateCol, descriptionCol].filter((i) => i >= 0));

  return {
    dateCol: dateCol >= 0 ? dateCol : 0,
    descriptionCol: descriptionCol >= 0 ? descriptionCol : Math.min(1, Math.max(0, headers.length - 1)),
    moneyInCol: moneyInCol >= 0 ? moneyInCol : null,
    moneyOutCol: moneyOutCol >= 0 ? moneyOutCol : null,
    amountCol: amountCol >= 0 ? amountCol : null,
  };
}

/**
 * Extracts raw rows from an ArrayBuffer (CSV, XLSX, or XLS) using SheetJS locally.
 * Scans up to the first 15 rows to locate the true header row in bank exports.
 */
export function parseSpreadsheetBuffer(
  buffer: ArrayBuffer | Uint8Array,
  options?: { isCsv?: boolean }
): RawSheetTable {
  const isCsv = Boolean(options?.isCsv);
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: !isCsv,
    raw: isCsv,
  });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('This file does not contain any worksheet or readable rows.');
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    blankrows: false,
    defval: '',
  });

  if (!matrix || matrix.length === 0) {
    throw new Error('No rows were found in this file.');
  }

  let headerRowIndex = 0;
  let bestRowScore = -1;
  const scanLimit = Math.min(15, matrix.length);
  for (let r = 0; r < scanLimit; r += 1) {
    const cells = (matrix[r] || []).map((c) => String(c ?? '').trim());
    if (cells.filter(Boolean).length < 2) continue;
    const mapping = detectColumnMapping(cells);
    const hasDate = scoreHeaderCell(cells[mapping.dateCol] || '', 'date') > 0;
    const hasDesc = scoreHeaderCell(cells[mapping.descriptionCol] || '', 'desc') > 0;
    const hasMoney =
      (mapping.moneyInCol !== null && scoreHeaderCell(cells[mapping.moneyInCol] || '', 'in') > 0) ||
      (mapping.moneyOutCol !== null && scoreHeaderCell(cells[mapping.moneyOutCol] || '', 'out') > 0) ||
      (mapping.amountCol !== null && scoreHeaderCell(cells[mapping.amountCol] || '', 'amount') > 0);
    const score = (hasDate ? 5 : 0) + (hasDesc ? 5 : 0) + (hasMoney ? 6 : 0) + Math.min(cells.filter(Boolean).length, 4);
    if (score > bestRowScore) {
      bestRowScore = score;
      headerRowIndex = r;
    }
  }

  const rawHeaders = (matrix[headerRowIndex] || []).map((c, idx) => {
    const s = String(c ?? '').trim();
    return s || `Column ${idx + 1}`;
  });
  const dataRows = matrix
    .slice(headerRowIndex + 1)
    .filter((row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== ''));

  return {
    headers: rawHeaders,
    rows: dataRows,
    headerRowIndex,
    detectedMapping: detectColumnMapping(rawHeaders),
  };
}

/** Deterministic pure-JS 64-bit hex fingerprint (FNV-1a double pass). */
export function computeRowFingerprint(
  txDate: string,
  description: string,
  moneyIn: number,
  moneyOut: number,
  occurrenceIndex = 0
): string {
  const normDesc = description
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 140);
  const canonical = `${txDate}|${normDesc}|${moneyIn.toFixed(2)}|${moneyOut.toFixed(2)}|#${occurrenceIndex}`;

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 7) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function suggestClassificationAndCategory(
  description: string,
  moneyIn: number,
  moneyOut: number
): {
  classification: StatementClassification;
  isTaxableIncome: boolean;
  deductibility: DeductibilityStatus;
  suggestedCategory: string;
  suggestionSource: StatementSuggestionSource;
  note?: string;
} {
  const d = description.toLowerCase();

  // Credit rules (not every credit is taxable income!)
  if (moneyIn > 0 && moneyOut === 0) {
    if (/(own account|self transfer|to self|from self|internal transfer|between accounts|savings withdrawal|piggyvest|cowrywise|kuda save)/.test(d)) {
      return {
        classification: 'own_transfer',
        isTaxableIncome: false,
        deductibility: 'non_deductible',
        suggestedCategory: 'Own Account Transfer',
        suggestionSource: 'local_rule',
        note: 'Looks like a transfer between your own accounts — excluded from taxable income.',
      };
    }
    if (/(loan|disbursement|credit facility|overdraft|fairmoney|renmoney|carbon loan|branch loan|okash|palmpay loan|borrow)/.test(d)) {
      return {
        classification: 'loan',
        isTaxableIncome: false,
        deductibility: 'non_deductible',
        suggestedCategory: 'Loan / Borrowing',
        suggestionSource: 'local_rule',
        note: 'Looks like a loan or credit facility — excluded from taxable income.',
      };
    }
    if (/(refund|reversal|rvsl|chargeback|dispense error|failed transfer|reverted|cashback|return of funds)/.test(d)) {
      return {
        classification: 'refund',
        isTaxableIncome: false,
        deductibility: 'non_deductible',
        suggestedCategory: 'Refund / Reversal',
        suggestionSource: 'local_rule',
        note: 'Looks like a refund or bank reversal — excluded from taxable income.',
      };
    }
    if (/(capital injection|owner deposit|shareholder|equity funding|seed fund|director loan)/.test(d)) {
      return {
        classification: 'capital',
        isTaxableIncome: false,
        deductibility: 'non_deductible',
        suggestedCategory: 'Capital Injection',
        suggestionSource: 'local_rule',
        note: 'Looks like capital or owner funding — excluded from taxable income.',
      };
    }
    if (/(birthday|gift|family support|allowance from|pocket money|upkeep)/.test(d)) {
      return {
        classification: 'personal_gift',
        isTaxableIncome: false,
        deductibility: 'non_deductible',
        suggestedCategory: 'Personal Gift',
        suggestionSource: 'local_rule',
        note: 'Looks like a personal gift — excluded from taxable income.',
      };
    }
    if (/(salary|payroll|wage|stipend)/.test(d)) {
      return {
        classification: 'taxable_income',
        isTaxableIncome: true,
        deductibility: 'non_deductible',
        suggestedCategory: 'Salary / Employment',
        suggestionSource: 'local_rule',
      };
    }
    if (/(retainer|monthly fee)/.test(d)) {
      return {
        classification: 'taxable_income',
        isTaxableIncome: true,
        deductibility: 'non_deductible',
        suggestedCategory: 'Retainer Contract',
        suggestionSource: 'local_rule',
      };
    }
    if (/(consult|advisory|workshop|training)/.test(d)) {
      return {
        classification: 'taxable_income',
        isTaxableIncome: true,
        deductibility: 'non_deductible',
        suggestedCategory: 'Consulting & Advisory',
        suggestionSource: 'local_rule',
      };
    }
    if (/(invoice|payment for|client|service fee|design|dev|software|product|sales|paystack|flutterwave|stripe)/.test(d)) {
      return {
        classification: 'taxable_income',
        isTaxableIncome: true,
        deductibility: 'non_deductible',
        suggestedCategory: 'Client Services',
        suggestionSource: 'local_rule',
      };
    }
    // Conservative default: unclassified credit needs user confirmation before taxing
    return {
      classification: 'unclassified',
      isTaxableIncome: false,
      deductibility: 'unreviewed',
      suggestedCategory: 'Review Credit',
      suggestionSource: 'local_rule',
      note: 'Please confirm if this credit is taxable income, a loan, refund, or own transfer.',
    };
  }

  // Debit rules
  if (/(own account|self transfer|to self|savings deposit|piggyvest|cowrywise|internal transfer)/.test(d)) {
    return {
      classification: 'own_transfer',
      isTaxableIncome: false,
      deductibility: 'non_deductible',
      suggestedCategory: 'Own Account Transfer',
      suggestionSource: 'local_rule',
    };
  }
  if (/(loan repay|repayment|installment|fairmoney repay|carbon repay)/.test(d)) {
    return {
      classification: 'loan_repayment',
      isTaxableIncome: false,
      deductibility: 'non_deductible',
      suggestedCategory: 'Loan Repayment',
      suggestionSource: 'local_rule',
    };
  }
  if (/(firs|nrs|lirs|irs\b|hmrc|tax payment|paye|vat remit|wht remit|stamp duty|tax levy)/.test(d)) {
    return {
      classification: 'tax_payment',
      isTaxableIncome: false,
      deductibility: 'non_deductible',
      suggestedCategory: 'Tax Payment',
      suggestionSource: 'local_rule',
    };
  }
  if (/(sms alert|stamp duty|account maint|maintenance fee|bank charge|commission|card fee|cot\b|nip charge)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Bank & Transfer Fees',
      suggestionSource: 'local_rule',
    };
  }
  if (/(aws|azure|google cloud|cloudflare|vercel|supabase|github|notion|figma|openai|zoom|slack|hosting|domain|software|saas)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Software & Cloud',
      suggestionSource: 'local_rule',
    };
  }
  if (/(rent|coworking|workspace|office|lease|service charge)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Office & Workspace',
      suggestionSource: 'local_rule',
    };
  }
  if (/(uber|bolt|indrive|flight|arik|air peace|airline|hotel|fuel|diesel|petrol|transport|transit|rail|toll)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'unreviewed',
      suggestedCategory: 'Travel & Transit',
      suggestionSource: 'local_rule',
    };
  }
  if (/(mtn|airtel|glo\b|9mobile|starlink|spectranet|wifi|internet|data bundle|electricity|ikeja electric|ekedc|aedc|power|phcn)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'unreviewed',
      suggestedCategory: 'Internet & Utilities',
      suggestionSource: 'local_rule',
    };
  }
  if (/(meta ads|facebook ads|google ads|instagram|tiktok ads|marketing|advert|promo)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Marketing & Ads',
      suggestionSource: 'local_rule',
    };
  }
  if (/(audit|accountant|legal|lawyer|solicitor|consulting fee|professional fee)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Professional Fees',
      suggestionSource: 'local_rule',
    };
  }
  if (/(contractor|freelancer|developer fee|design fee|payroll|staff salary)/.test(d)) {
    return {
      classification: 'business_expense',
      isTaxableIncome: false,
      deductibility: 'deductible',
      suggestedCategory: 'Contractors',
      suggestionSource: 'local_rule',
    };
  }
  if (/(grocery|supermarket|shoprite|food|restaurant|kfc|netflix|spotify|dstv|gotv|cinema|pharmacy|salon|clothing)/.test(d)) {
    return {
      classification: 'personal_expense',
      isTaxableIncome: false,
      deductibility: 'non_deductible',
      suggestedCategory: 'Personal Spending',
      suggestionSource: 'local_rule',
    };
  }

  return {
    classification: 'unclassified',
    isTaxableIncome: false,
    deductibility: 'unreviewed',
    suggestedCategory: 'Uncategorized',
    suggestionSource: 'local_rule',
  };
}

export function buildStatementRowDrafts(params: {
  rawRows: unknown[][];
  mapping: StatementColumnMapping;
  currency: CurrencyCode;
  existingFingerprints?: Set<string>;
  existingIncome?: Pick<IncomeTransaction, 'date' | 'amount' | 'source'>[];
  existingExpenses?: Pick<ExpenseTransaction, 'date' | 'amount' | 'vendor'>[];
}): ParsedStatementRowDraft[] {
  const { rawRows, mapping, currency, existingFingerprints, existingIncome = [], existingExpenses = [] } = params;
  const occurrenceCounter = new Map<string, number>();

  const existingIncomeKeys = new Set(
    existingIncome.map((i) => `${i.date}|${Number(i.amount).toFixed(2)}`)
  );
  const existingExpenseKeys = new Set(
    existingExpenses.map((e) => `${e.date}|${Number(e.amount).toFixed(2)}`)
  );

  return rawRows.map((cells, idx) => {
    const rawDate = cells[mapping.dateCol];
    const rawDesc = cells[mapping.descriptionCol];
    const description = String(rawDesc ?? '').replace(/\s+/g, ' ').trim().slice(0, 480);
    const rawExcerpt = cells
      .map((c) => String(c ?? '').trim())
      .filter(Boolean)
      .join(' | ')
      .slice(0, 580);

    const txDate = normalizeStatementDate(rawDate);
    let moneyIn = 0;
    let moneyOut = 0;
    let parseIssue: string | null = null;

    if (!txDate) {
      parseIssue = `Unreadable or missing date ("${String(rawDate ?? '').slice(0, 24)}").`;
    }

    if (mapping.amountCol !== null && mapping.amountCol >= 0) {
      const parsed = parseStatementAmount(cells[mapping.amountCol]);
      if (!parsed) {
        parseIssue = parseIssue || `Unreadable amount ("${String(cells[mapping.amountCol] ?? '').slice(0, 24)}").`;
      } else if (parsed.value < 0 || parsed.isDebitHint) {
        moneyOut = Math.abs(parsed.value);
      } else if (parsed.value > 0) {
        moneyIn = parsed.value;
      }
    } else {
      const inParsed = mapping.moneyInCol !== null ? parseStatementAmount(cells[mapping.moneyInCol]) : { value: 0, isDebitHint: false, isCreditHint: false };
      const outParsed = mapping.moneyOutCol !== null ? parseStatementAmount(cells[mapping.moneyOutCol]) : { value: 0, isDebitHint: false, isCreditHint: false };
      if (!inParsed || !outParsed) {
        parseIssue = parseIssue || 'Unreadable credit or debit value.';
      } else {
        moneyIn = Math.abs(inParsed.value);
        moneyOut = Math.abs(outParsed.value);
      }
    }

    if (!parseIssue && moneyIn === 0 && moneyOut === 0) {
      parseIssue = 'Row has zero or missing money in / money out value.';
    }

    if (!parseIssue && !description) {
      parseIssue = 'Missing transaction description.';
    }

    const parseStatus: StatementParseStatus = parseIssue ? 'unreadable' : 'ok';

    let fingerprint: string | null = null;
    let isDuplicate = false;
    let duplicateReason: string | null = null;

    if (parseStatus === 'ok' && txDate) {
      const baseKey = `${txDate}|${description.toLowerCase()}|${moneyIn.toFixed(2)}|${moneyOut.toFixed(2)}`;
      const seenCount = occurrenceCounter.get(baseKey) || 0;
      occurrenceCounter.set(baseKey, seenCount + 1);
      fingerprint = computeRowFingerprint(txDate, description, moneyIn, moneyOut, seenCount);

      if (seenCount > 0) {
        isDuplicate = true;
        duplicateReason = 'Matches an earlier row in this same file (same date, description, and amount).';
      } else if (existingFingerprints?.has(fingerprint)) {
        isDuplicate = true;
        duplicateReason = 'Matches a row from a previously uploaded statement.';
      } else if (moneyIn > 0 && existingIncomeKeys.has(`${txDate}|${moneyIn.toFixed(2)}`)) {
        isDuplicate = true;
        duplicateReason = 'Same date and amount already exists in your Income ledger.';
      } else if (moneyOut > 0 && existingExpenseKeys.has(`${txDate}|${moneyOut.toFixed(2)}`)) {
        isDuplicate = true;
        duplicateReason = 'Same date and amount already exists in your Expenses ledger.';
      }
    }

    const suggestion =
      parseStatus === 'ok'
        ? suggestClassificationAndCategory(description, moneyIn, moneyOut)
        : {
            classification: 'unclassified' as StatementClassification,
            isTaxableIncome: false,
            deductibility: 'unreviewed' as DeductibilityStatus,
            suggestedCategory: 'Uncategorized',
            suggestionSource: 'none' as StatementSuggestionSource,
          };

    return {
      rowIndex: idx,
      txDate,
      description: description || '(No description)',
      rawExcerpt,
      moneyIn,
      moneyOut,
      currency,
      fingerprint,
      parseStatus,
      parseIssue,
      isDuplicate,
      duplicateReason,
      classification: suggestion.classification,
      isTaxableIncome: enforceTaxableGuard(suggestion.classification, suggestion.isTaxableIncome),
      deductibility: suggestion.deductibility,
      suggestedCategory: suggestion.suggestedCategory,
      suggestionSource: suggestion.suggestionSource,
      category: suggestion.suggestedCategory || 'Uncategorized',
      notes: suggestion.note || '',
      // Duplicate and unreadable rows default to excluded so they never pollute totals silently
      reviewStatus: isDuplicate || parseStatus === 'unreadable' ? 'excluded' : 'pending',
    };
  });
}

export interface ConfirmedAnalyticsSummary {
  confirmedCount: number;
  pendingCount: number;
  excludedCount: number;
  duplicateCount: number;
  unreadableCount: number;
  totalMoneyIn: number;
  taxableIncome: number;
  nonTaxableCredits: number;
  totalMoneyOut: number;
  deductibleExpenses: number;
  netCashFlow: number;
  monthlySeries: Array<{
    month: string;
    taxableIncome: number;
    nonTaxableCredits: number;
    moneyOut: number;
  }>;
  spendingByCategory: Array<{
    category: string;
    amount: number;
  }>;
}

/**
 * Computes charts and tax basis strictly from CONFIRMED rows only.
 * Non-taxable credits (loans, own transfers, refunds, capital, gifts) never
 * enter taxableIncome.
 */
export function computeConfirmedAnalytics(
  rows: Array<{
    txDate: string | null;
    moneyIn: number;
    moneyOut: number;
    category: string;
    classification: StatementClassification;
    isTaxableIncome: boolean;
    deductibility: DeductibilityStatus;
    reviewStatus: StatementReviewStatus;
    isDuplicate: boolean;
    parseStatus: StatementParseStatus;
  }>
): ConfirmedAnalyticsSummary {
  let confirmedCount = 0;
  let pendingCount = 0;
  let excludedCount = 0;
  let duplicateCount = 0;
  let unreadableCount = 0;

  let totalMoneyIn = 0;
  let taxableIncome = 0;
  let nonTaxableCredits = 0;
  let totalMoneyOut = 0;
  let deductibleExpenses = 0;

  const monthlyMap = new Map<string, { taxableIncome: number; nonTaxableCredits: number; moneyOut: number }>();
  const spendingMap = new Map<string, number>();

  for (const r of rows) {
    if (r.isDuplicate) duplicateCount += 1;
    if (r.parseStatus === 'unreadable') unreadableCount += 1;

    if (r.reviewStatus === 'pending') {
      pendingCount += 1;
      continue;
    }
    if (r.reviewStatus === 'excluded') {
      excludedCount += 1;
      continue;
    }

    // Only confirmed rows feed charts & tax estimates
    confirmedCount += 1;
    const safeTaxable = enforceTaxableGuard(r.classification, r.isTaxableIncome);
    const monthKey = r.txDate && /^\d{4}-\d{2}/.test(r.txDate) ? r.txDate.slice(0, 7) : 'Unknown';
    const mEntry = monthlyMap.get(monthKey) || { taxableIncome: 0, nonTaxableCredits: 0, moneyOut: 0 };

    if (r.moneyIn > 0) {
      totalMoneyIn += r.moneyIn;
      if (safeTaxable) {
        taxableIncome += r.moneyIn;
        mEntry.taxableIncome += r.moneyIn;
      } else {
        nonTaxableCredits += r.moneyIn;
        mEntry.nonTaxableCredits += r.moneyIn;
      }
    }

    if (r.moneyOut > 0) {
      totalMoneyOut += r.moneyOut;
      mEntry.moneyOut += r.moneyOut;
      if (r.deductibility === 'deductible' && r.classification === 'business_expense') {
        deductibleExpenses += r.moneyOut;
      }
      const cat = (r.category || 'Uncategorized').trim() || 'Uncategorized';
      spendingMap.set(cat, (spendingMap.get(cat) || 0) + r.moneyOut);
    }

    monthlyMap.set(monthKey, mEntry);
  }

  const monthlySeries = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month,
      taxableIncome: Math.round(v.taxableIncome * 100) / 100,
      nonTaxableCredits: Math.round(v.nonTaxableCredits * 100) / 100,
      moneyOut: Math.round(v.moneyOut * 100) / 100,
    }));

  const spendingByCategory = Array.from(spendingMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount * 100) / 100,
    }));

  return {
    confirmedCount,
    pendingCount,
    excludedCount,
    duplicateCount,
    unreadableCount,
    totalMoneyIn: Math.round(totalMoneyIn * 100) / 100,
    taxableIncome: Math.round(taxableIncome * 100) / 100,
    nonTaxableCredits: Math.round(nonTaxableCredits * 100) / 100,
    totalMoneyOut: Math.round(totalMoneyOut * 100) / 100,
    deductibleExpenses: Math.round(deductibleExpenses * 100) / 100,
    netCashFlow: Math.round((totalMoneyIn - totalMoneyOut) * 100) / 100,
    monthlySeries,
    spendingByCategory,
  };
}
