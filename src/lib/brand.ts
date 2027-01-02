import type { LayerModeKind } from '../types';

export const GRADIENTS = {
  violet: 'from-violet-500 via-fuchsia-500 to-pink-500',
  sky: 'from-sky-400 via-blue-500 to-indigo-600',
  sunset: 'from-amber-400 via-orange-500 to-rose-500',
  rose: 'from-pink-500 via-rose-500 to-orange-400',
  emerald: 'from-emerald-400 via-teal-500 to-cyan-500',
  gold: 'from-yellow-300 via-amber-400 to-orange-500',
  plum: 'from-purple-500 via-violet-500 to-indigo-500',
  ocean: 'from-cyan-400 via-sky-500 to-blue-600',
  berry: 'from-fuchsia-500 via-pink-500 to-rose-500',
  mint: 'from-teal-300 via-emerald-400 to-green-500',
  indigo: 'from-indigo-500 via-violet-600 to-fuchsia-600',
  fire: 'from-orange-500 via-red-500 to-rose-600',
  lavender: 'from-indigo-400 via-purple-400 to-pink-400',
  slate: 'from-slate-500 via-slate-600 to-slate-800',
} as const;

export const AVATAR_GRADIENTS = Object.values(GRADIENTS);

/* -------------------------------------------------------------------------- */
/* LIFE MODES - accents and metadata                                          */
/* -------------------------------------------------------------------------- */

export const MODE_ACCENT_META: Record<
  string,
  { label: string; chip: string; soft: string; border: string; dot: string; gradient: string; glow: string }
> = {
  violet: {
    label: 'Violet',
    chip: 'bg-violet-500/15 text-violet-200',
    soft: 'bg-violet-500/10',
    border: 'border-violet-400/30',
    dot: 'bg-violet-400',
    gradient: GRADIENTS.violet,
    glow: 'shadow-violet-500/25',
  },
  sky: {
    label: 'Sky',
    chip: 'bg-sky-500/15 text-sky-200',
    soft: 'bg-sky-500/10',
    border: 'border-sky-400/30',
    dot: 'bg-sky-400',
    gradient: GRADIENTS.ocean,
    glow: 'shadow-sky-500/25',
  },
  pink: {
    label: 'Pink',
    chip: 'bg-pink-500/15 text-pink-200',
    soft: 'bg-pink-500/10',
    border: 'border-pink-400/30',
    dot: 'bg-pink-400',
    gradient: GRADIENTS.berry,
    glow: 'shadow-pink-500/25',
  },
  slate: {
    label: 'Slate',
    chip: 'bg-slate-500/20 text-slate-200',
    soft: 'bg-slate-500/10',
    border: 'border-slate-400/30',
    dot: 'bg-slate-300',
    gradient: GRADIENTS.slate,
    glow: 'shadow-slate-500/25',
  },
  emerald: {
    label: 'Emerald',
    chip: 'bg-emerald-500/15 text-emerald-200',
    soft: 'bg-emerald-500/10',
    border: 'border-emerald-400/30',
    dot: 'bg-emerald-400',
    gradient: GRADIENTS.emerald,
    glow: 'shadow-emerald-500/25',
  },
  amber: {
    label: 'Amber',
    chip: 'bg-amber-500/15 text-amber-200',
    soft: 'bg-amber-500/10',
    border: 'border-amber-400/30',
    dot: 'bg-amber-400',
    gradient: GRADIENTS.gold,
    glow: 'shadow-amber-500/25',
  },
  rose: {
    label: 'Rose',
    chip: 'bg-rose-500/15 text-rose-200',
    soft: 'bg-rose-500/10',
    border: 'border-rose-400/30',
    dot: 'bg-rose-400',
    gradient: GRADIENTS.rose,
    glow: 'shadow-rose-500/25',
  },
  indigo: {
    label: 'Indigo',
    chip: 'bg-indigo-500/15 text-indigo-200',
    soft: 'bg-indigo-500/10',
    border: 'border-indigo-400/30',
    dot: 'bg-indigo-400',
    gradient: GRADIENTS.indigo,
    glow: 'shadow-indigo-500/25',
  },
};

export const MODE_ACCENT_OPTIONS = Object.keys(MODE_ACCENT_META);

