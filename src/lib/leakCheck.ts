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
  { pattern: /\b(?:hostel|room\s*(?:no\.?|number)?|flat\s*(?:no\.?|number)?|address)\b/i, label: 'ghar/hostel ka address' },
  { pattern: /\b(?:roll\s*(?:no\.?|number)?|enrollment|registration\s*(?:no\.?|number)?)\b/i, label: 'college roll number' },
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
      title: 'Email address dikh raha hai',
      detail: 'Apna ya kisi aur ka email public Post/Story mein personal pehchaan jod sakta hai. Isse hatao.',
    });
  }

  if (PHONE_PATTERN.test(text)) {
    add({
      id: 'phone',
      severity: 'high',
      title: 'Phone number jaisa number mila',
      detail: '10-digit number ya +91 number aapki pehchaan aur location reveal kar sakta hai. Sirf zaroori ho toh hi rakho.',
    });
  }

  if (URL_PATTERN.test(text) || SOCIAL_HANDLE_PATTERN.test(text)) {
    add({
      id: 'link',
      severity: 'medium',
      title: 'Bahari link ya social handle mila',
      detail: 'Doosri site ya social profile ka link aapke is mode ko asli pehchaan se jod sakta hai. Check karo ki link dena zaroori hai.',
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
        title: 'Doosre mode ka handle mila',
        detail: `Caption mein ${layer.handle} (${layer.modeKind ?? 'doosra'} mode) ka handle hai. Ye dono modes ko aapas mein link kar sakta hai.`,
      });
    }
  }

  for (const cue of PERSONAL_CUES) {
    if (cue.pattern.test(text)) {
      add({
        id: `cue-${cue.label}`,
        severity: 'medium',
        title: 'Personal detail ka ishara',
        detail: `Text mein ${cue.label} jaisi cheez hai. Agar audience public hai toh isse hata lena behtar hai.`,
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
        title: 'Yahi media doosre mode mein pehle se hai',
        detail: `${source?.name ?? 'Doosre mode'} (${source?.handle ?? 'unknown handle'}) ki Post mein yahi photo/video pehle se publish hai. Isse dono modes ka connection samne aa sakta hai.`,
      });
    }
  }

  return issues;
}
