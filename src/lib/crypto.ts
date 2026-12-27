/** Small helpers over the browser's built-in Web Crypto. No libraries, nothing leaves the device. */

const ROUNDS = 310_000;

export const cryptoReady = () => typeof crypto !== 'undefined' && !!crypto.subtle;

const toB64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

const base = (secret: string, use: 'deriveBits' | 'deriveKey') => crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, [use]);

export const newSalt = () => toB64(random(16));

export async function hashPin(pin: string, salt: string): Promise<string> {
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: ROUNDS }, await base(pin, 'deriveBits'), 256);
  return toB64(bits);
}

export interface Sealed {
  v: 1;
  rounds: number;
  salt: string;
  iv: string;
  data: string;
}

const aesKey = async (password: string, salt: Uint8Array<ArrayBuffer>, rounds: number, use: 'encrypt' | 'decrypt') =>
  crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, await base(password, 'deriveKey'), { name: 'AES-GCM', length: 256 }, false, [use]);

/** Encrypt a value with a password (AES-256-GCM) */
export async function seal(value: unknown, password: string): Promise<Sealed> {
  const salt = random(16);
  const iv = random(12);
  const key = await aesKey(password, salt, ROUNDS, 'encrypt');
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { v: 1, rounds: ROUNDS, salt: toB64(salt), iv: toB64(iv), data: toB64(data) };
}

/** Throws when the password is wrong or the data was changed */
export async function unseal<T>(s: Sealed, password: string): Promise<T> {
  const key = await aesKey(password, fromB64(s.salt), s.rounds, 'decrypt');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(s.iv) }, key, fromB64(s.data));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}
