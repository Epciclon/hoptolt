const PENDING_VERIFICATION_KEY = 'hoptolt_pending_verification';
const PENDING_VERIFICATION_TTL_MS = 30 * 60 * 1000;
const SUSPICIOUS_AUTH_PARAMS = [
  'token',
  'token_hash',
  'access_token',
  'refresh_token',
  'code',
  'email',
  'type',
] as const;

export interface PendingVerificationState {
  email: string;
  createdAt: number;
}

export function savePendingVerification(email: string): void {
  if (typeof window === 'undefined') return;
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes('@')) return;
  const payload: PendingVerificationState = {
    email: normalized,
    createdAt: Date.now(),
  };
  sessionStorage.setItem(PENDING_VERIFICATION_KEY, JSON.stringify(payload));
}

export function clearPendingVerification(): void {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(PENDING_VERIFICATION_KEY);
}

export function readPendingVerification(): PendingVerificationState | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(PENDING_VERIFICATION_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PendingVerificationState>;
    const validEmail = typeof parsed.email === 'string' && parsed.email.includes('@');
    const validTimestamp = typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt);
    const notExpired = validTimestamp && Date.now() - (parsed.createdAt as number) <= PENDING_VERIFICATION_TTL_MS;

    if (!validEmail || !validTimestamp || !notExpired) {
      clearPendingVerification();
      return null;
    }

    return {
      email: (parsed.email as string).trim().toLowerCase(),
      createdAt: parsed.createdAt as number,
    };
  } catch {
    clearPendingVerification();
    return null;
  }
}

export function hasSuspiciousAuthParams(search: string, hash: string): boolean {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
  return SUSPICIOUS_AUTH_PARAMS.some(
    (param) => searchParams.has(param) || hashParams.has(param)
  );
}

export function stripCurrentUrlParams(): void {
  if (typeof window === 'undefined') return;
  if (window.location.search || window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname);
  }
}
