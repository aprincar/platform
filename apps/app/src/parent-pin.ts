import { db } from '@aprincar/storage';

// A local barrier against accidental access. It is not authentication against
// a person who controls this browser or can modify its storage.
const ITERATIONS = 210_000;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 60_000;
type PinRecord = {
  version: 1;
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  salt: number[];
  hash: number[];
};
type LockRecord = { failures: number; until: number };

export function validParentPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

async function derive(pin: string, salt: Uint8Array, iterations: number): Promise<number[]> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits));
}

async function hashPin(pin: string, legacy = false): Promise<PinRecord> {
  if (!legacy && !validParentPin(pin)) throw new Error('Use de 4 a 8 dígitos.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    version: 1,
    algorithm: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: Array.from(salt),
    hash: await derive(pin, salt, ITERATIONS),
  };
}

function isPinRecord(value: unknown): value is PinRecord {
  const record = value as Partial<PinRecord> | null;
  return (
    !!record &&
    record.version === 1 &&
    record.algorithm === 'PBKDF2-SHA256' &&
    record.iterations === ITERATIONS &&
    Array.isArray(record.salt) &&
    record.salt.length === 16 &&
    Array.isArray(record.hash) &&
    record.hash.length === 32 &&
    [...record.salt, ...record.hash].every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
  );
}

export async function hasParentPin(): Promise<boolean> {
  const value = (await db.settings.get('parentPin'))?.value;
  return value !== undefined && value !== '';
}

// Existing credentials can only be replaced from a previously unlocked gate.
export async function setParentPin(
  pin: string,
  createOnly = false,
  authorizedFingerprint?: string | null,
): Promise<string> {
  const record = await hashPin(pin);
  await db.transaction('rw', db.settings, async () => {
    const existing = (await db.settings.get('parentPin'))?.value;
    if (createOnly && existing !== undefined && existing !== '') throw new Error('PIN já configurado.');
    if (!createOnly && (!authorizedFingerprint || JSON.stringify(existing) !== authorizedFingerprint))
      throw new Error('A autorização expirou.');
    await db.settings.put({ key: 'parentPin', value: record });
    await db.settings.delete('parentPinLock');
  });
  return JSON.stringify(record);
}

export async function parentPinFingerprint(): Promise<string> {
  return JSON.stringify((await db.settings.get('parentPin'))?.value);
}

export async function verifyParentPin(
  pin: string,
): Promise<{ fingerprint: string } | 'invalid' | 'locked' | 'unavailable'> {
  const saved = (await db.settings.get('parentPin'))?.value;
  const lock = (await db.settings.get('parentPinLock'))?.value as LockRecord | undefined;
  if (lock && Number.isFinite(lock.until) && lock.until > Date.now()) return 'locked';
  let valid = false;
  let upgraded: PinRecord | undefined;
  if (typeof saved === 'string' && saved.length) {
    valid = pin === saved;
    if (valid) {
      upgraded = await hashPin(pin, true);
    }
  } else if (isPinRecord(saved)) {
    const actual = await derive(pin, new Uint8Array(saved.salt), saved.iterations);
    valid = actual.reduce((diff, byte, i) => diff | (byte ^ saved.hash[i]!), 0) === 0;
  } else return 'unavailable';
  return db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get('parentPin'))?.value;
    // Credential changes in another tab invalidate the pending verification.
    if (JSON.stringify(current) !== JSON.stringify(saved)) return 'unavailable' as const;
    const state = (await db.settings.get('parentPinLock'))?.value as LockRecord | undefined;
    if (state && state.until > Date.now()) return 'locked' as const;
    if (valid) {
      if (upgraded) await db.settings.put({ key: 'parentPin', value: upgraded });
      await db.settings.delete('parentPinLock');
      return { fingerprint: JSON.stringify(upgraded ?? saved) };
    }
    const failures = (state?.failures ?? 0) + 1;
    const until = failures >= MAX_ATTEMPTS ? Date.now() + LOCK_MS : 0;
    await db.settings.put({ key: 'parentPinLock', value: { failures: until ? 0 : failures, until } });
    return until ? ('locked' as const) : ('invalid' as const);
  });
}
