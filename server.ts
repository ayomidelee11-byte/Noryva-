import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface TaxRuleRecord {
  id: string;
  countryCode: string;
  countryName: string;
  taxYear: number;
  ruleVersion: string;
  effectiveDate: string;
  currency: string;
  status: 'active' | 'draft' | 'archived';
  updatedAt: string;
}

interface AuditUserRecord {
  userId: string;
  email: string;
  displayName: string;
  countryCode: string;
  defaultCurrency: string;
  planStatus: 'trial' | 'active';
  planCadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly' | null;
  creditsRemaining: number;
  pointsConsumed: number;
  pendingCreditGrant: number;
  lastActiveAt: string;
}

interface AuditLogEntry {
  id: string;
  type: 'ai_query' | 'export' | 'credit_grant' | 'subscription' | 'rule_update';
  userId: string;
  detail: string;
  meta: string;
  createdAt: string;
}

// In-memory store synchronized by client workspace events and admin console
let claimedAdminHash: { salt: string; hash: string } | null = null;

const taxRules: TaxRuleRecord[] = [
  {
    id: 'ng-2026',
    countryCode: 'NG',
    countryName: 'Nigeria',
    taxYear: 2026,
    ruleVersion: 'NG-NTA2025-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'NGN',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'us-2026',
    countryCode: 'US',
    countryName: 'United States',
    taxYear: 2026,
    ruleVersion: 'US-FED-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'USD',
    status: 'active',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'ca-2026',
    countryCode: 'CA',
    countryName: 'Canada',
    taxYear: 2026,
    ruleVersion: 'CA-FEDPROV-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'CAD',
    status: 'active',
    updatedAt: '2026-01-12T12:00:00.000Z',
  },
  {
    id: 'cn-2026',
    countryCode: 'CN',
    countryName: 'China',
    taxYear: 2026,
    ruleVersion: 'CN-IIT-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'CNY',
    status: 'active',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'gb-2026',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    taxYear: 2026,
    ruleVersion: 'UK-HMRC-2026.1',
    effectiveDate: '2026-04-06',
    currency: 'GBP',
    status: 'active',
    updatedAt: '2026-04-06T08:00:00.000Z',
  },
  {
    id: 'de-2026',
    countryCode: 'DE',
    countryName: 'Germany',
    taxYear: 2026,
    ruleVersion: 'DE-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'EUR',
    status: 'active',
    updatedAt: '2026-01-15T11:15:00.000Z',
  },
  {
    id: 'ke-2026',
    countryCode: 'KE',
    countryName: 'Kenya',
    taxYear: 2026,
    ruleVersion: 'KE-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'KES',
    status: 'active',
    updatedAt: '2026-01-08T14:20:00.000Z',
  },
  {
    id: 'za-2026',
    countryCode: 'ZA',
    countryName: 'South Africa',
    taxYear: 2026,
    ruleVersion: 'ZA-2026.1',
    effectiveDate: '2026-03-01',
    currency: 'ZAR',
    status: 'active',
    updatedAt: '2026-03-01T07:45:00.000Z',
  },
];

const directoryUsers = new Map<string, AuditUserRecord>();
const auditLogs: AuditLogEntry[] = [];
const exportCounts = { CSV: 0, PDF: 0, PNG: 0 };
let totalAiQueries = 0;

// Rate limiting for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 8;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 8 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return false;
    return Date.now() < parsed.exp;
  } catch {
    return false;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Unauthorized admin session.' });
    return;
  }
  next();
}

