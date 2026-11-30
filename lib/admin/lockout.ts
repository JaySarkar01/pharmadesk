import "server-only";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

interface LockoutRecord {
  failedCount: number;
  lockedUntil: number | null;
}

const globalForAdminLockout = globalThis as unknown as {
  __pharmadeskAdminLockout?: Map<string, LockoutRecord>;
};

const lockoutStore =
  globalForAdminLockout.__pharmadeskAdminLockout ??
  new Map<string, LockoutRecord>();
globalForAdminLockout.__pharmadeskAdminLockout = lockoutStore;

export interface LockoutStatus {
  locked: boolean;
  retryAfterSeconds: number;
  failedCount: number;
}

export function getAdminLockoutStatus(key: string): LockoutStatus {
  const now = Date.now();
  const record = lockoutStore.get(key);

  if (!record) {
    return { locked: false, retryAfterSeconds: 0, failedCount: 0 };
  }

  if (record.lockedUntil && record.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((record.lockedUntil - now) / 1000),
      failedCount: record.failedCount,
    };
  }

  // Lockout expired: reset
  if (record.lockedUntil && record.lockedUntil <= now) {
    lockoutStore.delete(key);
    return { locked: false, retryAfterSeconds: 0, failedCount: 0 };
  }

  return {
    locked: false,
    retryAfterSeconds: 0,
    failedCount: record.failedCount,
  };
}

export function recordAdminFailedAttempt(key: string): LockoutStatus {
  const now = Date.now();
  const current = lockoutStore.get(key);
  const nextCount = (current?.failedCount ?? 0) + 1;

  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_DURATION_MS;
    lockoutStore.set(key, { failedCount: nextCount, lockedUntil });
    return {
      locked: true,
      retryAfterSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      failedCount: nextCount,
    };
  }

  lockoutStore.set(key, { failedCount: nextCount, lockedUntil: null });
  return {
    locked: false,
    retryAfterSeconds: 0,
    failedCount: nextCount,
  };
}

export function clearAdminFailedAttempts(key: string): void {
  lockoutStore.delete(key);
}
