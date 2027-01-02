import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { CountryCode, CurrencyCode } from '@/src/types';

export const B2B_ATTACHMENTS_BUCKET = 'b2b-attachments';
export const MAX_B2B_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_B2B_ATTACHMENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export interface B2BBusiness {
  id: string;
  ownerUserId: string;
  legalName: string;
  inviteCode: string;
  contactEmail: string;
  taxId?: string;
  countryCode: CountryCode;
  defaultCurrency: CurrencyCode;
  address?: string;
  createdAt: string;
  updatedAt: string;
}

export type B2BConnectionStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

export interface B2BConnection {
  id: string;
  requesterBusinessId: string;
  recipientBusinessId: string;
  status: B2BConnectionStatus;
  inviteNote?: string;
  requestedBy: string;
  respondedBy?: string | null;
  acceptedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  requesterBusiness?: Pick<B2BBusiness, 'id' | 'legalName' | 'contactEmail' | 'countryCode' | 'taxId'>;
  recipientBusiness?: Pick<B2BBusiness, 'id' | 'legalName' | 'contactEmail' | 'countryCode' | 'taxId'>;
}

export interface B2BInvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export type B2BInvoiceStatus = 'draft' | 'sent' | 'confirmed' | 'disputed' | 'void';

export interface B2BInvoice {
  id: string;
  connectionId: string;
  senderBusinessId: string;
  receiverBusinessId: string;
  invoiceNumber: string;
  title: string;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  lineItems: B2BInvoiceLineItem[];
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  whtRate: number;
  whtAmount: number;
  grossTotal: number;
  netPayable: number;
  taxNote?: string;
  status: B2BInvoiceStatus;
  disputeReason?: string | null;
  createdBy: string;
  sentAt?: string | null;
  confirmedAt?: string | null;
  disputedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface B2BInvoiceComment {
  id: string;
  invoiceId: string;
  authorBusinessId: string;
  authorUserId: string;
  body: string;
  createdAt: string;
}

export type B2BAttachmentType = 'credit_note' | 'receipt' | 'supporting';

export interface B2BInvoiceAttachment {
  id: string;
  invoiceId: string;
  uploadedByBusinessId: string;
  uploadedByUserId: string;
  attachmentType: B2BAttachmentType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  note?: string;
  createdAt: string;
}

export interface B2BAuditEntry {
  id: string;
  entityType: 'connection' | 'invoice' | 'comment' | 'attachment';
  entityId: string;
  invoiceId?: string | null;
  connectionId?: string | null;
  senderBusinessId?: string | null;
  receiverBusinessId?: string | null;
  actorUserId?: string | null;
  action: string;
  summary: string;
  changes: Record<string, unknown>;
  createdAt: string;
}

export interface B2BInvoiceTotals {
  subtotal: number;
  vatAmount: number;
  grossTotal: number;
  whtAmount: number;
  netPayable: number;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * Pure invoice tax math helper:
 * - Subtotal = sum(qty * unitPrice)
 * - VAT = Subtotal * (vatRate / 100)
 * - Gross Total = Subtotal + VAT
 * - WHT = Subtotal * (whtRate / 100) (withheld at source)
 * - Net Cash Payable = Gross Total - WHT
 */
export function computeB2BInvoiceTotals(
  lineItems: B2BInvoiceLineItem[],
  vatRate: number,
  whtRate: number
): B2BInvoiceTotals {
  const safeVat = Math.min(100, Math.max(0, Number(vatRate) || 0));
  const safeWht = Math.min(100, Math.max(0, Number(whtRate) || 0));
  const subtotal = round2(
    lineItems.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const price = Math.max(0, Number(item.unitPrice) || 0);
      return sum + qty * price;
    }, 0)
  );
  const vatAmount = round2(subtotal * (safeVat / 100));
  const grossTotal = round2(subtotal + vatAmount);
  const whtAmount = round2(subtotal * (safeWht / 100));
  const netPayable = round2(Math.max(0, grossTotal - whtAmount));
  return { subtotal, vatAmount, grossTotal, whtAmount, netPayable };
}

