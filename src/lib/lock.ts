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
interface Secret {
  hash: string;
  salt: string;
}

interface LockConfig {
  hash: string;
  salt: string;
  biometric: boolean;
  /** the same PIN also covers the notes */
  notes?: boolean;
  fails: number;
  /** no new try before this time (ms) */
  waitUntil: number;
  /** ways back in when the PIN is forgotten; only hashes of the answer and the code are kept */
  question?: Secret & { text: string };
  code?: Secret;
}

interface LockState {
  loaded: boolean;
  config: LockConfig | null;
  unlocked: boolean;
  load: () => Promise<void>;
  setPin: (pin: string) => Promise<void>;
  tryPin: (pin: string) => Promise<boolean>;
  setQuestion: (text: string, answer: string) => Promise<void>;
  /** makes a new code and returns it; it cannot be shown again */
  newCode: () => Promise<string>;
  tryRecovery: (kind: 'question' | 'code', secret: string) => Promise<boolean>;
  setBiometric: (on: boolean) => Promise<void>;
  setNotes: (on: boolean) => Promise<void>;
  remove: () => Promise<void>;
  lock: () => void;
  unlock: () => void;
}

export const RELOCK_MS = 60_000;
const KEY = 'journal-lock';

/** Capital letters, extra spaces and closing punctuation do not matter in an answer */
export const plainAnswer = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,]+$/, '');
const plainCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

// no 0/O or 1/I/L, which are easy to mix up on paper
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomCode(): string {
  let s = '';
  while (s.length < 12) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < 248) s += LETTERS[b % LETTERS.length];
  }
  return s;
}

export const useLock = create<LockState>((set, get) => {
  const save = async (config: LockConfig | null) => {
    set({ config });
    if (config) await db.kv.put({ key: KEY, value: config });
    else await db.kv.delete(KEY);
  };
  /** One count of wrong tries for the PIN, the answer and the code together */
  const attempt = async (secret: string, against?: Secret): Promise<boolean> => {
    const c = get().config;
    if (!c || !against || Date.now() < c.waitUntil) return false;
    if ((await hashPin(secret, against.salt)) === against.hash) {
      await save({ ...c, fails: 0, waitUntil: 0 });
      return true;
    }
    const fails = c.fails + 1;
    // after 5 wrong tries: 30 s, then 1, 2, 4… minutes, at most an hour
    const waitUntil = fails < 5 ? 0 : Date.now() + Math.min(3_600_000, 30_000 * 2 ** (fails - 5));
    await save({ ...c, fails, waitUntil });
    return false;
  };
  const scramble = async (secret: string): Promise<Secret> => {
    const salt = newSalt();
    return { salt, hash: await hashPin(secret, salt) };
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
      const c = get().config;
      await save({ hash, salt, biometric: c?.biometric ?? false, notes: c?.notes, fails: 0, waitUntil: 0, question: c?.question, code: c?.code });
      set({ unlocked: true });
    },
    tryPin: async (pin) => {
      const c = get().config;
      if (!c) return true;
      if (!(await attempt(pin, c))) return false;
      set({ unlocked: true });
      return true;
    },
    setQuestion: async (text, answer) => {
      const c = get().config;
      if (c) await save({ ...c, question: { text: text.trim(), ...(await scramble(plainAnswer(answer))) } });
    },
    newCode: async () => {
      const code = randomCode();
      const c = get().config;
      if (c) await save({ ...c, code: await scramble(code) });
      return code.match(/.{4}/g)!.join('-');
    },
    tryRecovery: (kind, secret) => attempt(kind === 'question' ? plainAnswer(secret) : plainCode(secret), get().config?.[kind]),
    setBiometric: async (on) => {
      const c = get().config;
      if (c) await save({ ...c, biometric: on });
    },
    setNotes: async (on) => {
      const c = get().config;
      if (c) await save({ ...c, notes: on });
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

/** Notes are covered only when that was switched on */
export const notesLocked = (s: Pick<LockState, 'loaded' | 'config' | 'unlocked'>) => !s.loaded || (!!s.config?.notes && !s.unlocked);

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