export function modeAccent(accent: string | undefined) {
  return MODE_ACCENT_META[accent ?? ''] ?? MODE_ACCENT_META.violet;
}

export function accentGradient(accent: string | undefined) {
  return modeAccent(accent).gradient;
}

export const MODE_KIND_META: Record<
  LayerModeKind,
  { label: string; icon: string; accent: string; blurb: string; audience: 'friends' | 'creator' | 'secret' | 'custom' }
> = {
  friends: {
    label: 'Friends',
    icon: '🌙',
    accent: 'violet',
    blurb: 'Personal posts, approved friends, private stories and close-circle moments.',
    audience: 'friends',
  },
  creator: {
    label: 'Creator',
    icon: '✨',
    accent: 'pink',
    blurb: 'Public creator profile — photos, videos, projects and discovery.',
    audience: 'creator',
  },
  secret: {
    label: 'Secret',
    icon: '🎭',
    accent: 'slate',
    blurb: 'Hidden identity — anonymous discussions, questions and polls.',
    audience: 'secret',
  },
  custom: {
    label: 'Custom',
    icon: '🧩',
    accent: 'emerald',
    blurb: 'Your own mode, your own identity and your own people.',
    audience: 'custom',
  },
};

export const MODE_ICON_OPTIONS = ['🌙', '✨', '🎭', '📸', '💻', '🎧', '📚', '🏏', '🎬', '🌿', '🔥', '🎙️', '🧩', '💜', '🧋', '🎨', '🏡', '⚡', '🌍'];

export const INTERESTS = [
  { name: 'Chai', emoji: '☕' },
  { name: 'Coding', emoji: '💻' },
  { name: 'Music', emoji: '🎧' },
  { name: 'Photography', emoji: '📷' },
  { name: 'Travel', emoji: '🧳' },
  { name: 'Books', emoji: '📚' },
  { name: 'Cricket', emoji: '🏏' },
  { name: 'Fashion', emoji: '👗' },
  { name: 'Startups', emoji: '🚀' },
  { name: 'Art', emoji: '🎨' },
  { name: 'Poetry', emoji: '✍️' },
  { name: 'Fitness', emoji: '🏃' },
  { name: 'Films', emoji: '🎬' },
  { name: 'Food', emoji: '🍜' },
  { name: 'Gaming', emoji: '🎮' },
  { name: 'Debate', emoji: '🎙️' },
];

export const PSEUDONYM_POOL = [
  { alias: 'Blue Feather', color: '#38BDF8' },
  { alias: 'Golden Star', color: '#FBBF24' },
  { alias: 'Green Leaf', color: '#34D399' },
  { alias: 'Pink Cloud', color: '#F472B6' },
  { alias: 'Silver Star', color: '#CBD5E1' },
  { alias: 'Yellow Feather', color: '#FACC15' },
  { alias: 'Blue Wave', color: '#60A5FA' },
  { alias: 'Red Thread', color: '#FB7185' },
  { alias: 'White Paper', color: '#E2E8F0' },
  { alias: 'Dark Night', color: '#A78BFA' },
];

export interface GlossaryEntry {
  term: string;
  english: string;
  meaning: string;
  group: 'Core' | 'Content' | 'Social' | 'Privacy';
}

