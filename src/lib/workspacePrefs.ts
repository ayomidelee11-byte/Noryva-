import { supabase, isSupabaseConfigured } from '@/src/lib/supabase';
import type { AccountMode } from '@/src/lib/countryTaxModules';
import type { CountryCode, CurrencyCode } from '@/src/types';

export type { AccountMode };

export interface WorkspaceTaxPreferences {
  accountMode: AccountMode;
  guidedSetupCompleted: boolean;
  annualRentPaid: number;
  pensionAnnual: number;
  companyTurnover: number;
  companyFixedAssets: number;
  isProfessionalService: boolean;
  vatRegistered: boolean;
  hasEmployees: boolean;
  updatedAt: string;
}

export const DEFAULT_TAX_PREFS: WorkspaceTaxPreferences = {
  accountMode: 'individual',
  guidedSetupCompleted: false,
  annualRentPaid: 0,
  pensionAnnual: 0,
  companyTurnover: 0,
  companyFixedAssets: 0,
  isProfessionalService: false,
  vatRegistered: false,
  hasEmployees: false,
  updatedAt: new Date().toISOString(),
};

export interface ReceiptVaultRecord {
  id: string;
  userId: string;
  expenseId?: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath?: string;
  taxYear: number;
  deductibility: 'deductible' | 'non_deductible' | 'unreviewed';
  notes?: string;
  storageMode: 'supabase' | 'local';
  previewDataUrl?: string;
  createdAt: string;
}

function prefsKey(uid: string): string {
  return `noryva-tax-prefs-v1:${uid}`;
}

function receiptsLocalKey(uid: string): string {
  return `noryva-receipt-vault-v1:${uid}`;
}

export function inferAccountModeFromFilingStatus(filingStatus?: string): AccountMode {
  return filingStatus === 'company' ? 'business' : 'individual';
}

export async function loadTaxPreferences(
  uid: string,
  fallbackFilingStatus?: string
): Promise<WorkspaceTaxPreferences> {
  const base: WorkspaceTaxPreferences = {
    ...DEFAULT_TAX_PREFS,
    accountMode: inferAccountModeFromFilingStatus(fallbackFilingStatus),
  };

  let local: WorkspaceTaxPreferences | null = null;
  try {
    const raw = window.localStorage.getItem(prefsKey(uid));
    if (raw) local = { ...base, ...(JSON.parse(raw) as Partial<WorkspaceTaxPreferences>) };
  } catch {
    // Ignore storage errors
  }

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('user_tax_preferences')
        .select('*')
        .eq('user_id', uid)
        .maybeSingle();
      if (!error && data) {
        const synced: WorkspaceTaxPreferences = {
          accountMode: data.account_mode === 'business' ? 'business' : 'individual',
          guidedSetupCompleted: Boolean(data.guided_setup_completed),
          annualRentPaid: Number(data.annual_rent_paid) || 0,
          pensionAnnual: Number(data.pension_annual) || 0,
          companyTurnover: Number(data.company_turnover) || 0,
          companyFixedAssets: Number(data.company_fixed_assets) || 0,
          isProfessionalService: Boolean(data.is_professional_service),
          vatRegistered: Boolean(data.vat_registered),
          hasEmployees: Boolean(data.has_employees),
          updatedAt: String(data.updated_at || new Date().toISOString()),
        };
        try {
          window.localStorage.setItem(prefsKey(uid), JSON.stringify(synced));
        } catch {
          // Ignore
        }
        return synced;
      }
    } catch {
      // Optional table may not be created yet
    }
  }

  return local || base;
}

