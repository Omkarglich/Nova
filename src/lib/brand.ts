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
  { term: 'Profile', english: 'Profile', meaning: 'Aapki public pehchaan — naam, handle, bio aur interests. Har Account ka ek hi Profile hota hai.', group: 'Core' },
  { term: 'Account', english: 'Login', meaning: 'Aapki private login pehchaan. Yeh kisi ko dikhti nahi hai — sirf aapke login aur privacy settings se judi hoti hai.', group: 'Core' },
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
