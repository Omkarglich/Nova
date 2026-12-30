import type { Layer, Post } from '../types';

export type LeakSeverity = 'high' | 'medium';

export interface LeakIssue {
  id: string;
  severity: LeakSeverity;
  title: string;
  detail: string;
}

export interface LeakCheckInput {
  caption: string;
  image?: string;
  video?: string;
  ownLayers: Layer[];
  activeLayerId: string;
  posts: Post[];
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_PATTERN = /(?:\+?91[\s-]?)?[6-9]\d{9}\b/;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s]+/i;
const SOCIAL_HANDLE_PATTERN = /\b(?:instagram|insta|ig|snapchat|snap|telegram|whatsapp|twitter|x)\.com\/[^\s]+|@[a-z0-9._]{3,}/i;
const PERSONAL_CUES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(?:room\s*(?:no\.?|number)?|flat\s*(?:no\.?|number)?|address)\b/i, label: 'home address' },
  { pattern: /\b(?:roll\s*(?:no\.?|number)?|enrollment|registration\s*(?:no\.?|number)?)\b/i, label: 'roll number / ID' },
  { pattern: /\b(?:whatsapp|phone\s*number|mobile\s*number|call\s*me\s*on)\b/i, label: 'phone/WhatsApp number' },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function checkIdentityLeaks(input: LeakCheckInput): LeakIssue[] {
  const text = input.caption.trim();
  const issues: LeakIssue[] = [];
  const seen = new Set<string>();
  const add = (issue: LeakIssue) => {
    if (seen.has(issue.id)) return;
    seen.add(issue.id);
    issues.push(issue);
  };

  if (!text && !input.image && !input.video) return issues;

  if (EMAIL_PATTERN.test(text)) {
    add({
      id: 'email',
      severity: 'high',
      title: 'Email address is visible',
      detail: 'Your or someone else\'s email in a public Post/Story can reveal personal identity. Remove it.',
    });
  }

  if (PHONE_PATTERN.test(text)) {
    add({
      id: 'phone',
      severity: 'high',
      title: 'Found something like a phone number',
      detail: 'A 10-digit or +91 number can reveal your identity and location. Keep it only if it is really needed.',
    });
  }

  if (URL_PATTERN.test(text) || SOCIAL_HANDLE_PATTERN.test(text)) {
    add({
      id: 'link',
      severity: 'medium',
      title: 'Found an outside link or social handle',
      detail: 'A link to another site or social profile can connect this mode to your real identity. Check if the link is really needed.',
    });
  }

  const ownIds = new Set(input.ownLayers.filter((layer) => layer.isOwn).map((layer) => layer.id));
  const otherLayers = input.ownLayers.filter((layer) => layer.isOwn && layer.id !== input.activeLayerId && ownIds.has(layer.id));
  for (const layer of otherLayers) {
    const handle = layer.handle.replace(/^@/, '').trim().toLowerCase();
    if (handle.length < 3) continue;
    const pattern = new RegExp(`(?:^|[^a-z0-9._])@?${escapeRegExp(handle)}(?:$|[^a-z0-9._])`, 'i');
    if (pattern.test(text)) {
      add({
        id: `handle-${layer.id}`,
        severity: 'high',
        title: 'Found a handle from another mode',
        detail: `Your caption has the handle ${layer.handle} (${layer.modeKind ?? 'another'} mode). This can link both modes together.`,
      });
    }
  }

  for (const cue of PERSONAL_CUES) {
    if (cue.pattern.test(text)) {
      add({
        id: `cue-${cue.label}`,
        severity: 'medium',
        title: 'A hint of personal detail',
        detail: `The text includes something like ${cue.label}. If the audience is public, it is better to remove it.`,
      });
    }
  }

  const media = input.video || input.image;
  if (media) {
    const reused = input.posts.find(
      (post) =>
        post.layerId !== input.activeLayerId &&
        ownIds.has(post.layerId) &&
        ((input.video && post.video === input.video) || (input.image && post.image === input.image)),
    );
    if (reused) {
      const source = input.ownLayers.find((layer) => layer.id === reused.layerId);
      add({
        id: 'media-reuse',
        severity: 'high',
        title: 'This media is already in another mode',
        detail: `The same photo/video is already published in a Post by ${source?.name ?? 'another mode'} (${source?.handle ?? 'unknown handle'}). This can reveal a connection between both modes.`,
      });
    }
  }

  return issues;
}