function mapBusiness(r: Record<string, unknown>): B2BBusiness {
  return {
    id: String(r.id),
    ownerUserId: r.owner_user_id ? String(r.owner_user_id) : '',
    legalName: String(r.legal_name),
    inviteCode: String(r.invite_code || ''),
    contactEmail: String(r.contact_email || ''),
    taxId: r.tax_id ? String(r.tax_id) : undefined,
    countryCode: (r.country_code as CountryCode) || ('' as CountryCode),
    defaultCurrency: (r.default_currency as CurrencyCode) || ('' as CurrencyCode),
    address: r.address ? String(r.address) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

function mapInvoice(r: Record<string, unknown>): B2BInvoice {
  const rawItems = Array.isArray(r.line_items) ? r.line_items : [];
  return {
    id: String(r.id),
    connectionId: String(r.connection_id),
    senderBusinessId: String(r.sender_business_id),
    receiverBusinessId: String(r.receiver_business_id),
    invoiceNumber: String(r.invoice_number),
    title: String(r.title),
    currency: (r.currency as CurrencyCode) || ('' as CurrencyCode),
    issueDate: String(r.issue_date),
    dueDate: String(r.due_date),
    lineItems: rawItems.map((item: Record<string, unknown>, idx) => ({
      id: String(item.id || `line-${idx}`),
      description: String(item.description || ''),
      quantity: Number(item.quantity) || 0,
      unitPrice: Number(item.unitPrice ?? item.unit_price) || 0,
    })),
    subtotal: Number(r.subtotal) || 0,
    vatRate: Number(r.vat_rate) || 0,
    vatAmount: Number(r.vat_amount) || 0,
    whtRate: Number(r.wht_rate) || 0,
    whtAmount: Number(r.wht_amount) || 0,
    grossTotal: Number(r.gross_total) || 0,
    netPayable: Number(r.net_payable) || 0,
    taxNote: r.tax_note ? String(r.tax_note) : undefined,
    status: (r.status as B2BInvoiceStatus) || 'draft',
    disputeReason: r.dispute_reason ? String(r.dispute_reason) : null,
    createdBy: r.created_by ? String(r.created_by) : '',
    sentAt: r.sent_at ? String(r.sent_at) : null,
    confirmedAt: r.confirmed_at ? String(r.confirmed_at) : null,
    disputedAt: r.disputed_at ? String(r.disputed_at) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export async function loadB2BWorkspaceData(uid: string): Promise<{
  schemaReady: boolean;
  business: B2BBusiness | null;
  partners: Record<string, Pick<B2BBusiness, 'id' | 'legalName' | 'contactEmail' | 'countryCode' | 'taxId'>>;
  connections: B2BConnection[];
  invoices: B2BInvoice[];
  auditLog: B2BAuditEntry[];
}> {
  if (!isSupabaseConfigured) {
    return { schemaReady: false, business: null, partners: {}, connections: [], invoices: [], auditLog: [] };
  }

  try {
    const { data: bizRows, error: bizErr } = await supabase
      .from('businesses')
      .select('*')
      .eq('owner_user_id', uid)
      .order('created_at', { ascending: true })
      .limit(1);

    if (bizErr) {
      return { schemaReady: false, business: null, partners: {}, connections: [], invoices: [], auditLog: [] };
    }

    const business = bizRows && bizRows[0] ? mapBusiness(bizRows[0] as Record<string, unknown>) : null;
    if (!business) {
      return { schemaReady: true, business: null, partners: {}, connections: [], invoices: [], auditLog: [] };
    }

    const [connRes, invRes, auditRes] = await Promise.all([
      supabase
        .from('business_connections')
        .select('*')
        .or(`requester_business_id.eq.${business.id},recipient_business_id.eq.${business.id}`)
        .order('created_at', { ascending: false }),
      supabase
        .from('b2b_invoices')
        .select('*')
        .or(`sender_business_id.eq.${business.id},receiver_business_id.eq.${business.id}`)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('b2b_audit_log')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    if (connRes.error || invRes.error || auditRes.error) {
      return { schemaReady: false, business, partners: {}, connections: [], invoices: [], auditLog: [] };
    }

    const connections: B2BConnection[] = (connRes.data || []).map((r) => ({
      id: String(r.id),
      requesterBusinessId: String(r.requester_business_id),
      recipientBusinessId: String(r.recipient_business_id),
      status: r.status as B2BConnectionStatus,
      inviteNote: r.invite_note ? String(r.invite_note) : undefined,
      requestedBy: r.requested_by ? String(r.requested_by) : '',
      respondedBy: r.responded_by ? String(r.responded_by) : null,
      acceptedAt: r.accepted_at ? String(r.accepted_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));

    const partnerIds = Array.from(
      new Set(
        connections.flatMap((c) => [c.requesterBusinessId, c.recipientBusinessId])
      )
    );
    const partners: Record<
      string,
      Pick<B2BBusiness, 'id' | 'legalName' | 'contactEmail' | 'countryCode' | 'taxId'>
    > = {
      [business.id]: {
        id: business.id,
        legalName: business.legalName,
        contactEmail: business.contactEmail,
        countryCode: business.countryCode,
        taxId: business.taxId,
      },
    };
    if (partnerIds.length > 0) {
      const { data: pData, error: pErr } = await supabase.rpc('get_partner_businesses', {
        target_business_ids: partnerIds,
      });
      if (!pErr) {
        for (const p of (pData || []) as Array<Record<string, unknown>>) {
          partners[String(p.id)] = {
            id: String(p.id),
            legalName: p.owner_deleted
              ? `${String(p.legal_name)} (Account deleted)`
              : String(p.legal_name),
            contactEmail: String(p.contact_email || ''),
            countryCode: (p.country_code as CountryCode) || ('' as CountryCode),
            taxId: p.tax_id ? String(p.tax_id) : undefined,
          };
        }
      }
    }

    const enrichedConnections = connections.map((c) => ({
      ...c,
      requesterBusiness: partners[c.requesterBusinessId],
      recipientBusiness: partners[c.recipientBusinessId],
    }));

    const invoices = (invRes.data || []).map((r) => mapInvoice(r as Record<string, unknown>));
    const auditLog: B2BAuditEntry[] = (auditRes.data || []).map((r) => ({
      id: String(r.id),
      entityType: r.entity_type as B2BAuditEntry['entityType'],
      entityId: String(r.entity_id),
      invoiceId: r.invoice_id ? String(r.invoice_id) : null,
      connectionId: r.connection_id ? String(r.connection_id) : null,
      senderBusinessId: r.sender_business_id ? String(r.sender_business_id) : null,
      receiverBusinessId: r.receiver_business_id ? String(r.receiver_business_id) : null,
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      action: String(r.action),
      summary: String(r.summary),
      changes: (r.changes as Record<string, unknown>) || {},
      createdAt: String(r.created_at),
    }));

    return {
      schemaReady: true,
      business,
      partners,
      connections: enrichedConnections,
      invoices,
      auditLog,
    };
  } catch {
    return { schemaReady: false, business: null, partners: {}, connections: [], invoices: [], auditLog: [] };
  }
}

export async function saveBusinessProfile(params: {
  uid: string;
  existingId?: string;
  legalName: string;
  contactEmail: string;
  taxId?: string;
  countryCode: CountryCode;
  defaultCurrency: CurrencyCode;
  address?: string;
}): Promise<B2BBusiness> {
  const payload = {
    legal_name: params.legalName.trim().slice(0, 140),
    contact_email: params.contactEmail.trim().toLowerCase().slice(0, 160),
    tax_id: params.taxId?.trim() ? params.taxId.trim().slice(0, 64) : null,
    country_code: params.countryCode,
    default_currency: params.defaultCurrency,
    address: params.address?.trim() ? params.address.trim().slice(0, 300) : null,
  };

  if (params.existingId) {
    const { data, error } = await supabase
      .from('businesses')
      .update(payload)
      .eq('id', params.existingId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapBusiness(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from('businesses')
    .insert({
      owner_user_id: params.uid,
      ...payload,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapBusiness(data as Record<string, unknown>);
}

export async function sendB2BInvite(params: {
  requesterBusinessId: string;
  targetIdentifier: string;
  note?: string;
}): Promise<{ ok: boolean; message: string }> {
  const { data: sess } = await supabase.auth.getSession();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (sess.session?.access_token) {
    headers.Authorization = `Bearer ${sess.session.access_token}`;
  }
  const res = await fetch('/api/b2b/invite', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      requesterBusinessId: params.requesterBusinessId,
      target: params.targetIdentifier.trim(),
      note: params.note?.trim() || '',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not send invitation.');
  }
  return { ok: true, message: data.message || 'Invitation sent. Both businesses must accept to collaborate.' };
}

export async function updateB2BConnectionStatus(
  connectionId: string,
  status: 'accepted' | 'declined' | 'revoked'
): Promise<void> {
  const { error } = await supabase
    .from('business_connections')
    .update({ status })
    .eq('id', connectionId);
  if (error) throw new Error(error.message);
}

export async function reconnectB2BConnection(
  connectionId: string,
  uid: string
): Promise<void> {
  const { error } = await supabase
    .from('business_connections')
    .update({ status: 'pending', requested_by: uid })
    .eq('id', connectionId);
  if (error) throw new Error(error.message);
}

export async function deleteB2BDraftInvoice(invoiceId: string): Promise<void> {
  const { data: attRows } = await supabase
    .from('b2b_invoice_attachments')
    .select('storage_path')
    .eq('invoice_id', invoiceId);
  const paths = (attRows || [])
    .map((r) => String(r.storage_path || ''))
    .filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from(B2B_ATTACHMENTS_BUCKET).remove(paths).catch(() => undefined);
  }
  const { error } = await supabase
    .from('b2b_invoices')
    .delete()
    .eq('id', invoiceId)
    .eq('status', 'draft');
  if (error) throw new Error(error.message);
}

export async function createB2BDraftInvoice(params: {
  uid: string;
  connectionId: string;
  senderBusinessId: string;
  receiverBusinessId: string;
  invoiceNumber: string;
  title: string;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  lineItems: B2BInvoiceLineItem[];
  vatRate: number;
  whtRate: number;
  taxNote?: string;
}): Promise<B2BInvoice> {
  const totals = computeB2BInvoiceTotals(params.lineItems, params.vatRate, params.whtRate);
  const { data, error } = await supabase
    .from('b2b_invoices')
    .insert({
      connection_id: params.connectionId,
      sender_business_id: params.senderBusinessId,
      receiver_business_id: params.receiverBusinessId,
      invoice_number: params.invoiceNumber.trim().slice(0, 64),
      title: params.title.trim().slice(0, 160),
      currency: params.currency,
      issue_date: params.issueDate,
      due_date: params.dueDate,
      line_items: params.lineItems,
      subtotal: totals.subtotal,
      vat_rate: Math.min(100, Math.max(0, Number(params.vatRate) || 0)),
      vat_amount: totals.vatAmount,
      wht_rate: Math.min(100, Math.max(0, Number(params.whtRate) || 0)),
      wht_amount: totals.whtAmount,
      gross_total: totals.grossTotal,
      net_payable: totals.netPayable,
      tax_note: params.taxNote?.trim() ? params.taxNote.trim().slice(0, 400) : null,
      status: 'draft',
      created_by: params.uid,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapInvoice(data as Record<string, unknown>);
}

export async function transitionB2BInvoiceStatus(params: {
  invoiceId: string;
  nextStatus: 'sent' | 'confirmed' | 'disputed' | 'void';
  disputeReason?: string;
}): Promise<B2BInvoice> {
  const update: Record<string, unknown> = { status: params.nextStatus };
  if (params.nextStatus === 'disputed') {
    update.dispute_reason = (params.disputeReason || '').trim().slice(0, 500) || null;
  }
  const { data, error } = await supabase
    .from('b2b_invoices')
    .update(update)
    .eq('id', params.invoiceId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapInvoice(data as Record<string, unknown>);
}

export async function loadInvoiceDetails(invoiceId: string): Promise<{
  comments: B2BInvoiceComment[];
  attachments: B2BInvoiceAttachment[];
  audit: B2BAuditEntry[];
}> {
  const [cRes, aRes, logRes] = await Promise.all([
    supabase
      .from('b2b_invoice_comments')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('b2b_invoice_attachments')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false }),
    supabase
      .from('b2b_audit_log')
      .select('*')
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false }),
  ]);

  if (cRes.error) throw new Error(cRes.error.message);
  if (aRes.error) throw new Error(aRes.error.message);
  if (logRes.error) throw new Error(logRes.error.message);

  return {
    comments: (cRes.data || []).map((r) => ({
      id: String(r.id),
      invoiceId: String(r.invoice_id),
      authorBusinessId: String(r.author_business_id),
      authorUserId: String(r.author_user_id),
      body: String(r.body),
      createdAt: String(r.created_at),
    })),
    attachments: (aRes.data || []).map((r) => ({
      id: String(r.id),
      invoiceId: String(r.invoice_id),
      uploadedByBusinessId: String(r.uploaded_by_business_id),
      uploadedByUserId: String(r.uploaded_by_user_id),
      attachmentType: r.attachment_type as B2BAttachmentType,
      fileName: String(r.file_name),
      mimeType: String(r.mime_type),
      fileSize: Number(r.file_size) || 0,
      storagePath: String(r.storage_path),
      note: r.note ? String(r.note) : undefined,
      createdAt: String(r.created_at),
    })),
    audit: (logRes.data || []).map((r) => ({
      id: String(r.id),
      entityType: r.entity_type as B2BAuditEntry['entityType'],
      entityId: String(r.entity_id),
      invoiceId: r.invoice_id ? String(r.invoice_id) : null,
      connectionId: r.connection_id ? String(r.connection_id) : null,
      senderBusinessId: r.sender_business_id ? String(r.sender_business_id) : null,
      receiverBusinessId: r.receiver_business_id ? String(r.receiver_business_id) : null,
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      action: String(r.action),
      summary: String(r.summary),
      changes: (r.changes as Record<string, unknown>) || {},
      createdAt: String(r.created_at),
    })),
  };
}

export async function addInvoiceComment(params: {
  invoiceId: string;
  authorBusinessId: string;
  authorUserId: string;
  body: string;
}): Promise<B2BInvoiceComment> {
  const { data, error } = await supabase
    .from('b2b_invoice_comments')
    .insert({
      invoice_id: params.invoiceId,
      author_business_id: params.authorBusinessId,
      author_user_id: params.authorUserId,
      body: params.body.trim().slice(0, 2000),
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return {
    id: String(data.id),
    invoiceId: String(data.invoice_id),
    authorBusinessId: String(data.author_business_id),
    authorUserId: String(data.author_user_id),
    body: String(data.body),
    createdAt: String(data.created_at),
  };
}

export async function uploadInvoiceAttachment(params: {
  invoiceId: string;
  businessId: string;
  userId: string;
  attachmentType: B2BAttachmentType;
  file: File;
  note?: string;
}): Promise<B2BInvoiceAttachment> {
  if (!ALLOWED_B2B_ATTACHMENT_TYPES.has(params.file.type)) {
    throw new Error('Only PDF, JPG, PNG, and WebP files are allowed.');
  }
  if (params.file.size > MAX_B2B_ATTACHMENT_BYTES) {
    throw new Error('Attachment must be 5 MB or smaller.');
  }

  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140);
  const attachId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `att-${Date.now()}`;
  const storagePath = `${params.invoiceId}/${params.userId}-${attachId}-${safeName}`;

  const { error: upErr } = await supabase.storage
    .from(B2B_ATTACHMENTS_BUCKET)
    .upload(storagePath, params.file, { contentType: params.file.type, upsert: false });
  if (upErr) throw new Error(upErr.message);

  const { data, error: metaErr } = await supabase
    .from('b2b_invoice_attachments')
    .insert({
      id: attachId,
      invoice_id: params.invoiceId,
      uploaded_by_business_id: params.businessId,
      uploaded_by_user_id: params.userId,
      attachment_type: params.attachmentType,
      file_name: safeName,
      mime_type: params.file.type,
      file_size: params.file.size,
      storage_path: storagePath,
      note: params.note?.trim() ? params.note.trim().slice(0, 300) : null,
    })
    .select('*')
    .single();

  if (metaErr || !data) {
    await supabase.storage.from(B2B_ATTACHMENTS_BUCKET).remove([storagePath]).catch(() => undefined);
    throw new Error(metaErr?.message || 'Could not save attachment record.');
  }

  return {
    id: String(data.id),
    invoiceId: String(data.invoice_id),
    uploadedByBusinessId: String(data.uploaded_by_business_id),
    uploadedByUserId: String(data.uploaded_by_user_id),
    attachmentType: data.attachment_type as B2BAttachmentType,
    fileName: String(data.file_name),
    mimeType: String(data.mime_type),
    fileSize: Number(data.file_size),
    storagePath: String(data.storage_path),
    note: data.note ? String(data.note) : undefined,
    createdAt: String(data.created_at),
  };
}

export async function getB2BAttachmentSignedUrl(storagePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(B2B_ATTACHMENTS_BUCKET)
    .createSignedUrl(storagePath, 120);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