function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) {
  auditLogs.unshift({
    ...entry,
    id: `log_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date().toISOString(),
  });
  if (auditLogs.length > 200) {
    auditLogs.length = 200;
  }
}

function cleanText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Noindex header for admin routes
  app.use((req, res, next) => {
    if (req.path === '/admin' || req.path.startsWith('/admin/') || req.path.startsWith('/api/admin')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  // Public tax rule catalog
  app.get('/api/tax-rules', (_req, res) => {
    res.json({ rules: taxRules });
  });

  // Sync workspace user & audit event (strictly sanitized)
  app.post('/api/audit/sync-user', (req, res) => {
    const userId = cleanText(req.body?.userId, 128);
    if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
      res.status(400).json({ error: 'Invalid userId.' });
      return;
    }
    const existing = directoryUsers.get(userId);
    const email = cleanText(req.body?.email, 254);
    const displayName = cleanText(req.body?.displayName, 120) || 'Workspace User';
    const countryCode = cleanText(req.body?.countryCode, 2).toUpperCase() || 'NG';
    const defaultCurrency = cleanText(req.body?.defaultCurrency, 3).toUpperCase() || 'NGN';
    const planStatus = req.body?.planStatus === 'active' ? 'active' : 'trial';
    const validCadences = new Set(['weekly', 'monthly', 'quarterly', 'yearly']);
    const planCadence =
      planStatus === 'active' && validCadences.has(req.body?.planCadence)
        ? req.body.planCadence
        : null;
    const creditsRemaining = Math.max(0, Math.min(100000, Number(req.body?.creditsRemaining) || 0));
    const pointsConsumed = Math.max(0, Math.min(100000, Number(req.body?.pointsConsumed) || 0));

    const updated: AuditUserRecord = {
      userId,
      email: email || existing?.email || '',
      displayName,
      countryCode,
      defaultCurrency,
      planStatus,
      planCadence,
      creditsRemaining,
      pointsConsumed,
      pendingCreditGrant: existing?.pendingCreditGrant || 0,
      lastActiveAt: new Date().toISOString(),
    };
    directoryUsers.set(userId, updated);

    res.json({
      ok: true,
      pendingCreditGrant: updated.pendingCreditGrant,
    });
  });

  app.post('/api/credits/claim-grant', (req, res) => {
    const userId = cleanText(req.body?.userId, 128);
    const user = directoryUsers.get(userId);
    if (!user || user.pendingCreditGrant <= 0) {
      res.json({ granted: 0 });
      return;
    }
    const granted = user.pendingCreditGrant;
    user.pendingCreditGrant = 0;
    user.creditsRemaining += granted;
    res.json({ granted });
  });

  app.post('/api/audit/event', (req, res) => {
    const type = cleanText(req.body?.type, 32);
    const userId = cleanText(req.body?.userId, 128) || 'anonymous';
    const detail = cleanText(req.body?.detail, 180);
    const meta = cleanText(req.body?.meta, 120);

    if (type === 'export') {
      const fmt = meta.toUpperCase();
      if (fmt === 'CSV' || fmt === 'PDF' || fmt === 'PNG') {
        exportCounts[fmt] += 1;
      }
      appendAuditLog({ type: 'export', userId, detail: detail || `Exported ${meta}`, meta });
    } else if (type === 'subscription') {
      appendAuditLog({ type: 'subscription', userId, detail: detail || 'Updated subscription', meta });
    } else {
      res.status(400).json({ error: 'Unsupported event type.' });
      return;
    }
    res.json({ ok: true });
  });

  // Server-side Gemini AI Assistant endpoint (strictly grounded)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'The AI assistant service is not configured yet. Please ensure GEMINI_API_KEY is set in Settings > Secrets.',
        });
        return;
      }

      const question = cleanText(req.body?.question, 1200);
      const userId = cleanText(req.body?.userId, 128) || 'workspace';
      if (!question) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
      const countryCode = cleanText(context.countryCode, 2).toUpperCase() || 'NG';
      const countryName = cleanText(context.countryName, 60) || countryCode;
      const taxYear = Number(context.taxYear) || 2026;
      const ruleVersion = cleanText(context.ruleVersion, 40) || `${countryCode}-${taxYear}.1`;
      const currency = cleanText(context.currency, 3).toUpperCase() || 'NGN';
      const summary = context.summary && typeof context.summary === 'object' ? context.summary : {};
      const recordsUsedCount = Math.max(0, Math.min(10000, Number(context.recordsUsedCount) || 0));
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

      const safeHistory = history
        .map((m: { role?: string; content?: string }) => ({
          role: m?.role === 'assistant' ? 'assistant' : 'user',
          content: cleanText(m?.content, 1000),
        }))
        .filter((m: { content: string }) => m.content.length > 0);

      const systemInstruction = [
        'You are the Noryva Guided Financial Assistant.',
        'STRICT GUARDRAILS:',
        '1. Explain, summarize, and organize financial information strictly using the user record summary and approved rule-engine output provided in the prompt.',
        '2. NEVER invent, guess, or fabricate tax rates, brackets, statutory filing rules, or exemptions not explicitly provided.',
        '3. NEVER replace deterministic tax calculations. If asked for a tax figure, quote only the provided estimate and rule version.',
        '4. Always keep answers concise, structured, practical, and clear for individuals, freelancers, and MSMEs.',
        '5. Remind the user briefly when discussing tax estimates that figures are illustrative estimates and not legal advice or an official government filing.',
        `Active jurisdiction: ${countryName} (${countryCode}), Tax Year ${taxYear}, Rule Version ${ruleVersion}, Reporting Currency ${currency}.`,
      ].join('\n');

      const recordContextBlock = [
        '--- APPROVED USER WORKSPACE SNAPSHOT ---',
        `Records analysed: ${recordsUsedCount}`,
        `Total income (${currency}): ${Number(summary.totalIncome) || 0}`,
        `Total expenses (${currency}): ${Number(summary.totalExpenses) || 0}`,
        `Net position (${currency}): ${Number(summary.netPosition) || 0}`,
        `Uncategorized / needs review count: ${Number(summary.needsReviewCount) || 0}`,
        `Declared income for tax engine (${currency}): ${Number(summary.declaredIncome) || 0}`,
        `Eligible deductible adjustments (${currency}): ${Number(summary.eligibleAdjustments) || 0}`,
        `Taxable basis (${currency}): ${Number(summary.taxableBasis) || 0}`,
        `Rule-engine illustrative estimated tax (${currency}): ${Number(summary.estimatedTax) || 0}`,
        `Effective rate (%): ${Number(summary.effectiveRate) || 0}`,
        `Rule version: ${ruleVersion}`,
        `Top income categories: ${cleanText(summary.topIncomeCategories, 300) || 'None recorded yet'}`,
        `Top expense categories: ${cleanText(summary.topExpenseCategories, 300) || 'None recorded yet'}`,
        `Recent conversation context: ${safeHistory.map((m: { role: string; content: string }) => `${m.role}: ${m.content}`).join(' | ') || 'First message'}`,
        '--- END SNAPSHOT ---',
        `User Question: ${question}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: recordContextBlock,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The AI assistant returned an empty response. Please try again.' });
        return;
      }

      totalAiQueries += 1;
      appendAuditLog({
        type: 'ai_query',
        userId,
        detail: `AI query grounded in ${recordsUsedCount} records`,
        meta: ruleVersion,
      });

      res.json({
        reply,
        recordsUsedCount,
        ruleVersion,
        guidanceNote: `Grounded in ${countryName} (${ruleVersion}) rule metadata and ${recordsUsedCount} workspace records.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI request failed.';
      console.error('Gemini API error:', msg);
      res.status(502).json({
        error: 'Unable to reach the AI assistant right now. Please check your configuration or try again shortly.',
      });
    }
  });

  // Admin auth status
  app.get('/api/admin/status', (_req, res) => {
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (hasEnvPasscode) {
      res.json({ configured: true, source: 'env', requiresSetup: false });
      return;
    }
    if (claimedAdminHash) {
      res.json({ configured: true, source: 'claimed', requiresSetup: false });
      return;
    }
    res.json({ configured: false, source: 'unconfigured', requiresSetup: true });
  });

  // First-run admin password setup (locks automatically once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/admin/setup', (req, res) => {
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (hasEnvPasscode) {
      res.status(409).json({ error: 'Admin passcode is already managed via ADMIN_PASSCODE environment variable.' });
      return;
    }
    if (claimedAdminHash) {
      res.status(409).json({ error: 'Admin password has already been claimed. Please sign in.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }
    claimedAdminHash = hashPassword(password);
    const token = signAdminToken();
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: 'Initial admin passcode claimed',
      meta: 'setup',
    });
    res.json({ token, source: 'claimed' });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes and try again.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Please enter the admin passcode.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!safeEqualStrings(passcode, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken(), source: 'env' });
      return;
    }

    if (claimedAdminHash) {
      const candidate = hashPassword(passcode, claimedAdminHash.salt);
      if (!safeEqualStrings(candidate.hash, claimedAdminHash.hash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken(), source: 'claimed' });
      return;
    }

    res.status(400).json({ error: 'Admin passcode is not configured yet. Please complete first-run setup.' });
  });

  // Protected Admin routes
  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    const usersList = Array.from(directoryUsers.values());
    const subscriptionsByCadence = { weekly: 0, monthly: 0, quarterly: 0, yearly: 0 };
    let trialUsers = 0;
    let totalPointsConsumed = 0;

    for (const u of usersList) {
      if (u.planStatus === 'active' && u.planCadence) {
        subscriptionsByCadence[u.planCadence] += 1;
      } else {
        trialUsers += 1;
      }
      totalPointsConsumed += u.pointsConsumed;
    }

    res.json({
      totalUsers: usersList.length,
      trialUsers,
      activeSubscriptions:
        subscriptionsByCadence.weekly +
        subscriptionsByCadence.monthly +
        subscriptionsByCadence.quarterly +
        subscriptionsByCadence.yearly,
      subscriptionsByCadence,
      totalPointsConsumed,
      totalExports: exportCounts.CSV + exportCounts.PDF + exportCounts.PNG,
      exportCounts,
      totalAiQueries,
      activeRulesCount: taxRules.filter((r) => r.status === 'active').length,
      passcodeSource: process.env.ADMIN_PASSCODE?.trim() ? 'env' : 'claimed',
    });
  });

  app.get('/api/admin/users', requireAdminAuth, (_req, res) => {
    res.json({ users: Array.from(directoryUsers.values()) });
  });

  app.post('/api/admin/users/:userId/credits', requireAdminAuth, (req, res) => {
    const userId = cleanText(req.params.userId, 128);
    const delta = Math.round(Number(req.body?.delta));
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000) {
      res.status(400).json({ error: 'Credit adjustment must be a non-zero integer between -1000 and 1000.' });
      return;
    }
    const user = directoryUsers.get(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found in active directory.' });
      return;
    }
    if (delta > 0) {
      user.pendingCreditGrant += delta;
    } else {
      user.creditsRemaining = Math.max(0, user.creditsRemaining + delta);
    }
    appendAuditLog({
      type: 'credit_grant',
      userId,
      detail: `Admin adjusted credits by ${delta > 0 ? `+${delta}` : delta}`,
      meta: cleanText(req.body?.reason, 80) || 'manual_adjustment',
    });
    res.json({ user });
  });

  app.get('/api/admin/tax-rules', requireAdminAuth, (_req, res) => {
    res.json({ rules: taxRules });
  });

  app.post('/api/admin/tax-rules', requireAdminAuth, (req, res) => {
    const countryCode = cleanText(req.body?.countryCode, 2).toUpperCase();
    const countryName = cleanText(req.body?.countryName, 80);
    const taxYear = Number(req.body?.taxYear);
    const ruleVersion = cleanText(req.body?.ruleVersion, 40);
    const effectiveDate = cleanText(req.body?.effectiveDate, 10);
    const currency = cleanText(req.body?.currency, 3).toUpperCase();
    const status = req.body?.status === 'draft' || req.body?.status === 'archived' ? req.body.status : 'active';

    if (!/^[A-Z]{2}$/.test(countryCode) || !countryName || !/^[A-Z]{3}$/.test(currency) || !ruleVersion || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      res.status(400).json({ error: 'Please provide valid jurisdiction rule metadata.' });
      return;
    }
    if (!Number.isFinite(taxYear) || taxYear < 2020 || taxYear > 2035) {
      res.status(400).json({ error: 'Tax year must be between 2020 and 2035.' });
      return;
    }

    const record: TaxRuleRecord = {
      id: `${countryCode.toLowerCase()}-${taxYear}-${crypto.randomBytes(2).toString('hex')}`,
      countryCode,
      countryName,
      taxYear,
      ruleVersion,
      effectiveDate,
      currency,
      status,
      updatedAt: new Date().toISOString(),
    };
    taxRules.unshift(record);
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: `Added tax rule ${ruleVersion} (${countryName})`,
      meta: status,
    });
    res.status(201).json({ rule: record });
  });

  app.patch('/api/admin/tax-rules/:id', requireAdminAuth, (req, res) => {
    const rule = taxRules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Tax rule not found.' });
      return;
    }
    const status = req.body?.status;
    if (status === 'active' || status === 'draft' || status === 'archived') {
      rule.status = status;
    }
    if (typeof req.body?.ruleVersion === 'string' && req.body.ruleVersion.trim()) {
      rule.ruleVersion = cleanText(req.body.ruleVersion, 40);
    }
    if (typeof req.body?.effectiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.effectiveDate)) {
      rule.effectiveDate = req.body.effectiveDate;
    }
    rule.updatedAt = new Date().toISOString();
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: `Updated rule ${rule.ruleVersion} status to ${rule.status}`,
      meta: rule.countryCode,
    });
    res.json({ rule });
  });

  app.get('/api/admin/logs', requireAdminAuth, (_req, res) => {
    res.json({ logs: auditLogs });
  });

  // Mount Vite middleware in dev, or static files in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path === '/admin' || req.path.startsWith('/admin/')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Noryva server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
