import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';

export type LegalPageType = 'privacy' | 'terms';

interface LegalPageProps {
  page: LegalPageType;
  onNavigate: (target: '/' | '/privacy' | '/terms' | '/help' | '/login' | '/feedback') => void;
}

const LAST_UPDATED = 'January 1, 2027';

export function LegalPage({ page, onNavigate }: LegalPageProps) {
  const isPrivacy = page === 'privacy';

  const handleLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: '/' | '/privacy' | '/terms' | '/help' | '/login' | '/feedback'
  ) => {
    e.preventDefault();
    onNavigate(target);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="sticky top-0 z-40 w-full bg-[var(--bg-header)] backdrop-blur-sm border-b border-[var(--border-hairline)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" onClick={(e) => handleLink(e, '/')} className="shrink-0">
            <BrandMark />
          </a>

          <div className="flex items-center gap-3 sm:gap-5">
            <a
              href="/privacy"
              onClick={(e) => handleLink(e, '/privacy')}
              className={`hidden sm:inline text-xs font-medium transition-colors ${
                isPrivacy
                  ? 'text-[var(--text-primary)] underline underline-offset-4'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLink(e, '/terms')}
              className={`hidden sm:inline text-xs font-medium transition-colors ${
                !isPrivacy
                  ? 'text-[var(--text-primary)] underline underline-offset-4'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Terms
            </a>
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="border-t-2 border-[var(--text-primary)] pt-6 mb-8">
          <p className="eyebrow-label mb-2">Noryva Legal</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-2">
            Last updated: {LAST_UPDATED} &middot; Effective for{' '}
            <a
              href="https://noryvawebsite.vercel.app"
              className="underline hover:text-[var(--text-primary)]"
            >
              noryvawebsite.vercel.app
            </a>
          </p>
        </div>

        {isPrivacy ? (
          <article className="space-y-8 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p className="text-[var(--text-primary)]">
              Noryva is owned and operated by{' '}
              <strong className="font-semibold">Michael Omotayo, Lagos, Nigeria</strong>. This
              Privacy Policy explains what information Noryva collects when you visit{' '}
              <span className="font-medium">noryvawebsite.vercel.app</span> or use our workspace,
              how we use and store it, which third-party services process it, and your rights under
              the Nigeria Data Protection Act (NDPA) 2023.
            </p>

            <nav aria-label="Privacy policy sections" className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-secondary)] p-4 sm:p-5">
              <p className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">On this page</p>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                <li><a href="#data-we-collect" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">1. Data we collect</a></li>
                <li><a href="#how-we-use-data" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">2. Why we use your data</a></li>
                <li><a href="#storage-security" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">3. Where it is stored</a></li>
                <li><a href="#third-parties" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">4. Third parties we share with</a></li>
                <li><a href="#retention" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">5. How long we keep data</a></li>
                <li><a href="#ndpa-rights" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">6. Your rights (NDPA 2023)</a></li>
                <li><a href="#delete-account" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">7. Deleting your account</a></li>
                <li><a href="#privacy-contact" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">8. Contact us</a></li>
              </ol>
            </nav>

            <section id="data-we-collect" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                1. Data we collect
              </h2>
              <p>We only collect data needed to operate your Noryva account and workspace:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-[var(--text-primary)]">Account &amp; email sign-up details:</strong>{' '}
                  Email address, encrypted password (managed by Supabase Auth), full name, selected
                  country, default reporting currency, user profile type (individual, freelancer,
                  entrepreneur, or MSME), and filing status.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Google sign-in details:</strong>{' '}
                  If you choose <em>Continue with Google</em>, Google shares your name, email
                  address, and optional profile photo URL with Supabase Auth. We do not request
                  access to your Gmail, Drive, Calendar, or Contacts.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Financial records you enter:</strong>{' '}
                  Income and expense entries (date, amount, currency, counterparty or vendor name,
                  category, payment method, verification status, deductibility tag, and optional
                  notes or receipt notes), saved tax estimate snapshots, and tax calendar reminders.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">AI assistant conversations:</strong>{' '}
                  Questions you send to the Noryva Assistant, its replies, the active rule version,
                  and the count of workspace records included in the summary context.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Usage, plan &amp; export records:</strong>{' '}
                  Trial point balance and ledger entries, subscription plan cadence and renewal
                  dates, export history (format, scope, record count, timestamp), and any priority
                  support request you submit (subject, category, message, email).
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Feedback submissions:</strong>{' '}
                  If you use our Feedback form, we collect the feedback type (Suggestion, Problem,
                  or Praise), star rating, your message, an optional email address if you choose to
                  share one, and your account ID if you are signed in.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Uploaded bank statements:</strong>{' '}
                  If you use Bank Statement Upload, we store the CSV, Excel, or PDF files you choose
                  to upload in private storage along with extracted dates, descriptions, money in,
                  money out, duplicate/unreadable flags, category/non-taxable tags (such as loans or
                  own transfers), review status, and whether you granted explicit AI consent.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">B2B Workspace records:</strong>{' '}
                  If you enable the B2B Workspace, we store your business profile (legal name,
                  contact email, optional Tax ID/TIN, country, currency, and address), mutual
                  connection invitations, shared invoices (line items, VAT, and withholding tax
                  inputs), comments, attached credit notes and receipts, and an immutable change
                  history (audit trail).
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Browser preferences:</strong>{' '}
                  Local theme preference (light or dark mode), resume-where-you-stopped workspace
                  navigation, unfinished form drafts tied to your account (cleared when saved or on
                  logout), and Supabase session tokens stored by your browser so you stay signed in.
                </li>
              </ul>
              <p>
                Noryva does <strong className="text-[var(--text-primary)]">not</strong> connect
                directly to your bank accounts, and we will{' '}
                <strong className="text-[var(--text-primary)]">never</strong> ask for your bank
                password, card PIN, OTP, card numbers, or BVN.
              </p>
            </section>

            <section id="how-we-use-data" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                2. Why we use your data
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Create, authenticate, and protect your account (including email confirmation).</li>
                <li>Display your income, expense, cash flow charts, and tax estimate calculations (including confirmed-only totals from uploaded bank statements).</li>
                <li>Flag duplicate or unreadable bank statement rows and separate non-taxable credits (such as loans, refunds, or own-account transfers) for your review.</li>
                <li>Enable mutual-consent B2B invoicing, VAT and withholding tax tracking, credit note/receipt attachments, comments, and immutable audit history.</li>
                <li>Generate CSV, PDF, and PNG exports (including quarterly and annual tax reports).</li>
                <li>Enforce plan entitlements and AI question quotas on the server.</li>
                <li>Answer questions you ask in the AI Assistant using aggregated summary totals.</li>
                <li>Respond to priority support requests and send account verification or reset emails.</li>
                <li>Review user feedback to fix bugs, improve usability, and plan product updates.</li>
              </ul>
              <p>
                We do not sell your personal or financial data to advertisers or data brokers.
              </p>
            </section>

            <section id="storage-security" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                3. Where your data is stored
              </h2>
              <p>
                Core account, profile, wallet, subscription, financial transaction, tax assessment,
                calendar, AI conversation, export, feedback, bank statement metadata, and B2B
                Workspace records are stored in{' '}
                <strong className="text-[var(--text-primary)]">Supabase PostgreSQL</strong> with
                Row Level Security (RLS) so each signed-in user can only access their own records.
                Uploaded bank statement files and B2B attachments (credit notes and receipts) are
                stored in private Supabase Storage buckets (<code>bank-statements</code> and{' '}
                <code>b2b-attachments</code>) accessed only through short-lived signed links. In the
                B2B Workspace, both businesses must accept an invitation before exchanging invoices,
                draft invoices remain private to the sender, and each business sees only what has
                been shared with it. Feedback submissions are locked down with RLS so users cannot
                read anyone else&apos;s feedback; only authorized administrators can view and resolve
                them via the admin console.
              </p>
              <p>
                Priority support tickets and basic server audit events are currently held in
                temporary server memory while persistent ticket storage is finalized.
              </p>
            </section>

            <section id="third-parties" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                4. Third parties that process your data
              </h2>
              <p>
                We rely on the following service providers to run Noryva:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-[var(--text-primary)]">Supabase:</strong> Provides user
                  authentication, PostgreSQL database storage, Row Level Security, and default
                  transactional email delivery.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Vercel:</strong> Hosts the web
                  application and runs Noryva&apos;s serverless API routes (standard request logs
                  such as IP address and request metadata may be processed by Vercel).
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Google (Sign-In / OAuth):</strong>{' '}
                  Authenticates users who select <em>Continue with Google</em>.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Google Gemini API (AI provider):</strong>{' '}
                  When you send a message to the Noryva Assistant, we send your question, recent
                  conversation context, and an aggregated snapshot (totals, top categories, review
                  count, tax estimate, and rule version)—not your raw bank files or password—to
                  generate an explanation. For <strong className="text-[var(--text-primary)]">Bank Statement Upload</strong>,
                  CSV and Excel files are parsed 100% locally in your browser with no AI provider
                  involved. Statement descriptions (with account, card, and ID digit sequences
                  masked) or PDF statement files are sent to Google Gemini API (configured with{' '}
                  <code>store: false</code>) <strong className="text-[var(--text-primary)]">only if you actively check the consent box</strong>{' '}
                  before running AI category suggestions or PDF extraction.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Email delivery / Custom SMTP provider:</strong>{' '}
                  Verification codes and password reset emails are currently sent via Supabase.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Paystack (payment provider):</strong>{' '}
                  Processes paid plan checkouts in USD. When you purchase a plan, Paystack receives
                  your email address, payment reference, plan amount, and currency, and collects
                  your payment method directly on Paystack&apos;s hosted checkout page. Noryva does
                  not store your card numbers or bank login credentials. Plans do not auto-renew.
                </li>
              </ul>
            </section>

            <section id="retention" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                5. How long we keep your data
              </h2>
              <p>
                Your account profile and financial records remain stored while your account is
                active so you can return to them across sessions and tax years. Individual income,
                expense, calendar entries, and uploaded bank statement files (together with their
                unconfirmed staging rows) can be deleted directly inside the workspace at any time.
                B2B Workspace audit trail entries are append-only and remain retained so both
                participating businesses have a reliable record of shared invoice changes.
              </p>
            </section>

            <section id="ndpa-rights" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                6. Your rights under the Nigeria Data Protection Act (NDPA) 2023
              </h2>
              <p>
                If you are in Nigeria (or otherwise covered by NDPA 2023), you have the right to:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Request access to the personal data we hold about you.</li>
                <li>Ask us to correct inaccurate or incomplete profile or record details.</li>
                <li>Request deletion of your personal data where there is no overriding legal requirement to keep it.</li>
                <li>Export your financial records in a portable format (CSV / PDF exports inside the app).</li>
                <li>Object to or restrict certain processing, or withdraw consent where processing relies on consent.</li>
                <li>
                  Lodge a complaint with the{' '}
                  <strong className="text-[var(--text-primary)]">
                    Nigeria Data Protection Commission (NDPC)
                  </strong>{' '}
                  if you believe your rights have not been respected.
                </li>
              </ul>
            </section>

            <section id="delete-account" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                7. How to delete your account
              </h2>
              <p>
                You can delete individual income entries, expense entries, and calendar reminders
                directly inside your Noryva workspace.
              </p>
              <p>
                There is currently no self-service &ldquo;Delete account&rdquo; button inside the
                app. To request full deletion of your Noryva account and associated database
                records, email the contact address below from the email registered to your account
                with the subject line <strong className="text-[var(--text-primary)]">Delete My Noryva Account</strong>.
              </p>
            </section>

            <section id="privacy-contact" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                8. Contact us
              </h2>
              <p>
                For privacy questions, NDPA requests, or account deletion, contact:
              </p>
              <p className="font-medium text-[var(--text-primary)]">
                Michael Omotayo (Noryva), Lagos, Nigeria
              </p>
              <p className="font-medium text-[var(--text-primary)]">
                <a href="mailto:ayomidelee11@gmail.com" className="underline underline-offset-4">
                  ayomidelee11@gmail.com
                </a>
              </p>
            </section>
          </article>
        ) : (
          <article className="space-y-8 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p className="text-[var(--text-primary)]">
              These Terms of Service govern your access to and use of Noryva, owned and operated by{' '}
              <strong className="font-semibold">Michael Omotayo, Lagos, Nigeria</strong>, at{' '}
              <span className="font-medium">noryvawebsite.vercel.app</span>. By creating an account
              or using Noryva, you agree to these terms. These terms are governed by the laws of
              the Federal Republic of Nigeria, and disputes go to Nigerian courts.
            </p>

            <nav aria-label="Terms sections" className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-secondary)] p-4 sm:p-5">
              <p className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">On this page</p>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                <li><a href="#subscriptions-billing" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">1. Subscriptions &amp; billing</a></li>
                <li><a href="#cancellation-refunds" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">2. Cancellation &amp; refunds</a></li>
                <li><a href="#tax-estimates" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">3. Estimates, not tax advice</a></li>
                <li><a href="#acceptable-use" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">4. Acceptable use</a></li>
                <li><a href="#ai-assistant" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">5. AI assistant limits</a></li>
                <li><a href="#availability-ip" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">6. Availability &amp; your content</a></li>
                <li><a href="#liability" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">7. Limits of liability</a></li>
                <li><a href="#terms-contact" className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline">8. Governing law &amp; contact</a></li>
              </ol>
            </nav>

            <section id="subscriptions-billing" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                1. Subscriptions, 3 free tries &amp; billing
              </h2>
              <p>
                New Noryva accounts start with <strong className="text-[var(--text-primary)]">3 free tries (60 points total, 20 points per completed tax calculation)</strong>.
                Viewing pages, saving records, and failed calculations do not use points. Once your 3 free tries are used, you can still log in and view saved records, while new calculations, AI questions, and exports require a paid plan. Paid plans are priced in USD as follows:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong className="text-[var(--text-primary)]">Weekly:</strong> $9 per week (20 AI questions per week, tax calculator for your selected country, PDF export).</li>
                <li><strong className="text-[var(--text-primary)]">Monthly:</strong> $24 per month (150 AI questions per month, spreadsheet workspace, CSV export).</li>
                <li><strong className="text-[var(--text-primary)]">Quarterly:</strong> $59 per quarter (600 AI questions per quarter, PNG export, quarterly tax summary report, multi-country comparison &amp; switching, advanced graphs).</li>
                <li><strong className="text-[var(--text-primary)]">Yearly:</strong> $199 per year (3,000 AI questions per year, all supported countries, annual tax report, priority support).</li>
              </ul>
              <p>
                All plan prices are listed in US dollars (USD). When your account country is set to{' '}
                <strong className="text-[var(--text-primary)]">Nigeria</strong>, clicking a plan
                shows a confirmation step displaying both the USD price and the Nigerian naira (NGN)
                amount you will be charged on Paystack (currently ₦12,500 Weekly, ₦33,300 Monthly,
                ₦82,000 Quarterly, and ₦276,700 Yearly). Noryva administrators may update NGN
                pricing for future purchases; any updated price is shown on the confirmation screen
                before you proceed to payment. Accounts set to all other countries are directed
                straight to Paystack and charged in USD.
              </p>
              <p>
                Payments are processed securely by{' '}
                <strong className="text-[var(--text-primary)]">Paystack</strong>. Noryva&apos;s
                server determines the checkout amount and currency solely from your saved account
                country and verifies the payment status, exact amount, and currency via Paystack
                webhooks before activating any plan. Plan limits and AI quotas are enforced on the
                server based on your active subscription record.
              </p>
              <p className="text-[var(--text-primary)]">
                Plans do not auto-renew. When your plan expires, paid features are locked again
                until you choose to pay for another term.
              </p>
            </section>

            <section id="cancellation-refunds" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                2. Cancellation &amp; refunds
              </h2>
              <p>
                Because plans do not auto-renew, there is no recurring subscription to cancel and
                you will not be charged again automatically when a term ends. Access to paid
                features continues until the end of your paid period, after which paid features
                lock again.
              </p>
              <p className="text-[var(--text-primary)]">
                <strong>Refunds:</strong> We offer a full refund within 7 days of a first purchase,
                on request by email at{' '}
                <a
                  href="mailto:ayomidelee11@gmail.com"
                  className="underline underline-offset-4"
                >
                  ayomidelee11@gmail.com
                </a>
                . Please include your registered account email and Paystack payment reference.
              </p>
            </section>

            <section id="tax-estimates" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                3. Tax results are estimates, not professional advice
              </h2>
              <p className="text-[var(--text-primary)] font-medium">
                Noryva is a financial tracking and estimation tool—not a government tax portal,
                accounting firm, law firm, or licensed tax advisor.
              </p>
              <p>
                All tax figures, band breakdowns, effective rates, reference currency conversions,
                confirmed bank statement tax estimates, VAT and withholding tax (WHT) invoice
                calculations, and PDF/CSV/Excel/PNG reports are{' '}
                <strong className="text-[var(--text-primary)]">illustrative estimates or user-entered inputs</strong>{' '}
                built from simplified rule metadata. Actual tax obligations depend on official
                legislation, personal reliefs, residency status, and local authority assessments
                (such as NRS / State IRS in Nigeria, GRA in Ghana, HMRC, IRS, or CRA). Always verify
                applicable VAT, WHT, and income tax rates with a qualified tax professional or the
                relevant tax authority before filing, issuing statutory invoices, or making payments.
              </p>
            </section>

            <section id="acceptable-use" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                4. Acceptable use
              </h2>
              <p>You agree not to:</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Use Noryva for unlawful activity, tax evasion, or fraudulent reporting.</li>
                <li>Attempt to bypass server-side plan limits, AI quotas, rate limits, or account authentication.</li>
                <li>Access another user&apos;s workspace, admin routes, or data without authorization.</li>
                <li>Reverse-engineer, overload, scrape, or disrupt the app or its APIs.</li>
                <li>Share your account credentials or use Noryva to upload malicious content.</li>
                <li>Upload bank statements you are not legally authorized to access, or submit bank passwords, PINs, OTPs, or BVN inside any field or file note.</li>
                <li>Send fraudulent, deceptive, or unauthorized invoices through the B2B Workspace, or attempt to access another business&apos;s private records.</li>
              </ul>
              <p>
                We may suspend or terminate access if an account violates these terms or creates a
                security risk.
              </p>
            </section>

            <section id="ai-assistant" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                5. AI Assistant terms
              </h2>
              <p>
                The Noryva Assistant explains and summarizes the financial totals and rule metadata
                you provide in the app. Optional AI-assisted bank statement extraction (for PDF
                statements) and category suggestions run only after your explicit consent and are
                meant to speed up review—always inspect and confirm every row before saving.
                AI-generated text can contain errors or omissions and must never be relied on as
                legal, financial, or filing advice. Do not enter sensitive secrets (such as bank
                passwords, card numbers, OTPs, or BVN/NIN) into the assistant chat or file notes.
              </p>
            </section>

            <section id="availability-ip" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                6. Your data, B2B sharing &amp; service availability
              </h2>
              <p>
                You retain ownership of the financial records, bank statements, and attachments you
                enter into Noryva. In the B2B Workspace, both businesses must accept an invitation
                before exchanging invoices. Draft invoices remain private to the sender, and
                receiving businesses may confirm, dispute, comment, or attach receipts/credit notes
                without altering the sender&apos;s invoice amounts. All B2B status changes, comments,
                and attachments are recorded in an immutable audit log visible only to the
                participating businesses. Noryva is a collaboration tool and is not a party to
                commercial agreements or payment disputes between businesses.
              </p>
              <p>
                Noryva and its interface, branding, tax calculator code, and templates remain owned
                by Michael Omotayo (operating as Noryva). We aim to keep the service reliable, but
                we do not guarantee uninterrupted uptime or error-free operation during maintenance,
                updates, or third-party outages.
              </p>
            </section>

            <section id="liability" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                7. Limits of liability
              </h2>
              <p>
                To the maximum extent permitted by applicable law, Noryva is provided{' '}
                <strong className="text-[var(--text-primary)]">&ldquo;as is&rdquo;</strong> and{' '}
                <strong className="text-[var(--text-primary)]">&ldquo;as available&rdquo;</strong>{' '}
                without warranties of any kind.
              </p>
              <p>
                Noryva is not liable for tax penalties, interest, late filings, inaccurate returns,
                lost profits, indirect or consequential damages, or decisions made based on
                illustrative estimates, reference FX rates, or AI explanations generated in the app.
              </p>
              <p className="text-[var(--text-primary)]">
                Our total liability will not exceed the amount you paid for Noryva in the 12 months
                before the claim, to the extent permitted by law.
              </p>
            </section>

            <section id="terms-contact" className="space-y-3 scroll-mt-20">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                8. Governing law, changes &amp; contact
              </h2>
              <p>
                These terms are governed by the laws of the Federal Republic of Nigeria, and
                disputes go to Nigerian courts. We may update these terms as features change.
                Continued use of Noryva after an update means you accept the revised terms.
              </p>
              <p>
                Questions about these terms can be sent to:
              </p>
              <p className="font-medium text-[var(--text-primary)]">
                Michael Omotayo (Noryva), Lagos, Nigeria
              </p>
              <p className="font-medium text-[var(--text-primary)]">
                <a href="mailto:ayomidelee11@gmail.com" className="underline underline-offset-4">
                  ayomidelee11@gmail.com
                </a>
              </p>
            </section>
          </article>
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-6 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href="/" onClick={(e) => handleLink(e, '/')} className="hover:text-[var(--text-primary)]">
              Home
            </a>
            <a href="/privacy" onClick={(e) => handleLink(e, '/privacy')} className="hover:text-[var(--text-primary)]">
              Privacy Policy
            </a>
            <a href="/terms" onClick={(e) => handleLink(e, '/terms')} className="hover:text-[var(--text-primary)]">
              Terms of Service
            </a>
            <a href="/help" onClick={(e) => handleLink(e, '/help')} className="hover:text-[var(--text-primary)]">
              Help
            </a>
            <a href="/feedback" onClick={(e) => handleLink(e, '/feedback')} className="hover:text-[var(--text-primary)]">
              Feedback
            </a>
          </div>
          <p>&copy; {new Date().getFullYear()} Noryva</p>
        </div>
      </footer>
    </div>
  );
}

export default LegalPage;
