import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { PrivacySettings } from '../types';
import { PSEUDONYM_POOL } from './brand';

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/**
 * Deterministic per-thread anonymous alias. Threads never share an alias for the
 * same user, and the alias never equals the thread author's alias.
 */
export function pseudonymForThread(threadId: string, avoidAlias?: string) {
  const start = hashString(threadId) % PSEUDONYM_POOL.length;
  const first = PSEUDONYM_POOL[start];
  if (first.alias !== avoidAlias) return first;
  return PSEUDONYM_POOL[(start + 1) % PSEUDONYM_POOL.length];
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function timeAgo(timestamp: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}

export function formatClock(timestamp: number) {
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

export function formatCount(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 100_000) return `${Math.round(value / 1000)}K`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return `${value}`;
}

export function formatIndianNumber(value: number) {
  return new Intl.NumberFormat('en-IN').format(value);
}

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function normalizeHandle(value: string) {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .replace(/^\.+/, '')
    .slice(0, 24);
  return cleaned ? `@${cleaned.replace(/^@+/, '')}` : '';
}

export function calculatePrivacyScore(settings: PrivacySettings) {
  let score = 100;
  if (settings.showInKhoj) score -= 6;
  if (settings.readReceipts) score -= 4;
  if (settings.onlineStatus) score -= 5;
  if (settings.storyReceipts) score -= 4;
  if (settings.personalizedRecs) score -= 3;
  if (settings.contactSync) score -= 10;
  if (settings.notificationPreview) score -= 3;
  if (settings.dmPolicy === 'sab') score -= 6;
  else if (settings.dmPolicy === 'sathi') score -= 2;
  if (settings.commentPolicy === 'sab') score -= 3;
  else if (settings.commentPolicy === 'sathi') score -= 1;
  return Math.max(0, Math.min(100, score));
}

export function privacyLabel(score: number) {
  if (score >= 85) return { label: 'Strong Privacy', tone: 'text-emerald-300', hint: 'Your privacy controls are very strong.' };
  if (score >= 65) return { label: 'Decent Privacy', tone: 'text-sky-300', hint: 'You can make a few more things private.' };
  if (score >= 45) return { label: 'Needs Attention', tone: 'text-amber-300', hint: 'Quite a few things are being shared.' };
  return { label: 'Low Privacy', tone: 'text-rose-300', hint: 'Please check your privacy settings once.' };
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function clampText(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max).trim()}…` : value;
}
