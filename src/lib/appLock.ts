import type { AppLockConfig, AppLockOptions } from '../types';

const STORAGE_KEY = 'nova-app-lock-v1';
const PBKDF2_ITERATIONS = 120_000;
const DEFAULT_OPTIONS: Required<AppLockOptions> = {
  lockOnSecret: true,
  autoLockMinutes: 5,
};
const VALID_AUTO_LOCK = [0, 1, 5, 15, 30];

export interface AppLockPublicSettings {
  enabled: boolean;
  lockOnSecret: boolean;
  autoLockMinutes: number;
  passkeyEnabled: boolean;
}

export function readAppLockConfig(): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (!parsed || parsed.enabled !== true) return null;
    if (typeof parsed.salt !== 'string' || !parsed.salt) return null;
    if (typeof parsed.pinHash !== 'string' || !parsed.pinHash) return null;
    return {
      version: 1,
      enabled: true,
      salt: parsed.salt,
      pinHash: parsed.pinHash,
      iterations: typeof parsed.iterations === 'number' && parsed.iterations > 0 ? parsed.iterations : PBKDF2_ITERATIONS,
      lockOnSecret: parsed.lockOnSecret !== false,
      autoLockMinutes: VALID_AUTO_LOCK.includes(Number(parsed.autoLockMinutes)) ? Number(parsed.autoLockMinutes) : DEFAULT_OPTIONS.autoLockMinutes,
      passkeyCredentialId: typeof parsed.passkeyCredentialId === 'string' && parsed.passkeyCredentialId ? parsed.passkeyCredentialId : undefined,
    };
  } catch {
    return null;
  }
}

export function toPublicAppLock(config: AppLockConfig | null): AppLockPublicSettings | null {
  if (!config?.enabled) return null;
  return {
    enabled: true,
    lockOnSecret: config.lockOnSecret,
    autoLockMinutes: config.autoLockMinutes,
    passkeyEnabled: Boolean(config.passkeyCredentialId),
  };
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

function writeConfig(config: AppLockConfig | null) {
  try {
    if (config?.enabled) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable (private mode/quota). The in-memory session still locks.
  }
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function fallbackHash(value: string): string {
  // Only used when SubtleCrypto is unavailable (non-secure contexts).
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + code, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.repeat(4);
}

async function derivePinHash(pin: string, salt: string, iterations: number): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return fallbackHash(`${salt}:${pin}:${iterations}`);
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeOptions(options?: AppLockOptions): Required<AppLockOptions> {
  return {
    lockOnSecret: options?.lockOnSecret ?? DEFAULT_OPTIONS.lockOnSecret,
    autoLockMinutes:
      options?.autoLockMinutes !== undefined && VALID_AUTO_LOCK.includes(options.autoLockMinutes)
        ? options.autoLockMinutes
        : DEFAULT_OPTIONS.autoLockMinutes,
  };
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}

export async function createAppLockConfig(pin: string, options?: AppLockOptions, previous?: AppLockConfig | null): Promise<AppLockConfig> {
  if (!isValidPin(pin)) throw new Error('PIN 4 se 8 digits ka hona chahiye.');
  const chosen = sanitizeOptions(options ?? previous ?? undefined);
  const salt = randomSalt();
  const iterations = previous?.iterations && previous.iterations > 0 ? previous.iterations : PBKDF2_ITERATIONS;
  const pinHash = await derivePinHash(pin, salt, iterations);
  const config: AppLockConfig = {
    version: 1,
    enabled: true,
    salt,
    pinHash,
    iterations,
    lockOnSecret: chosen.lockOnSecret,
    autoLockMinutes: chosen.autoLockMinutes,
    ...(previous?.passkeyCredentialId ? { passkeyCredentialId: previous.passkeyCredentialId } : {}),
  };
  writeConfig(config);
  return config;
}

export async function verifyAppLockPin(pin: string, config = readAppLockConfig()): Promise<boolean> {
  if (!config?.enabled) return false;
  if (!isValidPin(pin)) return false;
  try {
    const candidate = await derivePinHash(pin, config.salt, config.iterations);
    return constantTimeEqual(candidate, config.pinHash);
  } catch {
    return false;
  }
}

export async function saveAppLockOptions(
  options: AppLockOptions,
  current = readAppLockConfig(),
): Promise<AppLockConfig> {
  if (!current?.enabled) throw new Error('Pehle App Lock setup karo.');
  const next: AppLockConfig = { ...current, ...sanitizeOptions({ ...current, ...options }) };
  writeConfig(next);
  return next;
}

export function clearAppLockConfig() {
  writeConfig(null);
}

/* ------------------------------ Passkey unlock ------------------------------
 * Optional convenience on top of the PIN. The credential stays on this device
 * (platform authenticator: screen lock / fingerprint / face). The PIN always
 * remains the fallback, and nothing is sent to or stored on NOVA servers.
 * ------------------------------------------------------------------------- */

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

function base64UrlEncode(bytes: Uint8Array | ArrayBuffer): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let index = 0; index < view.length; index += 1) binary += String.fromCharCode(view[index]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const pad = (4 - (value.length % 4)) % 4;
  const binary = atob(`${value.replace(/-/g, '+').replace(/_/g, '/')}${'='.repeat(pad)}`);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof PublicKeyCredential !== 'undefined' &&
    !!navigator.credentials &&
    typeof navigator.credentials.create === 'function' &&
    typeof navigator.credentials.get === 'function'
  );
}

