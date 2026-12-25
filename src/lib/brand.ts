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
  { label: string; icon: string; accent: string; blurb: string; audience: 'friends' | 'campus' | 'creator' | 'secret' | 'custom' }
> = {
  friends: {
    label: 'Friends',
    icon: '🌙',
    accent: 'violet',
    blurb: 'Personal posts, approved friends, private stories aur close-circle moments.',
    audience: 'friends',
  },
  campus: {
    label: 'Campus',
    icon: '🎓',
    accent: 'sky',
    blurb: 'College, classmates, campus events aur student networking.',
    audience: 'campus',
  },
  creator: {
    label: 'Creator',
    icon: '✨',
    accent: 'pink',
    blurb: 'Public creator profile — photos, videos, projects aur discovery.',
    audience: 'creator',
  },
  secret: {
    label: 'Secret',
    icon: '🎭',
    accent: 'slate',
    blurb: 'Gumnaam pehchaan — anonymous discussions, questions aur polls.',
    audience: 'secret',
  },
  custom: {
    label: 'Custom',
    icon: '🧩',
    accent: 'emerald',
    blurb: 'Apna mode, apni pehchaan aur apne log.',
    audience: 'custom',
  },
};

export const MODE_ICON_OPTIONS = ['🌙', '🎓', '✨', '🎭', '📸', '💻', '🎧', '📚', '🏏', '🎬', '🌿', '🔥', '🎙️', '🧩', '💜', '🧋', '🎨', '🏡', '⚡', '🌍'];

export const INTERESTS = [
  { name: 'Campus', emoji: '🎓' },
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
  { name: 'Study Together', emoji: '📖' },
  { name: 'Films', emoji: '🎬' },
  { name: 'Food', emoji: '🍜' },
  { name: 'Gaming', emoji: '🎮' },
  { name: 'Debate', emoji: '🎙️' },
];

export const PSEUDONYM_POOL = [
  { alias: 'Neela Pankh', color: '#38BDF8' },
  { alias: 'Sunehra Tara', color: '#FBBF24' },
  { alias: 'Hara Patra', color: '#34D399' },
  { alias: 'Gulabi Baadal', color: '#F472B6' },
  { alias: 'Chandi Sitara', color: '#CBD5E1' },
  { alias: 'Peele Pankh', color: '#FACC15' },
  { alias: 'Neeli Lehar', color: '#60A5FA' },
  { alias: 'Lal Dhaga', color: '#FB7185' },
  { alias: 'Safed Kagaz', color: '#E2E8F0' },
  { alias: 'Kaali Raat', color: '#A78BFA' },
];

export const PRIVACY_COLLEGES = [
  'Delhi University',
  'Mumbai University',
  'Christ University, Bengaluru',
  'Symbiosis, Pune',
  'IIT Delhi',
  'IIM Ahmedabad',
  'Ashoka University',
  'Other College',
];

export interface GlossaryEntry {
  term: string;
  english: string;
  meaning: string;
  group: 'Core' | 'Content' | 'Social' | 'Privacy';
}

