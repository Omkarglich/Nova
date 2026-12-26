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

export type { AppLockConfig, AppLockOptions };
