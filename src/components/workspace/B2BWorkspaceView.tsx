import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  FilePlus2,
  FileText,
  History,
  Info,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { CURRENCY_LIST, formatCurrency, formatDateShort, formatDateTime } from '@/src/lib/currency';
import {
  addInvoiceComment,
  computeB2BInvoiceTotals,
  createB2BDraftInvoice,
  deleteB2BDraftInvoice,
  getB2BAttachmentSignedUrl,
  loadB2BWorkspaceData,
  loadInvoiceDetails,
  reconnectB2BConnection,
  saveBusinessProfile,
  sendB2BInvite,
  transitionB2BInvoiceStatus,
  updateB2BConnectionStatus,
  uploadInvoiceAttachment,
  type B2BAttachmentType,
  type B2BAuditEntry,
  type B2BBusiness,
  type B2BConnection,
  type B2BInvoice,
  type B2BInvoiceAttachment,
  type B2BInvoiceComment,
  type B2BInvoiceLineItem,
} from '@/src/lib/b2bWorkspace';
import type { CountryCode, CurrencyCode, UserProfile } from '@/src/types';

interface B2BWorkspaceViewProps {
  profile: UserProfile;
  onToast: (message: string) => void;
}

type B2BSubTab = 'invoices' | 'partners' | 'history' | 'profile';

const STATUS_BADGE: Record<B2BInvoice['status'], string> = {
  draft: 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]',
  sent: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  confirmed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  disputed: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  void: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400',
};