export async function saveTaxPreferences(
  uid: string,
  prefs: WorkspaceTaxPreferences
): Promise<void> {
  const next: WorkspaceTaxPreferences = {
    ...prefs,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(prefsKey(uid), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  if (isSupabaseConfigured) {
    try {
      await supabase.from('user_tax_preferences').upsert({
        user_id: uid,
        account_mode: next.accountMode,
        guided_setup_completed: next.guidedSetupCompleted,
        annual_rent_paid: next.annualRentPaid,
        pension_annual: next.pensionAnnual,
        company_turnover: next.companyTurnover,
        company_fixed_assets: next.companyFixedAssets,
        is_professional_service: next.isProfessionalService,
        vat_registered: next.vatRegistered,
        has_employees: next.hasEmployees,
        updated_at: next.updatedAt,
      });
    } catch {
      // Gracefully keep local preference when optional table is missing
    }
  }
}

export const RECEIPT_BUCKET = 'receipts';
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_RECEIPT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function readLocalReceipts(uid: string): ReceiptVaultRecord[] {
  try {
    const raw = window.localStorage.getItem(receiptsLocalKey(uid));
    return raw ? (JSON.parse(raw) as ReceiptVaultRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalReceipts(uid: string, rows: ReceiptVaultRecord[]): void {
  try {
    window.localStorage.setItem(receiptsLocalKey(uid), JSON.stringify(rows.slice(0, 60)));
  } catch {
    // Ignore quota errors
  }
}

export async function loadReceiptVault(
  uid: string
): Promise<{ records: ReceiptVaultRecord[]; storageReady: boolean }> {
  const localRows = readLocalReceipts(uid);
  if (!isSupabaseConfigured) {
    return { records: localRows, storageReady: false };
  }

  try {
    const { data, error } = await supabase
      .from('receipt_vault')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      return { records: localRows, storageReady: false };
    }
    const cloudRows: ReceiptVaultRecord[] = (data || []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      expenseId: r.expense_id ? String(r.expense_id) : undefined,
      fileName: String(r.file_name),
      mimeType: String(r.mime_type || 'application/octet-stream'),
      fileSize: Number(r.file_size) || 0,
      storagePath: r.storage_path ? String(r.storage_path) : undefined,
      taxYear: Number(r.tax_year) || new Date().getFullYear(),
      deductibility: (r.deductibility as ReceiptVaultRecord['deductibility']) || 'unreviewed',
      notes: r.notes ? String(r.notes) : undefined,
      storageMode: 'supabase',
      createdAt: String(r.created_at || new Date().toISOString()),
    }));
    const merged = [...cloudRows, ...localRows.filter((lr) => !cloudRows.some((cr) => cr.id === lr.id))];
    return { records: merged, storageReady: true };
  } catch {
    return { records: localRows, storageReady: false };
  }
}

function fileToSmallDataUrl(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/') || file.size > 450 * 1024) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

export async function uploadReceiptToVault(params: {
  uid: string;
  file: File;
  taxYear: number;
  deductibility: ReceiptVaultRecord['deductibility'];
  expenseId?: string;
  notes?: string;
}): Promise<ReceiptVaultRecord> {
  const { uid, file, taxYear, deductibility, expenseId, notes } = params;
  if (!ALLOWED_RECEIPT_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, WebP images and PDF files are supported.');
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    throw new Error('File is too large. Please upload a receipt under 5 MB.');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const receiptId = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (isSupabaseConfigured) {
    const storagePath = `${uid}/${receiptId}-${safeName}`;
    try {
      const { error: uploadErr } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .upload(storagePath, file, { contentType: file.type, upsert: false });

      if (!uploadErr) {
        const { data, error: metaErr } = await supabase
          .from('receipt_vault')
          .insert({
            id: receiptId,
            user_id: uid,
            expense_id: expenseId || null,
            file_name: safeName,
            mime_type: file.type,
            file_size: file.size,
            storage_path: storagePath,
            tax_year: taxYear,
            deductibility,
            notes: notes?.trim() ? notes.trim().slice(0, 300) : null,
          })
          .select('*')
          .single();

        if (!metaErr && data) {
          return {
            id: String(data.id),
            userId: String(data.user_id),
            expenseId: data.expense_id ? String(data.expense_id) : undefined,
            fileName: String(data.file_name),
            mimeType: String(data.mime_type),
            fileSize: Number(data.file_size),
            storagePath: String(data.storage_path),
            taxYear: Number(data.tax_year),
            deductibility: data.deductibility as ReceiptVaultRecord['deductibility'],
            notes: data.notes ? String(data.notes) : undefined,
            storageMode: 'supabase',
            createdAt: String(data.created_at),
          };
        }
        // Roll back orphaned file if metadata insert fails
        await supabase.storage.from(RECEIPT_BUCKET).remove([storagePath]).catch(() => undefined);
      }
    } catch {
      // Fall back to local metadata storage gracefully
    }
  }

  const previewDataUrl = await fileToSmallDataUrl(file);
  const localRecord: ReceiptVaultRecord = {
    id: receiptId,
    userId: uid,
    expenseId,
    fileName: safeName,
    mimeType: file.type,
    fileSize: file.size,
    taxYear,
    deductibility,
    notes: notes?.trim() ? notes.trim().slice(0, 300) : undefined,
    storageMode: 'local',
    previewDataUrl,
    createdAt: new Date().toISOString(),
  };
  const existing = readLocalReceipts(uid);
  writeLocalReceipts(uid, [localRecord, ...existing]);
  return localRecord;
}

export async function getReceiptSignedUrl(record: ReceiptVaultRecord): Promise<string | null> {
  if (record.storageMode === 'local') {
    return record.previewDataUrl || null;
  }
  if (!record.storagePath || !isSupabaseConfigured) return null;
  const { data, error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .createSignedUrl(record.storagePath, 120);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteReceiptFromVault(uid: string, record: ReceiptVaultRecord): Promise<void> {
  if (record.storageMode === 'supabase' && isSupabaseConfigured) {
    if (record.storagePath) {
      await supabase.storage.from(RECEIPT_BUCKET).remove([record.storagePath]).catch(() => undefined);
    }
    await supabase.from('receipt_vault').delete().eq('id', record.id).eq('user_id', uid);
  }
  const existing = readLocalReceipts(uid);
  writeLocalReceipts(uid, existing.filter((r) => r.id !== record.id));
}

export interface ExpertWaitlistPayload {
  uid: string;
  email: string;
  accountMode: AccountMode;
  countryCode: CountryCode | '';
  currency: CurrencyCode | '';
  selectedScopes: string[];
  note: string;
}

export function saveExpertWaitlistLocal(payload: ExpertWaitlistPayload): void {
  try {
    window.localStorage.setItem(
      `noryva-expert-waitlist:${payload.uid}`,
      JSON.stringify({ ...payload, savedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore
  }
}

export function loadExpertWaitlistLocal(uid: string): (ExpertWaitlistPayload & { savedAt: string }) | null {
  try {
    const raw = window.localStorage.getItem(`noryva-expert-waitlist:${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