export const GLOSSARY: GlossaryEntry[] = [
  // ---------- Core ----------
  { term: 'Profile', english: 'Profile', meaning: 'Your identity in one mode — name, handle, bio and interests. Every mode has its own separate Profile.', group: 'Core' },
  { term: 'Account', english: 'Login', meaning: 'Your private login identity. Nobody else can see it — it is only linked to your login and privacy settings.', group: 'Core' },
  { term: 'Life Mode', english: 'Life Modes', meaning: 'One Account, many identities — Friends, Creator, Secret and your own custom modes. Each mode has its own Profile, Feed, Chat and Notifications.', group: 'Core' },
  { term: 'Home', english: 'Home Feed', meaning: 'Your Feed shows new Posts and Stories from Profiles you follow and your Circles.', group: 'Core' },
  { term: 'Followers', english: 'Followers', meaning: 'People who follow your Profile. To follow someone, tap “Follow”.', group: 'Core' },
  { term: 'Following', english: 'Following', meaning: 'Profiles you follow — their new Posts appear in your Home feed.', group: 'Core' },
  { term: 'Chat', english: 'Messages', meaning: 'Private messaging. If someone does not follow you, their message arrives as a Message Request first.', group: 'Core' },
  { term: 'Message Request', english: 'Message Request', meaning: 'The first message from an unknown Profile. Chat starts only after you accept it.', group: 'Core' },
  { term: 'Notifications', english: 'Notifications', meaning: 'Likes, Comments, Follow requests, Anonymous discussions and Privacy alerts — all in one place.', group: 'Core' },

  // ---------- Content ----------
  { term: 'Post', english: 'Post', meaning: 'A permanent share with a photo, video or text. Plural: Posts.', group: 'Content' },
  { term: 'Story', english: 'Story', meaning: 'A Story that disappears in 24 hours. It stays saved in Story Archive.', group: 'Content' },
  { term: 'Blink', english: 'Blinks', meaning: 'A photo or video sent in Friends mode that disappears after one open or 24 hours.', group: 'Content' },
  { term: 'Blink unread', english: 'New Blink', meaning: 'An unopened Blink waiting in Friends mode. Open it once and it disappears.', group: 'Content' },
  { term: 'Like', english: 'Like', meaning: 'The heart you tap to like a Post.', group: 'Content' },
  { term: 'Comment', english: 'Comment', meaning: 'Your opinion below a Post. Plural: Comments.', group: 'Content' },
  { term: 'Share', english: 'Share', meaning: 'Send a Post or Story to others.', group: 'Content' },
  { term: 'Save', english: 'Save', meaning: 'Keep Posts in your private Saved collection.', group: 'Content' },

  // ---------- Social ----------
  { term: 'Circles', english: 'Private Circles', meaning: 'A private group of trusted people who join only by invite. Circle Posts and Chat never go outside.', group: 'Social' },
  { term: 'Discover', english: 'Discover & Search', meaning: 'Find new Profiles, Posts and Anonymous threads — public content only.', group: 'Social' },
  { term: 'Interests', english: 'Interests', meaning: 'What you like — Chai, Coding, Music and more. It makes Discover better.', group: 'Social' },
  { term: 'Trending', english: 'Trending Today', meaning: 'Topics and Anonymous threads being discussed the most today.', group: 'Social' },
  { term: 'Anonymous', english: 'Anonymous Discussions', meaning: 'Open discussions without a name. Every thread gives you a new Anonymous Name.', group: 'Social' },
  { term: 'Anonymous Name', english: 'Anonymous Alias', meaning: 'A temporary name given only for one thread. It is not linked to any other thread.', group: 'Social' },

  // ---------- Privacy ----------
  { term: 'Privacy', english: 'Privacy Center', meaning: 'Your privacy control room — settings, Consent History, data download and devices, all in one place.', group: 'Privacy' },
  { term: 'Privacy Score', english: 'Privacy Score', meaning: 'A 0–100 score for your privacy settings. The more things you keep private, the higher the score.', group: 'Privacy' },
  { term: 'Consent History', english: 'Consent Receipts', meaning: 'A full record of when you gave or took back permission for something.', group: 'Privacy' },
  { term: 'Block', english: 'Block', meaning: 'Fully block a Profile — no content, no Chat, no Followers.', group: 'Privacy' },
  { term: 'Mute', english: 'Mute', meaning: 'Stop seeing their content without letting them know.', group: 'Privacy' },
  { term: 'Report', english: 'Report', meaning: 'Send a Report about wrong content or behaviour to NOVA Moderators and the team.', group: 'Privacy' },
  { term: 'Download Data', english: 'Export Data', meaning: 'Download all your data in a JSON file.', group: 'Privacy' },
  { term: 'Delete Account', english: 'Delete Account', meaning: 'Permanently delete your Account and all linked data.', group: 'Privacy' },
  { term: 'Active Status', english: 'Online Status', meaning: 'Lets others see whether you are active right now (“Active Now”). Off by default.', group: 'Privacy' },
  { term: 'Read Receipts', english: 'Seen Receipts', meaning: 'Shows whether a message was read — “Seen”. Off by default.', group: 'Privacy' },
];