function makeId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `li-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function B2BWorkspaceView({ profile, onToast }: B2BWorkspaceViewProps) {
  const [subTab, setSubTab] = useState<B2BSubTab>('invoices');
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [business, setBusiness] = useState<B2BBusiness | null>(null);
  const [partners, setPartners] = useState<
    Record<string, Pick<B2BBusiness, 'id' | 'legalName' | 'contactEmail' | 'countryCode' | 'taxId'>>
  >({});
  const [connections, setConnections] = useState<B2BConnection[]>([]);
  const [invoices, setInvoices] = useState<B2BInvoice[]>([]);
  const [auditLog, setAuditLog] = useState<B2BAuditEntry[]>([]);

  // Business profile form
  const [bizName, setBizName] = useState(profile.displayName || '');
  const [bizEmail, setBizEmail] = useState(profile.email || '');
  const [bizTaxId, setBizTaxId] = useState('');
  const [bizCountry, setBizCountry] = useState<CountryCode | ''>(profile.countryCode || '');
  const [bizCurrency, setBizCurrency] = useState<CurrencyCode | ''>(profile.defaultCurrency || '');
  const [bizAddress, setBizAddress] = useState('');
  const [bizSaving, setBizSaving] = useState(false);

  // Invite form
  const [inviteTarget, setInviteTarget] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);

  // New Draft Invoice form
  const [createOpen, setCreateOpen] = useState(false);
  const [invConnectionId, setInvConnectionId] = useState('');
  const [invNumber, setInvNumber] = useState(`INV-${new Date().getFullYear()}-001`);
  const [invTitle, setInvTitle] = useState('');
  const [invIssueDate, setInvIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [invDueDate, setInvDueDate] = useState(
    new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [invVatRate, setInvVatRate] = useState('0');
  const [invWhtRate, setInvWhtRate] = useState('0');
  const [invTaxNote, setInvTaxNote] = useState('');
  const [invLines, setInvLines] = useState<B2BInvoiceLineItem[]>([
    { id: makeId(), description: '', quantity: 1, unitPrice: 0 },
  ]);
  const [invSaving, setInvSaving] = useState(false);

  // Selected Invoice detail modal
  const [selectedInvoice, setSelectedInvoice] = useState<B2BInvoice | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [comments, setComments] = useState<B2BInvoiceComment[]>([]);
  const [attachments, setAttachments] = useState<B2BInvoiceAttachment[]>([]);
  const [invoiceAudit, setInvoiceAudit] = useState<B2BAuditEntry[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [disputeMode, setDisputeMode] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [attachType, setAttachType] = useState<B2BAttachmentType>('receipt');
  const [attachNote, setAttachNote] = useState('');
  const [confirmDeleteDraft, setConfirmDeleteDraft] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const attachFileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const data = await loadB2BWorkspaceData(profile.uid);
      setSchemaReady(data.schemaReady);
      setBusiness(data.business);
      setPartners(data.partners);
      setConnections(data.connections);
      setInvoices(data.invoices);
      setAuditLog(data.auditLog);
      if (data.business) {
        setBizName(data.business.legalName);
        setBizEmail(data.business.contactEmail);
        setBizTaxId(data.business.taxId || '');
        setBizCountry(data.business.countryCode);
        setBizCurrency(data.business.defaultCurrency);
        setBizAddress(data.business.address || '');
      }
      const firstAccepted = data.connections.find((c) => c.status === 'accepted');
      if (firstAccepted && !invConnectionId) {
        setInvConnectionId(firstAccepted.id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [profile.uid]);

  const acceptedConnections = useMemo(
    () => connections.filter((c) => c.status === 'accepted'),
    [connections]
  );

  const pendingIncomingCount = useMemo(
    () =>
      connections.filter(
        (c) =>
          c.status === 'pending' &&
          (c.requestedBy
            ? c.requestedBy !== profile.uid
            : Boolean(business && c.recipientBusinessId === business.id))
      ).length,
    [connections, business, profile.uid]
  );

  const draftTotals = useMemo(
    () => computeB2BInvoiceTotals(invLines, Number(invVatRate) || 0, Number(invWhtRate) || 0),
    [invLines, invVatRate, invWhtRate]
  );

  const openInvoiceDetail = async (inv: B2BInvoice) => {
    setSelectedInvoice(inv);
    setDisputeMode(false);
    setDisputeReason('');
    setConfirmDeleteDraft(false);
    setDetailLoading(true);
    try {
      const d = await loadInvoiceDetails(inv.id);
      setComments(d.comments);
      setAttachments(d.attachments);
      setInvoiceAudit(d.audit);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load invoice details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bizName.trim().length < 2) {
      onToast('Please enter your business legal name.');
      return;
    }
    if (!bizCountry || !bizCurrency) {
      onToast('Please select your country and currency in Settings first.');
      return;
    }
    setBizSaving(true);
    try {
      const saved = await saveBusinessProfile({
        uid: profile.uid,
        existingId: business?.id,
        legalName: bizName,
        contactEmail: bizEmail,
        taxId: bizTaxId,
        countryCode: bizCountry,
        defaultCurrency: bizCurrency,
        address: bizAddress,
      });
      setBusiness(saved);
      onToast('Business profile saved.');
      setSubTab('partners');
      await refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save business profile.');
    } finally {
      setBizSaving(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    if (!inviteTarget.trim()) {
      onToast('Enter the partner business email or invite code.');
      return;
    }
    setInviteBusy(true);
    try {
      const res = await sendB2BInvite({
        requesterBusinessId: business.id,
        targetIdentifier: inviteTarget,
        note: inviteNote,
      });
      setInviteTarget('');
      setInviteNote('');
      onToast(res.message);
      await refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invitation failed.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleConnectionDecision = async (
    conn: B2BConnection,
    status: 'accepted' | 'declined' | 'revoked'
  ) => {
    try {
      await updateB2BConnectionStatus(conn.id, status);
      onToast(
        status === 'accepted'
          ? 'Connection accepted! You can now share invoices.'
          : status === 'declined'
            ? 'Invitation declined.'
            : 'Connection revoked.'
      );
      await refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update connection.');
    }
  };

  const handleReconnect = async (conn: B2BConnection) => {
    try {
      await reconnectB2BConnection(conn.id, profile.uid);
      onToast('Reconnection invitation sent. Waiting for partner to accept.');
      await refresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not send reconnection invitation.');
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    const conn = acceptedConnections.find((c) => c.id === invConnectionId);
    if (!conn) {
      onToast('Select an accepted partner business first.');
      return;
    }
    const receiverBusinessId =
      conn.requesterBusinessId === business.id
        ? conn.recipientBusinessId
        : conn.requesterBusinessId;

    const cleanLines = invLines.filter((l) => l.description.trim() && l.quantity > 0);
    if (cleanLines.length === 0) {
      onToast('Add at least one line item with a description and quantity.');
      return;
    }
    setInvSaving(true);
    try {
      const created = await createB2BDraftInvoice({
        uid: profile.uid,
        connectionId: conn.id,
        senderBusinessId: business.id,
        receiverBusinessId,
        invoiceNumber: invNumber,
        title: invTitle || `Invoice ${invNumber}`,
        currency: business.defaultCurrency,
        issueDate: invIssueDate,
        dueDate: invDueDate,
        lineItems: cleanLines,
        vatRate: Number(invVatRate) || 0,
        whtRate: Number(invWhtRate) || 0,
        taxNote: invTaxNote,
      });
      setInvoices((prev) => [created, ...prev]);
      setCreateOpen(false);
      setInvTitle('');
      setInvTaxNote('');
      setInvLines([{ id: makeId(), description: '', quantity: 1, unitPrice: 0 }]);
      onToast('Private draft invoice created. Send it when ready.');
      await openInvoiceDetail(created);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create invoice.');
    } finally {
      setInvSaving(false);
    }
  };

  const handleInvoiceTransition = async (
    nextStatus: 'sent' | 'confirmed' | 'disputed' | 'void'
  ) => {
    if (!selectedInvoice) return;
    if (nextStatus === 'disputed' && disputeReason.trim().length < 5) {
      onToast('Please enter a short reason for disputing this invoice.');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await transitionB2BInvoiceStatus({
        invoiceId: selectedInvoice.id,
        nextStatus,
        disputeReason: nextStatus === 'disputed' ? disputeReason : undefined,
      });
      setSelectedInvoice(updated);
      setInvoices((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setDisputeMode(false);
      setDisputeReason('');
      const d = await loadInvoiceDetails(updated.id);
      setInvoiceAudit(d.audit);
      onToast(`Invoice marked ${nextStatus}. Change recorded in audit history.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update invoice status.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!selectedInvoice || selectedInvoice.status !== 'draft') return;
    setActionBusy(true);
    try {
      await deleteB2BDraftInvoice(selectedInvoice.id);
      setInvoices((prev) => prev.filter((i) => i.id !== selectedInvoice.id));
      setAuditLog((prev) => prev.filter((a) => a.invoiceId !== selectedInvoice.id));
      setSelectedInvoice(null);
      setConfirmDeleteDraft(false);
      onToast('Draft invoice deleted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete draft invoice.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice || !business || !commentBody.trim()) return;
    setActionBusy(true);
    try {
      const added = await addInvoiceComment({
        invoiceId: selectedInvoice.id,
        authorBusinessId: business.id,
        authorUserId: profile.uid,
        body: commentBody,
      });
      setComments((prev) => [...prev, added]);
      setCommentBody('');
      const d = await loadInvoiceDetails(selectedInvoice.id);
      setInvoiceAudit(d.audit);
      onToast('Comment posted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAttachmentUpload = async (file: File | null) => {
    if (!file || !selectedInvoice || !business) return;
    setActionBusy(true);
    try {
      const uploaded = await uploadInvoiceAttachment({
        invoiceId: selectedInvoice.id,
        businessId: business.id,
        userId: profile.uid,
        attachmentType: attachType,
        file,
        note: attachNote,
      });
      setAttachments((prev) => [uploaded, ...prev]);
      setAttachNote('');
      if (attachFileRef.current) attachFileRef.current.value = '';
      const d = await loadInvoiceDetails(selectedInvoice.id);
      setInvoiceAudit(d.audit);
      onToast(`${attachType.replace('_', ' ')} attached privately.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenAttachment = async (att: B2BInvoiceAttachment) => {
    const url = await getB2BAttachmentSignedUrl(att.storagePath);
    if (!url) {
      onToast('Could not generate secure download link.');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const partnerName = (bizId: string) => partners[bizId]?.legalName || 'Connected Business';

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-52 bg-[var(--bg-panel-subtle)] rounded-full" />
        <div className="h-64 bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-hairline)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Mutual-Consent Collaboration
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
            B2B Workspace
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Invite partner businesses, exchange invoices with VAT &amp; withholding tax, attach credit notes and receipts, and track every change.
          </p>
        </div>
        {business && acceptedConnections.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setInvConnectionId(acceptedConnections[0].id);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer self-start sm:self-auto"
          >
            <FilePlus2 className="w-4 h-4" />
            New invoice
          </button>
        )}
      </div>

      {/* Isolation notice */}
      <div className="noryva-card p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="w-5 h-5 text-[var(--text-primary)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[var(--text-primary)]">Strict privacy between businesses:</strong>{' '}
          Both businesses must accept an invitation before anything is shared. Draft invoices stay private to the sender, receivers can confirm, dispute, or comment without altering invoice totals, and every change is logged permanently.
        </p>
      </div>

      {!schemaReady && (
        <div className="noryva-card p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
          <Info className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[var(--text-primary)]">Database setup pending:</strong> Run{' '}
            <code className="px-1.5 py-0.5 rounded bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]">
              docs/B2B_WORKSPACE_SQL.sql
            </code>{' '}
            in Supabase SQL Editor to enable mutual-consent B2B tables, row-level security, audit triggers, and private attachments.
          </p>
        </div>
      )}

      {/* First-run Business Profile gate */}
      {!business && schemaReady && (
        <form onSubmit={handleSaveBusiness} className="noryva-card p-5 sm:p-6 space-y-4 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[var(--text-primary)]" />
            <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Create your B2B Business Profile to get started
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            This profile gives your business a unique invite code so partners can connect with your consent. Never enter your BVN or bank passwords.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Business legal name</span>
              <input
                required
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                placeholder="e.g. Harbor Advisory Ltd"
                className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Business email (used for invites)</span>
              <input
                required
                type="email"
                value={bizEmail}
                onChange={(e) => setBizEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Tax ID / TIN (optional)</span>
              <input
                value={bizTaxId}
                onChange={(e) => setBizTaxId(e.target.value)}
                placeholder="Never enter BVN"
                className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Default currency</span>
              <select
                required
                value={bizCurrency}
                onChange={(e) => setBizCurrency(e.target.value as CurrencyCode | '')}
                className="w-full h-11 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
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
          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Business address (optional)</span>
            <input
              value={bizAddress}
              onChange={(e) => setBizAddress(e.target.value)}
              className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={bizSaving}
            className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer disabled:opacity-60"
          >
            {bizSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Create business profile
          </button>
        </form>
      )}

      {business && (
        <>
          {/* Sub-navigation pills */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['invoices', `Invoices (${invoices.length})`],
                [
                  'partners',
                  `Partners & Invites (${acceptedConnections.length}${pendingIncomingCount > 0 ? ` · ${pendingIncomingCount} new` : ''})`,
                ],
                ['history', `Audit History (${auditLog.length})`],
                ['profile', 'Business Profile'],
              ] as Array<[B2BSubTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                  subTab === key
                    ? 'bg-[#0D1326] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                    : 'bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* INVOICES */}
          {subTab === 'invoices' && (
            <div className="noryva-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  Shared Invoices
                </h2>
                <span className="text-xs text-[var(--text-secondary)]">
                  VAT &amp; WHT figures are estimates/inputs — verify rates with your local tax authority.
                </span>
              </div>

              {invoices.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <FileText className="w-7 h-7 text-[var(--text-secondary)] mx-auto" />
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    No B2B invoices yet
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                    {acceptedConnections.length === 0
                      ? 'Invite a partner business and wait for mutual acceptance under Partners & Invites.'
                      : 'Click "New invoice" to create a private draft with VAT and withholding tax.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-5 sm:mx-0 px-5 sm:px-0">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      <tr>
                        <th className="py-2.5 pr-3 font-semibold">Invoice</th>
                        <th className="py-2.5 pr-3 font-semibold">Counterparty</th>
                        <th className="py-2.5 pr-3 font-semibold">Due</th>
                        <th className="py-2.5 pr-3 font-semibold text-right">VAT</th>
                        <th className="py-2.5 pr-3 font-semibold text-right">WHT</th>
                        <th className="py-2.5 pr-3 font-semibold text-right">Net Payable</th>
                        <th className="py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {invoices.map((inv) => {
                        const isSender = inv.senderBusinessId === business.id;
                        const counterparty = partnerName(
                          isSender ? inv.receiverBusinessId : inv.senderBusinessId
                        );
                        return (
                          <tr
                            key={inv.id}
                            onClick={() => openInvoiceDetail(inv)}
                            className="hover:bg-[var(--bg-panel-subtle)] cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 pr-3">
                              <p className="font-bold text-[var(--text-primary)]">{inv.invoiceNumber}</p>
                              <p className="text-[11px] text-[var(--text-secondary)] truncate max-w-[180px]">
                                {inv.title}
                              </p>
                            </td>
                            <td className="py-3.5 pr-3">
                              <p className="font-semibold text-[var(--text-primary)]">{counterparty}</p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {isSender ? 'Outgoing' : 'Incoming'}
                              </p>
                            </td>
                            <td className="py-3.5 pr-3 tabular-nums whitespace-nowrap">
                              {formatDateShort(inv.dueDate)}
                            </td>
                            <td className="py-3.5 pr-3 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(inv.vatAmount, inv.currency)} ({inv.vatRate}%)
                            </td>
                            <td className="py-3.5 pr-3 text-right tabular-nums whitespace-nowrap">
                              {formatCurrency(inv.whtAmount, inv.currency)} ({inv.whtRate}%)
                            </td>
                            <td className="py-3.5 pr-3 text-right font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                              {formatCurrency(inv.netPayable, inv.currency)}
                            </td>
                            <td className="py-3.5">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold capitalize ${STATUS_BADGE[inv.status]}`}
                              >
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* PARTNERS & INVITES */}
          {subTab === 'partners' && (
            <div className="space-y-4">
              <div className="noryva-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Your Business Invite Code
                  </p>
                  <p className="font-display text-xl font-extrabold text-[var(--text-primary)] tracking-wider mt-0.5 tabular-nums">
                    {business.inviteCode}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Share this code (or {business.contactEmail}) with partners you want to connect with.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(business.inviteCode);
                    onToast('Invite code copied.');
                  }}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-bold text-[var(--text-primary)] cursor-pointer self-start sm:self-auto"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy code
                </button>
              </div>

              <form onSubmit={handleSendInvite} className="noryva-card p-5 sm:p-6 space-y-3">
                <h2 className="font-display text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                  <UserPlus className="w-4 h-4" />
                  Invite a Partner Business
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={inviteTarget}
                    onChange={(e) => setInviteTarget(e.target.value)}
                    placeholder="Partner business email or invite code"
                    className="h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                  />
                  <input
                    value={inviteNote}
                    onChange={(e) => setInviteNote(e.target.value)}
                    placeholder="Optional note (e.g. Monthly consulting invoices)"
                    className="h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer disabled:opacity-60"
                >
                  {inviteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Send invitation
                </button>
              </form>

              <div className="noryva-card p-5 sm:p-6 space-y-3">
                <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  Connections &amp; Invitations
                </h2>
                {connections.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-4">
                    No connections yet. Send an invitation above to start sharing invoices securely.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {connections.map((conn) => {
                      const isOriginalRecipient = conn.recipientBusinessId === business.id;
                      const otherBiz = isOriginalRecipient ? conn.requesterBusiness : conn.recipientBusiness;
                      const isIncoming = conn.requestedBy
                        ? conn.requestedBy !== profile.uid
                        : isOriginalRecipient;
                      const isPartnerDeleted = Boolean(otherBiz?.legalName?.includes('(Account deleted)'));
                      return (
                        <li
                          key={conn.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-bold text-[var(--text-primary)]">
                              {otherBiz?.legalName || 'Partner Business'}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                              {otherBiz?.contactEmail || ''} · {isIncoming ? 'Incoming invite' : 'Sent invite'} · Status:{' '}
                              <strong className="capitalize text-[var(--text-primary)]">
                                {conn.status}
                              </strong>
                            </p>
                            {conn.inviteNote && (
                              <p className="text-xs text-[var(--text-secondary)] mt-0.5 italic">
                                &ldquo;{conn.inviteNote}&rdquo;
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {conn.status === 'pending' && isIncoming && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleConnectionDecision(conn, 'accepted')}
                                  className="px-4 min-h-[36px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold cursor-pointer"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConnectionDecision(conn, 'declined')}
                                  className="px-3.5 min-h-[36px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                                >
                                  Decline
                                </button>
                              </>
                            )}
                            {conn.status === 'pending' && !isIncoming && (
                              <span className="text-xs text-[var(--text-secondary)] font-semibold">
                                Awaiting partner
                              </span>
                            )}
                            {conn.status === 'accepted' && (
                              <button
                                type="button"
                                onClick={() => handleConnectionDecision(conn, 'revoked')}
                                className="px-3.5 min-h-[36px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--accent-danger)] cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                            {(conn.status === 'declined' || conn.status === 'revoked') && !isPartnerDeleted && (
                              <button
                                type="button"
                                onClick={() => handleReconnect(conn)}
                                className="px-4 min-h-[36px] rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                              >
                                Reconnect
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* IMMUTABLE AUDIT HISTORY */}
          {subTab === 'history' && (
            <div className="noryva-card p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--text-primary)]" />
                <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  Change History (Read-Only Audit Trail)
                </h2>
              </div>
              {auditLog.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-4">
                  No B2B activity recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {auditLog.map((entry) => (
                    <li key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">{entry.summary}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] uppercase tracking-wide mt-0.5">
                          {entry.entityType} · {entry.action.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* BUSINESS PROFILE */}
          {subTab === 'profile' && (
            <form onSubmit={handleSaveBusiness} className="noryva-card p-5 sm:p-6 space-y-4 max-w-2xl">
              <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                Business Profile Settings
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Legal name</span>
                  <input
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Contact email</span>
                  <input
                    required
                    type="email"
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Tax ID / TIN (optional)</span>
                  <input
                    value={bizTaxId}
                    onChange={(e) => setBizTaxId(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Default currency</span>
                  <select
                    required
                    value={bizCurrency}
                    onChange={(e) => setBizCurrency(e.target.value as CurrencyCode | '')}
                    className="w-full h-11 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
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
              <label className="block">
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">Address (optional)</span>
                <input
                  value={bizAddress}
                  onChange={(e) => setBizAddress(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-sm"
                />
              </label>
              <button
                type="submit"
                disabled={bizSaving}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer disabled:opacity-60"
              >
                {bizSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save business profile
              </button>
            </form>
          )}
        </>
      )}

      {/* CREATE DRAFT INVOICE MODAL */}
      {createOpen && business && (
        <div className="fixed inset-0 z-50 bg-black/70 p-4 flex items-center justify-center" role="dialog" aria-modal="true">
          <form
            onSubmit={handleCreateDraft}
            className="w-full max-w-2xl max-h-[92vh] bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-hairline)] overflow-hidden flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                New Draft Invoice (Private Until Sent)
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">Partner business</span>
                  <select
                    required
                    value={invConnectionId}
                    onChange={(e) => setInvConnectionId(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]"
                  >
                    {acceptedConnections.map((c) => {
                      const other =
                        c.requesterBusinessId === business.id
                          ? c.recipientBusiness
                          : c.requesterBusiness;
                      return (
                        <option key={c.id} value={c.id}>
                          {other?.legalName || 'Partner Business'}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">Invoice number</span>
                  <input
                    required
                    value={invNumber}
                    onChange={(e) => setInvNumber(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">Description / title</span>
                  <input
                    required
                    value={invTitle}
                    onChange={(e) => setInvTitle(e.target.value)}
                    placeholder="e.g. Q1 Advisory Services"
                    className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]"
                  />
                </label>
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">Issue date</span>
                  <input
                    type="date"
                    required
                    value={invIssueDate}
                    onChange={(e) => setInvIssueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">Due date</span>
                  <input
                    type="date"
                    required
                    value={invDueDate}
                    onChange={(e) => setInvDueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] tabular-nums"
                  />
                </label>
              </div>

              {/* Line items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--text-primary)]">Line items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setInvLines((prev) => [
                        ...prev,
                        { id: makeId(), description: '', quantity: 1, unitPrice: 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add item
                  </button>
                </div>
                {invLines.map((line) => (
                  <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      className="col-span-6 h-10 px-3 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]"
                      placeholder="Item description"
                      value={line.description}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l))
                        )
                      }
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="col-span-2 h-10 px-2 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-right tabular-nums"
                      value={line.quantity}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l) =>
                            l.id === line.id ? { ...l, quantity: Number(e.target.value) || 0 } : l
                          )
                        )
                      }
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="col-span-3 h-10 px-2 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-right tabular-nums"
                      placeholder="Unit price"
                      value={line.unitPrice || ''}
                      onChange={(e) =>
                        setInvLines((prev) =>
                          prev.map((l) =>
                            l.id === line.id ? { ...l, unitPrice: Number(e.target.value) || 0 } : l
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      disabled={invLines.length === 1}
                      onClick={() => setInvLines((prev) => prev.filter((l) => l.id !== line.id))}
                      className="col-span-1 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] disabled:opacity-30 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* VAT & WHT */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[var(--bg-panel-subtle)] p-3.5">
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">
                    VAT rate (%)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={invVatRate}
                    onChange={(e) => setInvVatRate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Withholding tax (WHT) rate (%)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={invWhtRate}
                    onChange={(e) => setInvWhtRate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] tabular-nums"
                  />
                </label>
                <p className="sm:col-span-2 text-[11px] text-[var(--text-secondary)]">
                  Enter the applicable rate for this contract and verify statutory VAT/WHT rates with your local tax authority.
                </p>
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 tabular-nums">
                  <div>
                    <span className="text-[10px] text-[var(--text-secondary)]">Subtotal</span>
                    <p className="font-bold">{formatCurrency(draftTotals.subtotal, business.defaultCurrency)}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-secondary)]">VAT ({invVatRate || 0}%)</span>
                    <p className="font-bold">{formatCurrency(draftTotals.vatAmount, business.defaultCurrency)}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-secondary)]">WHT ({invWhtRate || 0}%)</span>
                    <p className="font-bold">−{formatCurrency(draftTotals.whtAmount, business.defaultCurrency)}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--text-secondary)]">Net payable</span>
                    <p className="font-extrabold text-[var(--text-primary)]">
                      {formatCurrency(draftTotals.netPayable, business.defaultCurrency)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 min-h-[40px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={invSaving}
                className="px-5 min-h-[40px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer disabled:opacity-60"
              >
                {invSaving ? 'Saving...' : 'Save private draft'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVOICE DETAIL MODAL */}
      {selectedInvoice && business && (
        <div className="fixed inset-0 z-50 bg-black/70 p-4 flex items-center justify-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl max-h-[92vh] bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-hairline)] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-extrabold text-[var(--text-primary)] truncate">
                    {selectedInvoice.invoiceNumber} — {selectedInvoice.title}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${STATUS_BADGE[selectedInvoice.status]}`}
                  >
                    {selectedInvoice.status}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {partnerName(selectedInvoice.senderBusinessId)} → {partnerName(selectedInvoice.receiverBusinessId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                aria-label="Close invoice detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

              {(() => {
              const invConn = connections.find((c) => c.id === selectedInvoice.connectionId);
              const isConnectionActive = invConn?.status === 'accepted';
              const isReadOnlyArchive = !isConnectionActive && selectedInvoice.status !== 'draft';
              return (
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {isReadOnlyArchive && (
                <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-3 flex items-start gap-2 text-[var(--text-secondary)]">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-[var(--text-primary)]" />
                  <p>
                    <strong className="text-[var(--text-primary)]">Read-only archive:</strong>{' '}
                    {invConn?.status === 'pending'
                      ? 'Reconnection is pending partner acceptance. Shared invoices, credit notes, receipts, and history remain viewable, and edits resume once accepted.'
                      : 'This connection was revoked. Shared invoices, credit notes, receipts, and history remain viewable for tax records, but new edits, comments, and uploads are disabled.'}
                  </p>
                </div>
              )}
              {/* Totals breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-2xl bg-[var(--bg-panel-subtle)] p-4 tabular-nums">
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Subtotal</span>
                  <p className="font-bold mt-0.5">{formatCurrency(selectedInvoice.subtotal, selectedInvoice.currency)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">VAT ({selectedInvoice.vatRate}%)</span>
                  <p className="font-bold mt-0.5">{formatCurrency(selectedInvoice.vatAmount, selectedInvoice.currency)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Gross Total</span>
                  <p className="font-bold mt-0.5">{formatCurrency(selectedInvoice.grossTotal, selectedInvoice.currency)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">WHT ({selectedInvoice.whtRate}%)</span>
                  <p className="font-bold mt-0.5">−{formatCurrency(selectedInvoice.whtAmount, selectedInvoice.currency)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Net Payable</span>
                  <p className="font-extrabold text-sm text-[var(--text-primary)] mt-0.5">
                    {formatCurrency(selectedInvoice.netPayable, selectedInvoice.currency)}
                  </p>
                </div>
              </div>

              {selectedInvoice.disputeReason && (
                <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-3 flex items-start gap-2 text-rose-700 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    <strong>Dispute reason:</strong> {selectedInvoice.disputeReason}
                  </p>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {isConnectionActive &&
                  selectedInvoice.senderBusinessId === business.id &&
                  (selectedInvoice.status === 'draft' || selectedInvoice.status === 'disputed') && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleInvoiceTransition('sent')}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send to partner
                    </button>
                  )}

                {isConnectionActive &&
                  selectedInvoice.receiverBusinessId === business.id &&
                  selectedInvoice.status === 'sent' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleInvoiceTransition('confirmed')}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirm invoice
                    </button>
                  )}

                {isConnectionActive &&
                  selectedInvoice.receiverBusinessId === business.id &&
                  (selectedInvoice.status === 'sent' || selectedInvoice.status === 'confirmed') && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setDisputeMode((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full border border-[var(--border-hairline)] text-xs font-bold text-rose-600 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Dispute
                    </button>
                  )}

                {isConnectionActive &&
                  selectedInvoice.senderBusinessId === business.id &&
                  (selectedInvoice.status === 'sent' || selectedInvoice.status === 'disputed') && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleInvoiceTransition('void')}
                      className="px-4 min-h-[38px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                    >
                      Void
                    </button>
                  )}

                {selectedInvoice.senderBusinessId === business.id &&
                  selectedInvoice.status === 'draft' &&
                  (confirmDeleteDraft ? (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleDeleteDraft}
                        className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setConfirmDeleteDraft(false)}
                        className="px-3.5 min-h-[38px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmDeleteDraft(true)}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full border border-[var(--border-hairline)] text-xs font-semibold text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete draft
                    </button>
                  ))}
              </div>

              {disputeMode && (
                <div className="rounded-2xl border border-rose-500/30 p-3 space-y-2">
                  <textarea
                    rows={2}
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Explain what needs correction (e.g. WHT rate mismatch or wrong quantity)..."
                    className="w-full p-2.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs"
                  />
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleInvoiceTransition('disputed')}
                    className="px-4 min-h-[34px] rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Submit dispute
                  </button>
                </div>
              )}

              {/* Attachments (Credit notes & receipts) */}
              <div className="space-y-2.5">
                <h3 className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5" /> Credit Notes &amp; Receipts
                </h3>
                {isConnectionActive && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={attachType}
                      onChange={(e) => setAttachType(e.target.value as B2BAttachmentType)}
                      className="h-9 px-3 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs"
                    >
                      <option value="receipt">Receipt</option>
                      <option value="credit_note">Credit Note</option>
                      <option value="supporting">Supporting Document</option>
                    </select>
                    <input
                      value={attachNote}
                      onChange={(e) => setAttachNote(e.target.value)}
                      placeholder="Optional note"
                      className="h-9 px-3 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs"
                    />
                    <input
                      ref={attachFileRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => handleAttachmentUpload(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => attachFileRef.current?.click()}
                      className="px-4 h-9 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs font-bold cursor-pointer"
                    >
                      Attach file
                    </button>
                  </div>
                )}
                {attachments.length > 0 && (
                  <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] px-3">
                    {attachments.map((att) => (
                      <li key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{att.fileName}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] capitalize">
                            {att.attachmentType.replace('_', ' ')} · {partnerName(att.uploadedByBusinessId)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenAttachment(att)}
                          className="px-3 py-1 rounded-full bg-[var(--bg-panel-subtle)] font-semibold cursor-pointer"
                        >
                          Open
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Comments thread */}
              <div className="space-y-2.5">
                <h3 className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" /> Comments
                </h3>
                {detailLoading ? (
                  <p className="text-[var(--text-secondary)]">Loading thread...</p>
                ) : comments.length === 0 ? (
                  <p className="text-[var(--text-secondary)]">No comments yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {comments.map((c) => (
                      <li key={c.id} className="rounded-2xl bg-[var(--bg-panel-subtle)] p-3">
                        <div className="flex justify-between gap-2 text-[11px] text-[var(--text-secondary)] mb-1">
                          <strong className="text-[var(--text-primary)]">
                            {partnerName(c.authorBusinessId)}
                          </strong>
                          <span className="tabular-nums">{formatDateTime(c.createdAt)}</span>
                        </div>
                        <p className="text-[var(--text-primary)]">{c.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {isConnectionActive && (
                  <form onSubmit={handleAddComment} className="flex gap-2">
                    <input
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Add a comment for your partner..."
                      className="flex-1 h-10 px-3.5 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy || !commentBody.trim()}
                      className="px-4 h-10 rounded-full bg-[#0D1326] text-white dark:bg-[#CCFF33] dark:text-[#111418] text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Post
                    </button>
                  </form>
                )}
              </div>

              {/* Invoice Change History */}
              <div className="space-y-2">
                <h3 className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" /> History of Every Change
                </h3>
                <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] px-3">
                  {invoiceAudit.map((entry) => (
                    <li key={entry.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-[var(--text-primary)]">{entry.summary}</span>
                      <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

export default B2BWorkspaceView;
