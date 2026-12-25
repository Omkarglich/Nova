import { initialAuthUrl } from './supabase';
import type { LayerPrivacy, OnboardingInput } from '../types';

export type VerificationMethod = 'confirm' | 'magiclink';

export interface SignupDraft {
  name: string;
  email: string;
  college: string;
  handle: string;
  bio: string;
  privacy: LayerPrivacy;
  interests: string[];
  layerName?: string;
}

export interface PendingSignup {
  draft: SignupDraft;
  method: VerificationMethod;
  nonce: string;
  createdAt: number;
  verified: boolean;
}

export interface AuthCallbackInfo {
  verified: boolean;
  nonce: string | null;
  type: string | null;
  hasToken: boolean;
  error: string | null;
}

const PENDING_KEY = 'nova-pending-signup-v1';

/**
 * Development switch: email verification is paused while the rest of NOVA is
 * being built. While false, Supabase Confirm email must stay OFF (Sign In /
 * Providers → Email) so signUp returns a session immediately and no email is
 * sent. Set this to true (and enable Confirm email + custom SMTP in Supabase
 * Auth) when email verification should be required again. The whole
 * verification flow below is kept intact for that switch.
 */
export const EMAIL_VERIFICATION_ENABLED = false;

export function toSignupDraft(input: OnboardingInput): SignupDraft {
  return {
    name: input.name.trim(),
    email: input.email.trim(),
    college: input.college.trim(),
    handle: input.handle,
    bio: input.bio.trim(),
    privacy: input.privacy,
    interests: [...input.interests],
    layerName: input.layerName?.trim() || undefined,
  };
}

export function sanitizeSignupDraft(value: unknown): SignupDraft | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const college = typeof raw.college === 'string' ? raw.college.trim().slice(0, 120) : '';
  const handle = typeof raw.handle === 'string' ? raw.handle : '@mera.profile';
  const bio = typeof raw.bio === 'string' ? raw.bio.trim().slice(0, 240) : '';
  const privacy: LayerPrivacy = raw.privacy === 'khula' ? 'khula' : 'niji';
  const interests = Array.isArray(raw.interests)
    ? raw.interests.filter((item): item is string => typeof item === 'string').slice(0, 6)
    : [];
  const layerName = typeof raw.layerName === 'string' ? raw.layerName.trim().slice(0, 60) : undefined;
  return { name, email, college, handle, bio, privacy, interests, layerName };
}

export function makeSignupNonce(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // Fall through to a timestamp based nonce.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function buildVerificationRedirectUrl(nonce: string): string {
  const url = new URL('/', window.location.origin);
  url.searchParams.set('email_verified', '1');
  url.searchParams.set('signup_nonce', nonce);
  return url.toString();
}

/**
 * Reads the URL captured before Supabase Auth consumed the tokens. Supports
 * both the implicit hash flow (`#access_token=...&type=signup|magiclink`) and
 * the PKCE flow (`?code=...`) plus our own `?email_verified=1&signup_nonce=...`.
 */
export function readAuthCallback(): AuthCallbackInfo {
  const raw = initialAuthUrl || (typeof window !== 'undefined' ? window.location.href : '');
  try {
    const url = new URL(raw);
    const query = url.searchParams;
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const type = hash.get('type') ?? query.get('type');
    const nonce = query.get('signup_nonce') ?? hash.get('signup_nonce');
    const error = hash.get('error_description') ?? query.get('error_description') ?? hash.get('error') ?? query.get('error');
    const hasToken = Boolean(
      hash.get('access_token') ||
        query.get('access_token') ||
        query.get('code') ||
        query.get('token_hash'),
    );
    const verified =
      query.get('email_verified') === '1' ||
      (type !== null && ['signup', 'magiclink', 'email'].includes(type)) ||
      hasToken;
    return { verified, nonce, type, hasToken, error };
  } catch {
    return { verified: false, nonce: null, type: null, hasToken: false, error: null };
  }
}

export function savePendingSignup(
  draft: SignupDraft,
  method: VerificationMethod,
  nonce: string,
  verified = false,
): PendingSignup {
  const pending: PendingSignup = {
    draft,
    method,
    nonce,
    createdAt: Date.now(),
    verified,
  };
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Storage may be unavailable (private mode/quota). The in-memory flow still works.
  }
  return pending;
}

export function readPendingSignup(): PendingSignup | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSignup>;
    const draft = sanitizeSignupDraft(parsed.draft);
    if (!draft) return null;
    if (parsed.method !== 'confirm' && parsed.method !== 'magiclink') return null;
    if (typeof parsed.nonce !== 'string' || !parsed.nonce) return null;
    return {
      draft,
      method: parsed.method,
      nonce: parsed.nonce,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      verified: Boolean(parsed.verified),
    };
  } catch {
    return null;
  }
}

export function markPendingSignupVerified(nonce?: string): PendingSignup | null {
  const pending = readPendingSignup();
  if (!pending) return null;
  if (nonce && pending.nonce !== nonce) return pending;
  return savePendingSignup(pending.draft, pending.method, pending.nonce, true);
}

export function clearPendingSignup() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function callbackMatchesPending(pending: PendingSignup, callback: AuthCallbackInfo): boolean {
  if (pending.verified) return true;
  if (!callback.verified) return false;
  if (callback.nonce) return callback.nonce === pending.nonce;
  // Redirect URL may have fallen back to the project's Site URL (no nonce).
  // A signup/magiclink callback or hash token is still proof the email link was opened.
  return callback.type !== null || callback.hasToken || pending.method === 'confirm';
}