export const GLOSSARY: GlossaryEntry[] = [
  // ---------- Core ----------
  { term: 'Profile', english: 'Profile', meaning: 'Ek mode ki pehchaan — naam, handle, bio aur interests. Har mode ka apna alag Profile hota hai.', group: 'Core' },
  { term: 'Account', english: 'Login', meaning: 'Aapki private login pehchaan. Yeh kisi ko dikhti nahi hai — sirf aapke login aur privacy settings se judi hoti hai.', group: 'Core' },
  { term: 'Life Mode', english: 'Life Modes', meaning: 'Ek Account, kai pehchanaayein — Friends, Campus, Creator, Secret aur apne custom modes. Har mode ki apni Profile, Feed, Chat aur Notifications alag rehti hain.', group: 'Core' },
  { term: 'Home', english: 'Home Feed', meaning: 'Aapke Feed mein following Profiles aur Circles ke naye Posts aur Stories dikhte hain.', group: 'Core' },
  { term: 'Followers', english: 'Followers', meaning: 'Log jo aapke Profile ko follow karte hain. Kisi ko follow karne ke liye “Follow” dabao.', group: 'Core' },
  { term: 'Following', english: 'Following', meaning: 'Profiles jinhe aap follow karte ho — unke naye Posts aapke Home feed mein aate hain.', group: 'Core' },
  { term: 'Chat', english: 'Messages', meaning: 'Private messaging. Jo aapko follow nahi karte, unka message pehle Message Request mein aata hai.', group: 'Core' },
  { term: 'Message Request', english: 'Message Request', meaning: 'Kisi unknown Profile ka pehla message. Accept karo tabhi Chat shuru hoti hai.', group: 'Core' },
  { term: 'Notifications', english: 'Notifications', meaning: 'Likes, Comments, Follow requests, Anonymous discussions aur Privacy alerts — sab ek jagah.', group: 'Core' },

  // ---------- Content ----------
  { term: 'Post', english: 'Post', meaning: 'Photo, video ya text wali permanent sharing. Plural: Posts.', group: 'Content' },
  { term: 'Story', english: 'Story', meaning: '24 ghante mein gayab hone wali Story. Story Archive mein save rehti hai.', group: 'Content' },
  { term: 'Like', english: 'Like', meaning: 'Kisi Post ko pasand karne ka heart.', group: 'Content' },
  { term: 'Comment', english: 'Comment', meaning: 'Post ke neeche aapki raay. Plural: Comments.', group: 'Content' },
  { term: 'Share', english: 'Share', meaning: 'Post ya Story ko dusron tak pahunchao.', group: 'Content' },
  { term: 'Save', english: 'Save', meaning: 'Posts ko apne private Saved collection mein rakho.', group: 'Content' },

  // ---------- Social ----------
  { term: 'Circles', english: 'Private Circles', meaning: 'Sirf invite se jude bharosemand logon ka private group. Circle ke Posts aur Chat bahar kabhi nahi jaate.', group: 'Social' },
  { term: 'Discover', english: 'Discover & Search', meaning: 'Naye Profiles, Posts aur Anonymous threads dhoondo — sirf public content.', group: 'Social' },
  { term: 'Interests', english: 'Interests', meaning: 'Aapko kya pasand hai — Campus, Chai, Coding, Music aur more. Isse Discover better hota hai.', group: 'Social' },
  { term: 'Trending', english: 'Trending Today', meaning: 'Aaj jo topics aur Anonymous threads sabse zyada discuss ho rahe hain.', group: 'Social' },
  { term: 'Anonymous', english: 'Anonymous Discussions', meaning: 'Bina naam ke khule discussions. Har thread mein naya Anonymous Name milta hai.', group: 'Social' },
  { term: 'Anonymous Name', english: 'Anonymous Alias', meaning: 'Sirf ek thread ke liye mila temporary naam. Dusre thread se link nahi hota.', group: 'Social' },

  // ---------- Privacy ----------
  { term: 'Privacy', english: 'Privacy Center', meaning: 'Aapki privacy ka control room — settings, Consent History, data download aur devices, sab ek jagah.', group: 'Privacy' },
  { term: 'Privacy Score', english: 'Privacy Score', meaning: 'Aapki privacy settings ka 0–100 score. Zyada cheezein private rakhoge, score utna hi badhega.', group: 'Privacy' },
  { term: 'Campus Verified', english: 'College Verification', meaning: 'College email se verify hone par mila Campus badge.', group: 'Privacy' },
  { term: 'Consent History', english: 'Consent Receipts', meaning: 'Kis cheez ki permission kab di ya wapas li — uska poora record.', group: 'Privacy' },
  { term: 'Block', english: 'Block', meaning: 'Kisi Profile ko poori tarah block karo — na content, na Chat, na Followers.', group: 'Privacy' },
  { term: 'Mute', english: 'Mute', meaning: 'Unka content dikhna band karo bina unhe bataye.', group: 'Privacy' },
  { term: 'Report', english: 'Report', meaning: 'Galat content ya behaviour ki Report NOVA Moderator aur team ko bhejo.', group: 'Privacy' },
  { term: 'Download Data', english: 'Export Data', meaning: 'Apna saara data JSON file mein download karo.', group: 'Privacy' },
  { term: 'Delete Account', english: 'Delete Account', meaning: 'Apna Account aur juda data hamesha ke liye delete karo.', group: 'Privacy' },
  { term: 'Active Status', english: 'Online Status', meaning: 'Dusron ko dikhta hai ki aap abhi active ho ya nahi (“Active Now”). Default mein off.', group: 'Privacy' },
  { term: 'Read Receipts', english: 'Seen Receipts', meaning: 'Message padha gaya ya nahi — “Seen” dikhta hai. Default mein off.', group: 'Privacy' },
];
