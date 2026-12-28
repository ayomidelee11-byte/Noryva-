import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AiConversationMessage,
  CalendarItem,
  CountryCode,
  CreditLedgerEntry,
  CreditWallet,
  CurrencyCode,
  ExpenseTransaction,
  ExportEvent,
  FilingStatus,
  IncomeTransaction,
  PlanCadence,
  SubscriptionRecord,
  TaxAssessment,
  UserProfile,
  UserType,
} from '@/src/types';
import { PLAN_PRICING } from '@/src/types';
import { TAX_RULES } from '@/src/lib/taxEngine';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProvisioned(
  user: User,
  defaults?: { countryCode?: CountryCode; defaultCurrency?: CurrencyCode; userType?: UserType }
): Promise<{
  profile: UserProfile;
  wallet: CreditWallet;
  subscription: SubscriptionRecord | null;
}> {
  const userRef = doc(db, 'users', user.uid);
  const walletRef = doc(db, 'users', user.uid, 'wallet', 'default');
  const subRef = doc(db, 'users', user.uid, 'subscriptions', 'active');

  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      profile = {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        photoURL: data.photoURL,
        countryCode: (data.countryCode as CountryCode) || 'NG',
        defaultCurrency: (data.defaultCurrency as CurrencyCode) || 'NGN',
        userType: (data.userType as UserType) || 'freelancer',
        filingStatus: (data.filingStatus as FilingStatus) || 'sole_proprietor',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    } else {
      const countryCode: CountryCode = defaults?.countryCode || 'NG';
      const defaultCurrency: CurrencyCode = defaults?.defaultCurrency || TAX_RULES[countryCode].currency;
      const userType: UserType = defaults?.userType || 'freelancer';
      const newProfilePayload = {
        uid: user.uid,
        email: user.email || 'user@noryva.com',
        displayName: (user.displayName || user.email?.split('@')[0] || 'Noryva Member').slice(0, 120),
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        countryCode,
        defaultCurrency,
        userType,
        filingStatus: 'sole_proprietor' as FilingStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfilePayload);
      profile = {
        uid: user.uid,
        email: newProfilePayload.email,
        displayName: newProfilePayload.displayName,
        photoURL: user.photoURL || undefined,
        countryCode,
        defaultCurrency,
        userType,
        filingStatus: 'sole_proprietor',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  let wallet: CreditWallet;
  try {
    const wSnap = await getDoc(walletRef);
    if (wSnap.exists()) {
      const w = wSnap.data();
      wallet = {
        userId: w.userId,
        balance: Number(w.balance) || 0,
        initialAllocation: Number(w.initialAllocation) || 60,
        totalSpent: Number(w.totalSpent) || 0,
        updatedAt: toIsoString(w.updatedAt),
      };
    } else {
      await setDoc(walletRef, {
        userId: user.uid,
        balance: 60,
        initialAllocation: 60,
        totalSpent: 0,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'users', user.uid, 'creditLedger'), {
        userId: user.uid,
        delta: 60,
        reason: 'Welcome 60-point free trial allocation',
        feature: 'trial_grant',
        balanceAfter: 60,
        createdAt: serverTimestamp(),
      });
      wallet = {
        userId: user.uid,
        balance: 60,
        initialAllocation: 60,
        totalSpent: 0,
        updatedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/wallet/default`);
  }

  let subscription: SubscriptionRecord | null = null;
  try {
    const sSnap = await getDoc(subRef);
    if (sSnap.exists()) {
      const s = sSnap.data();
      subscription = {
        userId: s.userId,
        planCadence: s.planCadence as PlanCadence,
        status: s.status as 'active' | 'cancelled',
        amount: Number(s.amount) || 0,
        currency: (s.currency as CurrencyCode) || 'USD',
        startedAt: toIsoString(s.startedAt),
        renewalDate: toIsoString(s.renewalDate),
        updatedAt: toIsoString(s.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}/subscriptions/active`);
  }

  return { profile, wallet, subscription };
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'countryCode' | 'defaultCurrency' | 'userType' | 'filingStatus'>>
): Promise<void> {
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadWorkspaceData(uid: string): Promise<{
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  calendarItems: CalendarItem[];
  creditLedger: CreditLedgerEntry[];
  taxAssessments: TaxAssessment[];
  aiMessages: AiConversationMessage[];
  exports: ExportEvent[];
}> {
  const safeList = async <T>(sub: string, orderField: string, maxRows = 100): Promise<T[]> => {
    const path = `users/${uid}/${sub}`;
    try {
      const q = query(collection(db, path), orderBy(orderField, 'desc'), limit(maxRows));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: d.id,
          createdAt: raw.createdAt ? toIsoString(raw.createdAt) : undefined,
          updatedAt: raw.updatedAt ? toIsoString(raw.updatedAt) : undefined,
        } as T;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [income, expenses, calendarItems, creditLedger, taxAssessments, aiMessages, exports] = await Promise.all([
    safeList<IncomeTransaction>('income', 'date', 120),
    safeList<ExpenseTransaction>('expenses', 'date', 120),
    safeList<CalendarItem>('calendarItems', 'dueDate', 60),
    safeList<CreditLedgerEntry>('creditLedger', 'createdAt', 50),
    safeList<TaxAssessment>('taxAssessments', 'updatedAt', 20),
    safeList<AiConversationMessage>('aiConversations', 'createdAt', 50),
    safeList<ExportEvent>('exports', 'createdAt', 30),
  ]);

  return {
    income,
    expenses,
    calendarItems,
    creditLedger,
    taxAssessments,
    aiMessages: [...aiMessages].reverse(),
    exports,
  };
}

export async function addIncomeDoc(
  uid: string,
  payload: Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<IncomeTransaction> {
  const path = `users/${uid}/income`;
  try {
    const clean = {
      userId: uid,
      amount: Number(payload.amount),
      currency: payload.currency,
      date: payload.date,
      source: payload.source.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 64),
      paymentMethod: payload.paymentMethod.trim().slice(0, 64),
      status: payload.status,
      ...(payload.notes?.trim() ? { notes: payload.notes.trim().slice(0, 500) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), clean);
    return { ...payload, id: docRef.id, userId: uid, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateIncomeDoc(
  uid: string,
  id: string,
  payload: Partial<Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}/income/${id}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.amount !== undefined) clean.amount = Number(payload.amount);
    if (payload.currency !== undefined) clean.currency = payload.currency;
    if (payload.date !== undefined) clean.date = payload.date;
    if (payload.source !== undefined) clean.source = payload.source.trim().slice(0, 140);
    if (payload.category !== undefined) clean.category = payload.category.trim().slice(0, 64);
    if (payload.paymentMethod !== undefined) clean.paymentMethod = payload.paymentMethod.trim().slice(0, 64);
    if (payload.status !== undefined) clean.status = payload.status;
    if (payload.notes !== undefined) clean.notes = payload.notes.trim().slice(0, 500);
    await updateDoc(doc(db, path), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIncomeDoc(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/income/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addExpenseDoc(
  uid: string,
  payload: Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<ExpenseTransaction> {
  const path = `users/${uid}/expenses`;
  try {
    const clean = {
      userId: uid,
      amount: Number(payload.amount),
      currency: payload.currency,
      date: payload.date,
      vendor: payload.vendor.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 64),
      paymentMethod: payload.paymentMethod.trim().slice(0, 64),
      deductibility: payload.deductibility,
      status: payload.status,
      ...(payload.receiptNote?.trim() ? { receiptNote: payload.receiptNote.trim().slice(0, 200) } : {}),
      ...(payload.notes?.trim() ? { notes: payload.notes.trim().slice(0, 500) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), clean);
    return { ...payload, id: docRef.id, userId: uid, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpenseDoc(
  uid: string,
  id: string,
  payload: Partial<Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (payload.amount !== undefined) clean.amount = Number(payload.amount);
    if (payload.currency !== undefined) clean.currency = payload.currency;
    if (payload.date !== undefined) clean.date = payload.date;
    if (payload.vendor !== undefined) clean.vendor = payload.vendor.trim().slice(0, 140);
    if (payload.category !== undefined) clean.category = payload.category.trim().slice(0, 64);
    if (payload.paymentMethod !== undefined) clean.paymentMethod = payload.paymentMethod.trim().slice(0, 64);
    if (payload.deductibility !== undefined) clean.deductibility = payload.deductibility;
    if (payload.status !== undefined) clean.status = payload.status;
    if (payload.receiptNote !== undefined) clean.receiptNote = payload.receiptNote.trim().slice(0, 200);
    if (payload.notes !== undefined) clean.notes = payload.notes.trim().slice(0, 500);
    await updateDoc(doc(db, path), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpenseDoc(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTaxAssessmentDoc(
  uid: string,
  payload: Omit<TaxAssessment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<TaxAssessment> {
  const path = `users/${uid}/taxAssessments`;
  try {
    const clean = {
      userId: uid,
      countryCode: payload.countryCode,
      taxYear: payload.taxYear,
      ruleVersion: payload.ruleVersion,
      filingStatus: payload.filingStatus,
      currency: payload.currency,
      declaredIncome: payload.declaredIncome,
      eligibleAdjustments: payload.eligibleAdjustments,
      taxableBasis: payload.taxableBasis,
      estimatedTax: payload.estimatedTax,
      effectiveRate: payload.effectiveRate,
      completeness: payload.completeness,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), clean);
    return { ...payload, id: docRef.id, userId: uid, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addCalendarItemDoc(
  uid: string,
  payload: Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<CalendarItem> {
  const path = `users/${uid}/calendarItems`;
  try {
    const clean = {
      userId: uid,
      title: payload.title.trim().slice(0, 160),
      dueDate: payload.dueDate,
      countryCode: payload.countryCode,
      category: payload.category.trim().slice(0, 64),
      completed: Boolean(payload.completed),
      ...(payload.notes?.trim() ? { notes: payload.notes.trim().slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), clean);
    return { ...payload, id: docRef.id, userId: uid, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleCalendarItemDoc(uid: string, id: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/calendarItems/${id}`;
  try {
    await updateDoc(doc(db, path), { completed, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarItemDoc(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/calendarItems/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function spendCreditsDoc(
  uid: string,
  currentWallet: CreditWallet,
  amount: number,
  feature: CreditLedgerEntry['feature'],
  reason: string
): Promise<{ wallet: CreditWallet; entry: CreditLedgerEntry }> {
  const nextBalance = Math.max(0, currentWallet.balance - amount);
  const nextSpent = currentWallet.totalSpent + amount;
  const walletPath = `users/${uid}/wallet/default`;
  const ledgerPath = `users/${uid}/creditLedger`;

  try {
    await updateDoc(doc(db, walletPath), {
      balance: nextBalance,
      totalSpent: nextSpent,
      updatedAt: serverTimestamp(),
    });
    const entryRef = await addDoc(collection(db, ledgerPath), {
      userId: uid,
      delta: -amount,
      reason: reason.slice(0, 160),
      feature,
      balanceAfter: nextBalance,
      createdAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      wallet: {
        ...currentWallet,
        balance: nextBalance,
        totalSpent: nextSpent,
        updatedAt: now,
      },
      entry: {
        id: entryRef.id,
        userId: uid,
        delta: -amount,
        reason,
        feature,
        balanceAfter: nextBalance,
        createdAt: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, walletPath);
  }
}

export async function activateSubscriptionDoc(
  uid: string,
  cadence: PlanCadence,
  existingSub: SubscriptionRecord | null
): Promise<SubscriptionRecord> {
  const plan = PLAN_PRICING[cadence];
  const renewal = new Date(Date.now() + plan.days * 24 * 60 * 60 * 1000);
  const path = `users/${uid}/subscriptions/active`;
  try {
    if (existingSub) {
      await updateDoc(doc(db, path), {
        planCadence: cadence,
        status: 'active',
        amount: plan.priceUsd,
        currency: 'USD',
        renewalDate: Timestamp.fromDate(renewal),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, path), {
        userId: uid,
        planCadence: cadence,
        status: 'active',
        amount: plan.priceUsd,
        currency: 'USD',
        startedAt: serverTimestamp(),
        renewalDate: Timestamp.fromDate(renewal),
        updatedAt: serverTimestamp(),
      });
    }
    const now = new Date().toISOString();
    return {
      userId: uid,
      planCadence: cadence,
      status: 'active',
      amount: plan.priceUsd,
      currency: 'USD',
      startedAt: existingSub?.startedAt || now,
      renewalDate: renewal.toISOString(),
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAiMessageDoc(
  uid: string,
  payload: Omit<AiConversationMessage, 'id' | 'userId' | 'createdAt'>
): Promise<AiConversationMessage> {
  const path = `users/${uid}/aiConversations`;
  try {
    const clean = {
      userId: uid,
      role: payload.role,
      content: payload.content.slice(0, 4000),
      ...(payload.recordsUsedCount !== undefined ? { recordsUsedCount: payload.recordsUsedCount } : {}),
      ...(payload.ruleVersion ? { ruleVersion: payload.ruleVersion.slice(0, 40) } : {}),
      ...(payload.creditCharged !== undefined ? { creditCharged: payload.creditCharged } : {}),
      createdAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), clean);
    return {
      ...payload,
      id: docRef.id,
      userId: uid,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function logExportEventDoc(
  uid: string,
  payload: { format: 'CSV' | 'PDF' | 'PNG'; scope: string; recordCount: number }
): Promise<ExportEvent> {
  const path = `users/${uid}/exports`;
  try {
    const docRef = await addDoc(collection(db, path), {
      userId: uid,
      format: payload.format,
      scope: payload.scope.slice(0, 80),
      recordCount: payload.recordCount,
      createdAt: serverTimestamp(),
    });
    return {
      id: docRef.id,
      userId: uid,
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedSampleFinancialWorkspace(
  uid: string,
  currency: CurrencyCode,
  countryCode: CountryCode
): Promise<void> {
  const now = new Date();
  const y = now.getFullYear();
  const m = (offset: number) => {
    const d = new Date(y, now.getMonth() - offset, 12);
    return d.toISOString().slice(0, 10);
  };
  const scale = currency === 'NGN' ? 1400 : currency === 'KES' ? 120 : currency === 'ZAR' ? 17 : 1;

  const sampleIncome: Array<Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
    { amount: Math.round(6800 * scale), currency, date: m(0), source: 'Northstar Advisory Retainer', category: 'Retainer Contract', paymentMethod: 'Bank Transfer', status: 'verified', notes: 'Monthly product strategy retainer.' },
    { amount: Math.round(4200 * scale), currency, date: m(1), source: 'Camber Labs Design Sprint', category: 'Design & Creative', paymentMethod: 'Wire / SWIFT', status: 'verified', notes: 'Final milestone invoice.' },
    { amount: Math.round(3150 * scale), currency, date: m(1), source: 'Alder Fintech Workshop', category: 'Consulting & Advisory', paymentMethod: 'Bank Transfer', status: 'needs_review', notes: 'Confirm withholding treatment.' },
    { amount: Math.round(7400 * scale), currency, date: m(2), source: 'Northstar Advisory Retainer', category: 'Retainer Contract', paymentMethod: 'Bank Transfer', status: 'verified' },
    { amount: Math.round(5900 * scale), currency, date: m(3), source: 'Kestrel Platform Implementation', category: 'Software & Digital', paymentMethod: 'Wire / SWIFT', status: 'verified' },
  ];

  const sampleExpenses: Array<Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
    { amount: Math.round(1450 * scale), currency, date: m(0), vendor: 'Harbour Works Studio', category: 'Office & Workspace', paymentMethod: 'Corporate Card', deductibility: 'deductible', status: 'verified', receiptNote: 'Invoice #HW-4091' },
    { amount: Math.round(320 * scale), currency, date: m(0), vendor: 'Cloudflare & Hosting Suite', category: 'Software & Cloud', paymentMethod: 'Corporate Card', deductibility: 'deductible', status: 'verified' },
    { amount: Math.round(640 * scale), currency, date: m(1), vendor: 'Regional Rail & Flights', category: 'Travel & Transit', paymentMethod: 'Debit Card', deductibility: 'unreviewed', status: 'needs_review', receiptNote: 'Attach client itinerary' },
    { amount: Math.round(1800 * scale), currency, date: m(2), vendor: 'Independent Dev Contractor', category: 'Contractors', paymentMethod: 'Bank Transfer', deductibility: 'deductible', status: 'verified' },
    { amount: Math.round(480 * scale), currency, date: m(3), vendor: 'Chartered Accounting Review', category: 'Professional Fees', paymentMethod: 'Bank Transfer', deductibility: 'deductible', status: 'verified' },
  ];

  await Promise.all([
    ...sampleIncome.map((i) => addIncomeDoc(uid, i)),
    ...sampleExpenses.map((e) => addExpenseDoc(uid, e)),
  ]);

  const rule = TAX_RULES[countryCode] || TAX_RULES.US;
  await Promise.all(
    rule.upcomingDeadlines.slice(0, 3).map((d) =>
      addCalendarItemDoc(uid, {
        title: d.title,
        dueDate: d.dueDate,
        countryCode,
        category: d.category,
        completed: false,
        notes: `Source: ${rule.ruleVersion} illustrative calendar.`,
      })
    )
  );
}
