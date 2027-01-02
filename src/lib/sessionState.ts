export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const INACTIVITY_WARNING_MS = 60 * 1000; // Warn 1 minute before logout

const LAST_ACTIVITY_KEY = 'noryva-last-activity-v1';
const LAST_LOCATION_PREFIX = 'noryva-last-location-v1:';
const DRAFT_PREFIX = 'noryva-draft-v1:';
const ACTIVITY_CHANNEL_NAME = 'noryva-session-activity';

export const ALLOWED_WORKSPACE_TABS = [
  'overview',
  'income',
  'expenses',
  'statements',
  'b2b',
  'tax',
  'receipts',
  'reports',
  'expert',
  'profile',
] as const;

export type SafeWorkspaceTab = (typeof ALLOWED_WORKSPACE_TABS)[number];

const ALLOWED_RESUME_PATHS = new Set<string>([
  '/',
  '/workspace',
  '/tax',
  '/tax-calculator',
  '/help',
  '/feedback',
  '/resources',
  '/privacy',
  '/terms',
]);

let activityChannel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!activityChannel) {
    try {
      activityChannel = new BroadcastChannel(ACTIVITY_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return activityChannel;
}

export function getLastActivity(): number {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function setLastActivity(ts: number = Date.now(), broadcast = true): void {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    // Ignore storage errors
  }
  if (broadcast) {
    try {
      getChannel()?.postMessage({ type: 'activity', ts });
    } catch {
      // Ignore broadcast errors
    }
  }
}

export function clearLastActivity(): void {
  try {
    window.localStorage.removeItem(LAST_ACTIVITY_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function subscribeCrossTabActivity(onActivity: (ts: number) => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === LAST_ACTIVITY_KEY && e.newValue) {
      const ts = Number(e.newValue);
      if (Number.isFinite(ts) && ts > 0) onActivity(ts);
    }
  };
  window.addEventListener('storage', onStorage);

  const ch = getChannel();
  const onMessage = (e: MessageEvent) => {
    if (e.data?.type === 'activity' && typeof e.data.ts === 'number' && Number.isFinite(e.data.ts)) {
      onActivity(e.data.ts);
    }
  };
  ch?.addEventListener('message', onMessage);

  return () => {
    window.removeEventListener('storage', onStorage);
    ch?.removeEventListener('message', onMessage);
  };
}

export function getInactivityRemainingMs(now: number = Date.now()): number {
  const last = getLastActivity();
  if (!last) return INACTIVITY_TIMEOUT_MS;
  return INACTIVITY_TIMEOUT_MS - (now - last);
}

export function sanitizeInternalPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('://') || trimmed.includes('\\') || trimmed.includes(':')) return null;
  const pathOnly = trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return ALLOWED_RESUME_PATHS.has(pathOnly) ? pathOnly : null;
}

export function sanitizeWorkspaceTab(raw: unknown): SafeWorkspaceTab | null {
  if (typeof raw !== 'string') return null;
  return (ALLOWED_WORKSPACE_TABS as readonly string[]).includes(raw)
    ? (raw as SafeWorkspaceTab)
    : null;
}

export interface SavedUserLocation {
  path: string;
  tab?: SafeWorkspaceTab;
  updatedAt: number;
}

export function saveLastLocation(uid: string, rawPath: string, tab?: SafeWorkspaceTab): void {
  if (!uid) return;
  const path = sanitizeInternalPath(rawPath);
  if (!path) return;
  const existing = loadLastLocationForUser(uid);
  const nextTab = sanitizeWorkspaceTab(tab) ?? (path === '/workspace' ? existing?.tab : undefined);
  const payload: SavedUserLocation = {
    path,
    tab: nextTab,
    updatedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(`${LAST_LOCATION_PREFIX}${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function loadLastLocationForUser(uid: string): SavedUserLocation | null {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_LOCATION_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedUserLocation>;
    const path = sanitizeInternalPath(parsed.path);
    if (!path) return null;
    return {
      path,
      tab: sanitizeWorkspaceTab(parsed.tab) ?? undefined,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function draftStorageKey(uid: string, formKey: string): string {
  const safeForm = formKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${DRAFT_PREFIX}${uid}:${safeForm}`;
}

export function saveUserDraft<T>(uid: string, formKey: string, value: T): void {
  if (!uid) return;
  try {
    window.localStorage.setItem(
      draftStorageKey(uid, formKey),
      JSON.stringify({ value, savedAt: Date.now() })
    );
  } catch {
    // Ignore quota errors
  }
}

export function loadUserDraft<T>(uid: string, formKey: string): T | null {
  if (!uid) return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(uid, formKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { value?: T };
    return parsed?.value !== undefined ? parsed.value : null;
  } catch {
    return null;
  }
}

export function clearUserDraft(uid: string, formKey: string): void {
  if (!uid) return;
  try {
    window.localStorage.removeItem(draftStorageKey(uid, formKey));
  } catch {
    // Ignore storage errors
  }
}

export function clearAllUserDrafts(uid: string): void {
  if (!uid) return;
  const prefix = `${DRAFT_PREFIX}${uid}:`;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) keysToDelete.push(k);
    }
    for (const k of keysToDelete) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getUserInitials(displayName?: string, email?: string): string {
  const name = (displayName || '').trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const mail = (email || '').trim();
  if (mail) {
    return mail.slice(0, 2).toUpperCase();
  }
  return 'U';
}