export async function isPlatformPasskeyAvailable(): Promise<boolean> {
  if (!isPasskeySupported()) return false;
  try {
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function passkeyErrorMessage(error: unknown, mode: 'setup' | 'verify'): string {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') {
    return mode === 'setup'
      ? 'Passkey setup cancel ho gaya ya time out ho gaya.'
      : 'Passkey verify cancel ho gaya. PIN se unlock karo.';
  }
  if (name === 'InvalidStateError') return 'Is device par passkey pehle se registered hai. Purani passkey hata kar dobara try karo.';
  if (name === 'NotSupportedError') return 'Is device/browser par biometric passkey support nahi hai.';
  if (name === 'SecurityError') return 'Passkey sirf HTTPS ya localhost par kaam karti hai.';
  return mode === 'setup'
    ? 'Passkey setup nahi hui. Dobara try karo ya PIN use karo.'
    : 'Passkey verify nahi hui. PIN try karo.';
}

function passkeyRpId(): string {
  return window.location.hostname || 'localhost';
}

export async function registerAppLockPasskey(
  account: { email?: string; name?: string },
  current = readAppLockConfig(),
): Promise<AppLockConfig> {
  if (!current?.enabled) throw new Error('Pehle PIN se App Lock setup karo.');
  if (!isPasskeySupported()) throw new Error('Is browser mein passkey support nahi hai.');
  if (!(await isPlatformPasskeyAvailable())) {
    throw new Error('Is device par biometric/screen-lock passkey setup nahi hai.');
  }
  const rpId = passkeyRpId();
  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: randomBytes(32),
    rp: { name: 'NOVA', id: rpId },
    user: {
      id: randomBytes(16),
      name: account.email?.trim() || 'nova-user',
      displayName: account.name?.trim() || 'NOVA User',
    },
    pubKeyCredParams: [
      { alg: -7, type: 'public-key' },
      { alg: -257, type: 'public-key' },
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      residentKey: 'preferred',
      userVerification: 'required',
    },
    timeout: 60_000,
    attestation: 'none',
  };
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null;
  } catch (error) {
    throw new Error(passkeyErrorMessage(error, 'setup'));
  }
  if (!credential || !credential.rawId) throw new Error('Passkey ban nahi payi. Dobara try karo.');
  const next: AppLockConfig = {
    ...current,
    passkeyCredentialId: base64UrlEncode(new Uint8Array(credential.rawId)),
  };
  writeConfig(next);
  return next;
}

export function removeAppLockPasskey(current = readAppLockConfig()): AppLockConfig | null {
  if (!current?.enabled) return current;
  const next: AppLockConfig = { ...current };
  delete next.passkeyCredentialId;
  writeConfig(next);
  return next;
}

export async function verifyAppLockPasskey(current = readAppLockConfig()): Promise<boolean> {
  if (!current?.enabled || !current.passkeyCredentialId) return false;
  if (!isPasskeySupported()) throw new Error('Is browser mein passkey support nahi hai. PIN use karo.');
  let assertion: PublicKeyCredential | null;
  try {
    assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId: passkeyRpId(),
        allowCredentials: [
          {
            id: base64UrlDecode(current.passkeyCredentialId),
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw new Error(passkeyErrorMessage(error, 'verify'));
  }
  return Boolean(assertion);
}

export type { AppLockConfig, AppLockOptions };
