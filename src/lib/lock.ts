import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { create } from 'zustand';
import { hashPin, newSalt } from './crypto';
import { db } from './db';
import { isNative } from './native';

/**
 * PIN or fingerprint for the journal. The PIN itself is never stored, only a
 * salted hash, and it is kept out of backups. This keeps other people who pick
 * up the phone out of the journal; it does not encrypt the data on the phone.
 */
interface LockConfig {
  hash: string;
  salt: string;
  biometric: boolean;
  fails: number;
  /** no new try before this time (ms) */
  waitUntil: number;
}

interface LockState {
  loaded: boolean;
  config: LockConfig | null;
  unlocked: boolean;
  load: () => Promise<void>;
  setPin: (pin: string) => Promise<void>;
  tryPin: (pin: string) => Promise<boolean>;
  setBiometric: (on: boolean) => Promise<void>;
  remove: () => Promise<void>;
  lock: () => void;
  unlock: () => void;
}

export const RELOCK_MS = 60_000;
const KEY = 'journal-lock';

export const useLock = create<LockState>((set, get) => {
  const save = async (config: LockConfig | null) => {
    set({ config });
    if (config) await db.kv.put({ key: KEY, value: config });
    else await db.kv.delete(KEY);
  };
  return {
    loaded: false,
    config: null,
    unlocked: false,
    load: async () => {
      const c = await db.kv.get(KEY);
      set({ config: (c?.value as LockConfig) ?? null, loaded: true });
    },
    setPin: async (pin) => {
      const salt = newSalt();
      const hash = await hashPin(pin, salt);
      await save({ hash, salt, biometric: get().config?.biometric ?? false, fails: 0, waitUntil: 0 });
      set({ unlocked: true });
    },
    tryPin: async (pin) => {
      const c = get().config;
      if (!c) return true;
      if (Date.now() < c.waitUntil) return false;
      const ok = (await hashPin(pin, c.salt)) === c.hash;
      if (ok) {
        await save({ ...c, fails: 0, waitUntil: 0 });
        set({ unlocked: true });
        return true;
      }
      const fails = c.fails + 1;
      // after 5 wrong tries: 30 s, then 1, 2, 4… minutes, at most an hour
      const waitUntil = fails < 5 ? 0 : Date.now() + Math.min(3_600_000, 30_000 * 2 ** (fails - 5));
      await save({ ...c, fails, waitUntil });
      return false;
    },
    setBiometric: async (on) => {
      const c = get().config;
      if (c) await save({ ...c, biometric: on });
    },
    remove: async () => {
      await save(null);
      set({ unlocked: false });
    },
    lock: () => set({ unlocked: false }),
    unlock: () => set({ unlocked: true }),
  };
});

export const isLocked = (s: Pick<LockState, 'loaded' | 'config' | 'unlocked'>) => !s.loaded || (!!s.config && !s.unlocked);

export async function phoneSecurity(): Promise<{ biometric: boolean; screenLock: boolean }> {
  if (!isNative()) return { biometric: false, screenLock: false };
  try {
    const r = await BiometricAuth.checkBiometry();
    return { biometric: r.isAvailable, screenLock: r.deviceIsSecure };
  } catch {
    return { biometric: false, screenLock: false };
  }
}

/** Ask Android for the fingerprint, or with `screenLock` for the phone's own PIN or pattern too */
export async function askPhone(title: string, screenLock = false): Promise<boolean> {
  try {
    await BiometricAuth.authenticate({ androidTitle: title, reason: title, cancelTitle: 'Cancel', allowDeviceCredential: screenLock });
    return true;
  } catch {
    return false;
  }
}

/** Lock again one minute after the app is left */
export function watchLeaving(): () => void {
  let left = 0;
  const on = () => {
    if (document.visibilityState === 'hidden') left = Date.now();
    else if (left && Date.now() - left > RELOCK_MS) useLock.getState().lock();
  };
  document.addEventListener('visibilitychange', on);
  return () => document.removeEventListener('visibilitychange', on);
}
