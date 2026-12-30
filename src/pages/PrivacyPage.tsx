import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  Clock,
  Database,
  Download,
  Eye,
  FileText,
  Laptop,
  LockKeyhole,
  LogOut,
  MessageCircle,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserX,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { AccountSettings } from '../components/AccountSettings';
import { AppLockSettings } from '../components/AppLockSettings';
import { NotificationSettings } from '../components/NotificationSettings';
import {
  calculatePrivacyScore,
  cn,
  downloadJson,
  formatIndianNumber,
  privacyLabel,
  timeAgo,
} from '../lib/utils';
import type { PrivacySettings } from '../types';

type PrivacyTab = 'settings' | 'sahmati' | 'suraksha' | 'data';

interface ToggleMeta {
  key: keyof Pick<
    PrivacySettings,
    | 'showInKhoj'
    | 'onlineStatus'
    | 'storyReceipts'
    | 'notificationPreview'
    | 'readReceipts'
    | 'personalizedRecs'
    | 'contactSync'
  >;
  title: string;
  hint: string;
  detail: string;
  icon: ReactNode;
  tone: string;
  privateWhenOff?: boolean;
}

const VISIBILITY_TOGGLES: ToggleMeta[] = [
  {
    key: 'showInKhoj',
    title: 'Show in Discover',
    hint: 'Public Profile discovery',
    detail: 'When it is on, your Public Profile appears in Discover and Interests suggestions. If you turn it off, people can only find you through your profile link. Each Life Mode has its own discovery preference — set it from Mode switcher → Manage Life Modes.',
    icon: <Search className="size-4" />,
    tone: 'bg-sky-400/15 text-sky-300',
    privateWhenOff: true,
  },
  {
    key: 'onlineStatus',
    title: 'Show online status',
    hint: 'Online status',
    detail: 'When you are active, others see a green dot and “Active Now”. If you turn it off, your presence stays hidden.',
    icon: <Eye className="size-4" />,
    tone: 'bg-emerald-400/15 text-emerald-300',
    privateWhenOff: true,
  },
  {
    key: 'storyReceipts',
    title: 'Story view receipts',
    hint: 'Story read receipts',
    detail: 'People can tell when you have viewed their Story. If you turn it off, you can view any Story quietly.',
    icon: <Eye className="size-4" />,
    tone: 'bg-pink-400/15 text-pink-300',
    privateWhenOff: true,
  },
  {
    key: 'notificationPreview',
    title: 'Preview in notifications',
    hint: 'Lock screen privacy',
    detail: 'Message or Post text appears on the lock screen. If you turn it off, only “New notification” will show — not the content.',
    icon: <Bell className="size-4" />,
    tone: 'bg-amber-400/15 text-amber-300',
    privateWhenOff: true,
  },
];

const SMART_TOGGLES: ToggleMeta[] = [
  {
    key: 'personalizedRecs',
    title: 'Interest-based suggestions',
    hint: 'Personalized recommendations',
    detail: 'Your Interests and likes help make Discover and Home better for you. If you turn it off, you will still see new Profiles, but personalization will be off.',
    icon: <Sparkles className="size-4" />,
    tone: 'bg-primary/15 text-primary-soft',
    privateWhenOff: true,
  },
  {
    key: 'contactSync',
    title: 'Contact sync',
    hint: 'Find people from your phonebook',
    detail: 'Helps you find people from your phonebook. Off by default — and NOVA never uploads your contacts.',
    icon: <UsersRound className="size-4" />,
    tone: 'bg-fuchsia-400/15 text-fuchsia-300',
    privateWhenOff: true,
  },
];

const CONSENT_COPY: Record<string, { title: string; sub: string; icon: ReactNode; tone: string }> = {
  'Personalized recommendations': {
    title: 'Suggestions for you',
    sub: 'Personalized recommendations',
    icon: <Sparkles className="size-4" />,
    tone: 'bg-primary/15 text-primary-soft',
  },
  'Product analytics': {
    title: 'Improve the app',
    sub: 'Anonymous product analytics',
    icon: <Database className="size-4" />,
    tone: 'bg-amber-400/15 text-amber-300',
  },
  'Contact sync': {
    title: 'Contact sync',
    sub: 'Find people from your phonebook',
    icon: <UsersRound className="size-4" />,
    tone: 'bg-fuchsia-400/15 text-fuchsia-300',
  },
};

const DM_POLICY_OPTIONS: Array<{ value: PrivacySettings['dmPolicy']; label: string; hint: string }> = [
  { value: 'sab', label: 'All', hint: 'Anyone can send a Message Request' },
  { value: 'sathi', label: 'Followers only', hint: 'Only your followers can message you' },
  { value: 'koi_nahi', label: 'No one', hint: 'Message Requests are off' },
];

const COMMENT_POLICY_OPTIONS: Array<{ value: PrivacySettings['commentPolicy']; label: string; hint: string }> = [
  { value: 'sab', label: 'All', hint: 'Anyone can write a Comment' },
  { value: 'sathi', label: 'Followers only', hint: 'Only your followers can write Comments' },
  { value: 'band', label: 'Off', hint: 'New Comments are off' },
];

export function PrivacyPage() {
  const {
    state,
    logout,
    deleteAccount,
    updatePrivacy,
    toggleConsent,
    revokeSession,
    unblockLayer,
    muteLayer,
    showToast,
  } = useApp();
  const { openGlossary } = useUi();
  const navigate = useNavigate();
  const [tab, setTab] = useState<PrivacyTab>('settings');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const blockedLayers = useMemo(
    () => (state ? state.layers.filter((layer) => state.blockedLayerIds.includes(layer.id)) : []),
    [state],
  );
  const mutedLayers = useMemo(
    () => (state ? state.layers.filter((layer) => state.mutedLayerIds.includes(layer.id) && !state.blockedLayerIds.includes(layer.id)) : []),
    [state],
  );

  if (!state) return null;

  const score = calculatePrivacyScore(state.privacy);
  const label = privacyLabel(score);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);

  const toggles: ToggleMeta[] = [
    ...VISIBILITY_TOGGLES,
    ...SMART_TOGGLES,
    {
      key: 'readReceipts',
      title: 'Read receipts',
      hint: 'Message read receipts',
      detail: 'When you read a message, the other person sees “Seen”. If you turn it off, only “Sent” shows for both of you.',
      icon: <Check className="size-4" />,
      tone: 'bg-sky-400/15 text-sky-300',
      privateWhenOff: true,
    },
  ];
  const privateCount = toggles.filter((item) => item.privateWhenOff && !state.privacy[item.key]).length +
    (state.privacy.dmPolicy === 'sab' ? 0 : 1) +
    (state.privacy.commentPolicy === 'sab' ? 0 : 1);
  const totalControls = toggles.length + 2;
  const grantedConsents = state.consents.filter((consent) => consent.granted).length;
  const activeSessions = state.sessions.length;
  const ownPosts = state.posts.filter((post) => post.isOwn).length;
  const ownThreads = state.threads.filter((thread) => thread.isOwn).length;

  const exportData = () => {
    const payload = {
      app: 'NOVA',
      exportedAt: new Date().toISOString(),
      note: 'This is your demo data saved in your browser.',
      account: state.account,
      roop: state.layers.filter((layer) => layer.isOwn),
      kisse: state.posts.filter((post) => post.isOwn),
      pal: state.stories.filter((story) => state.layers.some((layer) => layer.id === story.layerId && layer.isOwn)),
      circles: state.circles,
      baat: state.conversations,
      gumnaamThreads: state.threads.filter((thread) => thread.isOwn),
      nijtaSettings: state.privacy,
      sahmatiPatra: state.consents,
      devices: state.sessions,
    };
    downloadJson(`nova-my-data-${new Date().toISOString().slice(0, 10)}.json`, payload);
    showToast('Your data has been downloaded as a JSON file. 📦', 'success');
  };

  const tabs: Array<{ id: PrivacyTab; label: string; hint: string; icon: ReactNode; count?: number }> = [
    { id: 'settings', label: 'Settings', hint: 'Privacy controls', icon: <LockKeyhole className="size-4" />, count: totalControls },
    { id: 'sahmati', label: 'Consent History', hint: 'Consent receipts', icon: <FileText className="size-4" />, count: state.consents.length },
    { id: 'suraksha', label: 'Blocked & Muted', hint: 'Blocked & muted', icon: <UserX className="size-4" />, count: blockedLayers.length + mutedLayers.length },
    { id: 'data', label: 'Data & Device', hint: 'Export, sessions, delete', icon: <Database className="size-4" /> },
  ];

  const closeDeleteModal = () => {
    setDeleteOpen(false);
    setDeleteConfirm('');
  };

  return (
    <div className="mx-auto max-w-[1120px] space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-br from-[#16251f] via-[#141a22] to-[#1b1630] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 size-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
              <ShieldCheck className="size-3" /> Privacy Center · Privacy Controls
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[32px] balance">
              Your data. <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">Your rules.</span>
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted pretty">
              Control how your data is used, who can message you, and what gets shared. Every setting is explained in simple words —
              and every change applies right away. In Life Modes, each identity has its own Profile, audience and privacy — private things in one mode are never exposed in another mode.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-extrabold text-white shadow-[0_12px_30px_-14px_rgba(139,92,246,0.95)] hover:bg-primary-strong"
              >
                <LockKeyhole className="size-4" /> Open Settings
              </button>
              <button
                type="button"
                onClick={exportData}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
              >
                <Download className="size-4 text-emerald-300" /> Download Data
              </button>
              <button
                type="button"
                onClick={openGlossary}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
              >
                <FileText className="size-4 text-sky-300" /> Feature Guide
              </button>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center gap-3 rounded-[26px] border border-white/[0.08] bg-black/25 px-6 py-5 backdrop-blur sm:flex-row sm:gap-5">
            <div className="relative grid size-[136px] shrink-0 place-items-center">
              <svg viewBox="0 0 128 128" className="size-full -rotate-90" aria-hidden="true">
                <defs>
                  <linearGradient id="nijta-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="55%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                  </linearGradient>
                </defs>
                <circle cx="64" cy="64" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
                <circle
                  cx="64"
                  cy="64"
                  r={radius}
                  fill="none"
                  stroke="url(#nijta-ring)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-[34px] font-extrabold leading-none text-cream">{score}</span>
                <span className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">/ 100 score</span>
              </div>
            </div>
            <div className="text-center sm:text-left">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300/80">Privacy Score</p>
              <p className={cn('mt-1 font-display text-xl font-extrabold', label.tone)}>{label.label}</p>
              <p className="mt-1 max-w-[190px] text-[11.5px] leading-relaxed text-muted">{label.hint}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                  {privateCount}/{totalControls} controls private
                </span>
                <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-bold text-muted">
                  {activeSessions} device{activeSessions > 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-pressed={tab === item.id}
            title={item.hint}
            className={cn(
              'tap inline-flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-xs font-bold transition',
              tab === item.id ? 'bg-white/[0.1] text-cream shadow-sm' : 'text-muted hover:text-cream',
            )}
          >
            <span className={cn(tab === item.id && 'text-emerald-300')}>{item.icon}</span>
            {item.label}
            {item.count !== undefined && (
              <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-extrabold', tab === item.id ? 'bg-emerald-400/20 text-emerald-200' : 'bg-white/[0.06] text-muted')}>
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'settings' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <SettingsGroup
              title="Who can see it"
              hint="Visibility — how much of your presence and content is visible"
              icon={<Eye className="size-4.5" />}
              tone="bg-sky-400/15 text-sky-300"
            >
              {VISIBILITY_TOGGLES.map((item) => (
                <ToggleRow
                  key={item.key}
                  meta={item}
                  checked={state.privacy[item.key]}
                  onChange={(value) => {
                    updatePrivacy(item.key, value);
                    showToast(`${item.title} turned ${value ? 'ON' : 'OFF'}.`, 'info');
                  }}
                />
              ))}
            </SettingsGroup>

            <SettingsGroup
              title="Messages and Comments"
              hint="Communication — who can talk to you and how"
              icon={<MessageCircle className="size-4.5" />}
              tone="bg-primary/15 text-primary-soft"
            >
              <ToggleRow
                meta={{
                  key: 'readReceipts',
                  title: 'Read receipts',
                  hint: 'Message read receipts',
                  detail: 'When you read a message, the other person sees “Seen”. If you turn it off, only “Sent” shows for both of you.',
                  icon: <Check className="size-4" />,
                  tone: 'bg-sky-400/15 text-sky-300',
                }}
                checked={state.privacy.readReceipts}
                onChange={(value) => {
                  updatePrivacy('readReceipts', value);
                  showToast(`Read receipts turned ${value ? 'ON' : 'OFF'}.`, 'info');
                }}
              />
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
                    <MessageCircle className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-extrabold text-cream">Message Requests — who can send them?</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      {state.privacy.dmPolicy === 'koi_nahi'
                        ? 'Message Requests are completely off. Only your existing chats will keep working.'
                        : 'Messages from people you do not follow arrive first as a Message Request. Your followers can message you directly.'}
                    </p>
                    <div className="mt-3 grid gap-1.5 sm:grid-cols-3">
                      {DM_POLICY_OPTIONS.map((option) => (
                        <PolicyButton
                          key={option.value}
                          label={option.label}
                          hint={option.hint}
                          active={state.privacy.dmPolicy === option.value}
                          onClick={() => {
                            updatePrivacy('dmPolicy', option.value);
                            showToast(`Message Request policy: ${option.label}`, 'info');
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-pink-400/15 text-pink-300">
                    <FileText className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-extrabold text-cream">Comments — who can comment?</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      {state.privacy.commentPolicy === 'band'
                        ? 'New Comments are off. Old Comments stay as they are.'
                        : 'The comment policy applies to every new Post. You can turn off comments on your Posts at any time.'}
                    </p>
                    <div className="mt-3 grid gap-1.5 sm:grid-cols-3">
                      {COMMENT_POLICY_OPTIONS.map((option) => (
                        <PolicyButton
                          key={option.value}
                          label={option.label}
                          hint={option.hint}
                          active={state.privacy.commentPolicy === option.value}
                          onClick={() => {
                            updatePrivacy('commentPolicy', option.value);
                            showToast(`Comment policy: ${option.label}`, 'info');
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </SettingsGroup>

            <SettingsGroup
              title="Smart features"
              hint="Personalization and contacts — off by default"
              icon={<Sparkles className="size-4.5" />}
              tone="bg-fuchsia-400/15 text-fuchsia-300"
            >
              {SMART_TOGGLES.map((item) => (
                <ToggleRow
                  key={item.key}
                  meta={item}
                  checked={state.privacy[item.key]}
                  onChange={(value) => {
                    updatePrivacy(item.key, value);
                    showToast(`${item.title} turned ${value ? 'ON' : 'OFF'}.`, 'info');
                  }}
                />
              ))}
            </SettingsGroup>

            <AccountSettings />
            <AppLockSettings />
            <NotificationSettings />
          </div>

          <aside className="space-y-4">
            <div className="sticky top-[84px] space-y-4">
              <section className="surface-card rounded-[24px] p-4">
                <h3 className="font-display text-sm font-extrabold text-cream">Your Privacy at a glance</h3>
                <div className="mt-3 space-y-2">
                  <SummaryRow label="Profiles" value={`${state.layers.filter((layer) => layer.isOwn).length} yours`} hint="One Account, many identities — Life Modes" />
                  <SummaryRow label="Life Modes" value={`${(state.lifeModes ?? []).filter((mode) => !mode.deactivated).length} active`} hint="Separate feed, chat and privacy" />
                  <SummaryRow label="Posts" value={`${ownPosts} yours`} hint="Public or Circle" />
                  <SummaryRow label="Anonymous threads" value={`${ownThreads} yours`} hint="Real identity hidden" />
                  <SummaryRow label="Consent History" value={`${grantedConsents}/${state.consents.length} granted`} hint="Take back anytime" />
                  <SummaryRow label="Blocked" value={`${blockedLayers.length} people`} hint="They are not notified" />
                </div>
              </section>

              <section className="rounded-[24px] border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    <ShieldCheck className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">The NOVA privacy promise</h3>
                </div>
                <ul className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-muted">
                  <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Your data is never sold.</span></li>
                  <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>The identity, followers and feed of each Life Mode stay separate.</span></li>
                  <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Circle and Chat content is never public.</span></li>
                  <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Your identity stays hidden in Anonymous threads.</span></li>
                  <li className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> <span>Use Download Data to get all your data as JSON.</span></li>
                </ul>
              </section>

              <section className="rounded-[24px] border border-primary/20 bg-primary/[0.07] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-primary/15 text-primary-soft">
                    <ShieldCheck className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">Life Modes privacy</h3>
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  Each mode has its own Profile, followers, feed preferences and Notifications. Others only see the identity you use in that mode —
                  NOVA does not reveal any connection between your modes. Secret mode does not have named Posts, Stories or Chats.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/roop')}
                  className="tap mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-primary-soft hover:text-cream"
                >
                  Manage Life Modes <ArrowRight className="size-3.5" />
                </button>
              </section>

              <section className="rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4">
                <h3 className="text-xs font-extrabold text-cream">How is your Privacy Score calculated?</h3>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  Everything you keep private raises your score — like not appearing in Discover, online status off, contact sync off, and Message Requests from Followers only. A score
                  close to 100 means your control is strong.
                </p>
              </section>
            </div>
          </aside>
        </div>
      )}

      {tab === 'sahmati' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            <div>
              <h3 className="font-display text-lg font-extrabold text-cream">Consent History</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                A separate consent for everything. You can turn anything on or off whenever you like — and we keep a record of when you changed it.
              </p>
            </div>

            <div className="space-y-2.5">
              {state.consents.map((consent) => {
                const copy = CONSENT_COPY[consent.purpose] ?? {
                  title: consent.purpose,
                  sub: consent.purpose,
                  icon: <FileText className="size-4" />,
                  tone: 'bg-white/[0.06] text-muted',
                };
                return (
                  <article
                    key={consent.id}
                    className={cn(
                      'surface-card rounded-[24px] p-4 transition sm:p-5',
                      consent.granted ? 'border-emerald-400/20' : 'border-white/[0.07]',
                    )}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', copy.tone)}>{copy.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-[15px] font-extrabold text-cream">{copy.title}</h4>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[9.5px] font-extrabold',
                              consent.granted ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/[0.06] text-muted',
                            )}
                          >
                            {consent.granted ? 'Granted' : 'Not granted'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted/70">{copy.sub}</p>
                        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{consent.detail}</p>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[10.5px] text-muted/70">
                          <Clock className="size-3" /> Last changed: {timeAgo(consent.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
                        <Switch
                          checked={consent.granted}
                          onChange={() => toggleConsent(consent.id)}
                          label={`${copy.title} consent`}
                        />
                        <span className={cn('text-[10px] font-bold', consent.granted ? 'text-emerald-300' : 'text-muted/70')}>
                          {consent.granted ? 'ON' : 'OFF'}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <aside className="space-y-4">
            <div className="sticky top-[84px] space-y-4">
              <section className="rounded-[24px] border border-sky-400/15 bg-sky-400/[0.05] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
                    <FileText className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">What is Consent History?</h3>
                </div>
                <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                  It is a receipt — what you said yes to, when you said it, and what changed. When you take back consent, that feature turns off right away
                  (for example, personalized suggestions stop).
                </p>
              </section>

              <section className="surface-card rounded-[24px] p-4">
                <h3 className="text-xs font-extrabold text-cream">What is ON right now?</h3>
                <div className="mt-3 space-y-2">
                  {state.consents.filter((consent) => consent.granted).length === 0 ? (
                    <p className="rounded-xl bg-white/[0.03] px-3 py-3 text-[11.5px] leading-relaxed text-muted">
                      No optional consent is ON right now. Only the basics needed to run your account are active.
                    </p>
                  ) : (
                    state.consents
                      .filter((consent) => consent.granted)
                      .map((consent) => (
                        <div key={consent.id} className="flex items-center gap-2 rounded-xl bg-emerald-400/[0.06] px-3 py-2 text-[11.5px] font-bold text-emerald-100">
                          <Check className="size-3.5 shrink-0 text-emerald-300" />
                          {CONSENT_COPY[consent.purpose]?.title ?? consent.purpose}
                        </div>
                      ))
                  )}
                </div>
              </section>

              <section className="rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4">
                <h3 className="text-xs font-extrabold text-cream">What is the default?</h3>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  Personalization, analytics and contact sync — all three are <span className="font-bold text-cream">OFF by default</span>. You can turn them on yourself if you want.
                </p>
              </section>
            </div>
          </aside>
        </div>
      )}

      {tab === 'suraksha' && (
        <div className="space-y-5">
          <div>
            <h3 className="font-display text-lg font-extrabold text-cream">Blocked & Muted</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Blocking hides that Profile from you everywhere. Muting keeps their content visible, but turns off their notifications. Neither of them is told about it.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="surface-card rounded-[26px] p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-2xl bg-rose-500/15 text-rose-300">
                  <UserX className="size-4.5" />
                </span>
                <div>
                  <h4 className="font-display text-base font-extrabold text-cream">Blocked</h4>
                  <p className="text-[10.5px] text-muted">{blockedLayers.length} people — everything from them is hidden from you</p>
                </div>
              </div>
              {blockedLayers.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-7 text-center">
                  <p className="text-sm font-bold text-cream">No one is Blocked</p>
                  <p className="mx-auto mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted">
                    Tap “Block” on any Profile. Their content, Posts and Chat will be hidden from you right away.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/khoj')}
                    className="tap mt-3 inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-[11px] font-bold text-cream hover:bg-white/[0.08]"
                  >
                    Find Profiles in Discover <ArrowRight className="size-3.5" />
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {blockedLayers.map((layer) => (
                    <div key={layer.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-cream">{layer.name}</p>
                        <p className="truncate text-[10.5px] text-muted">{layer.handle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => unblockLayer(layer.id)}
                        className="tap inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.04] px-2.5 text-[10.5px] font-bold text-cream hover:bg-white/[0.09]"
                      >
                        <RefreshCw className="size-3" /> Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="surface-card rounded-[26px] p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-2xl bg-amber-400/15 text-amber-300">
                  <VolumeX className="size-4.5" />
                </span>
                <div>
                  <h4 className="font-display text-base font-extrabold text-cream">Muted</h4>
                  <p className="text-[10.5px] text-muted">{mutedLayers.length} people — content visible, notifications off</p>
                </div>
              </div>
              {mutedLayers.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-7 text-center">
                  <p className="text-sm font-bold text-cream">No one is Muted</p>
                  <p className="mx-auto mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted">
                    Tap “Mute” on any Profile. They will not know about it, and you will not get their notifications.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {mutedLayers.map((layer) => (
                    <div key={layer.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-cream">{layer.name}</p>
                        <p className="truncate text-[10.5px] text-muted">{layer.handle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => muteLayer(layer.id)}
                        className="tap inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/[0.09] bg-white/[0.04] px-2.5 text-[10.5px] font-bold text-cream hover:bg-white/[0.09]"
                      >
                        <Volume2 className="size-3" /> Unmute
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] px-4 py-3 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
            <span>
              <span className="font-bold text-cream">Block vs Mute:</span> Block is like a digital wall — they cannot see your Post, Story, Chat or profile. Mute only turns off
              notifications. They are not notified about either.
            </span>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <section className="surface-card rounded-[26px] p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
                    <Download className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-cream">Download Data</h3>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted/70">Export your data</p>
                    <p className="mt-1.5 max-w-lg text-[12px] leading-relaxed text-muted">
                      Download all your NOVA data as a JSON file — Profile, Posts, Stories, Circles, Chats, Anonymous threads, privacy settings and consent records.
                      The file is created right on your device.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={exportData}
                  className="tap inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-xs font-extrabold text-emerald-950 shadow-[0_12px_30px_-14px_rgba(52,211,153,0.8)] hover:brightness-110"
                >
                  <Download className="size-4" /> Download JSON
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat label="Profile" value={`${state.layers.filter((layer) => layer.isOwn).length}`} />
                <MiniStat label="Posts" value={formatIndianNumber(ownPosts)} />
                <MiniStat label="Chats" value={`${state.conversations.length}`} />
                <MiniStat label="Threads" value={`${ownThreads}`} />
              </div>
            </section>

            <section className="surface-card rounded-[26px] p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky-400/15 text-sky-300">
                  <Monitor className="size-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-cream">Active Devices</h3>
                  <p className="text-[11.5px] text-muted">Devices where your Account is logged in. If you do not trust a device, remove its session.</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {state.sessions.map((session) => {
                  const Icon = /iphone|android|pixel|phone/i.test(session.device)
                    ? Smartphone
                    : /macbook|laptop/i.test(session.device)
                      ? Laptop
                      : Monitor;
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        'flex flex-col gap-3 rounded-2xl border px-3.5 py-3 sm:flex-row sm:items-center',
                        session.current ? 'border-emerald-400/20 bg-emerald-400/[0.05]' : 'border-white/[0.06] bg-white/[0.025]',
                      )}
                    >
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', session.current ? 'bg-emerald-400/15 text-emerald-300' : 'bg-white/[0.05] text-muted')}>
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[13px] font-extrabold text-cream">{session.device}</p>
                          {session.current && (
                            <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-emerald-200">This device</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {session.browser} · {session.location} · {session.lastActive}
                        </p>
                      </div>
                      {session.current ? (
                        <span className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 text-[10.5px] font-bold text-emerald-200">
                          Current session
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => revokeSession(session.id)}
                          className="tap inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                        >
                          <LogOut className="size-3.5" /> Remove session
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-[10.5px] leading-relaxed text-muted/70">
                In Demo mode, sessions only exist in this browser. In production, Supabase Auth will track the real session for each device.
              </p>
            </section>

            <section className="rounded-[26px] border border-rose-400/20 bg-rose-500/[0.05] p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-500/15 text-rose-300">
                    <Trash2 className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-cream">Delete Account</h3>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-rose-200/60">Delete account</p>
                    <p className="mt-1.5 max-w-lg text-[12px] leading-relaxed text-muted">
                      Your Account, Profile, Posts, Circles, Chats and Anonymous threads will be deleted forever. This cannot be undone.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirm('');
                    setDeleteOpen(true);
                  }}
                  className="tap inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 text-xs font-extrabold text-rose-100 hover:bg-rose-500/25"
                >
                  <Trash2 className="size-4" /> Delete Account
                </button>
              </div>
            </section>

            <section className="surface-card flex flex-col gap-4 rounded-[26px] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-muted">
                  <LogOut className="size-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-extrabold text-cream">Log out</h3>
                  <p className="mt-0.5 max-w-md text-[12px] leading-relaxed text-muted">
                    Logging out keeps your data safe on this device. When you come back, everything will be just as you left it.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="tap inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
              >
                <LogOut className="size-4" /> Log out
              </button>
            </section>
          </div>

          <aside className="space-y-4">
            <div className="sticky top-[84px] space-y-4">
              <section className="rounded-[24px] border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                    <Database className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">Where is your data?</h3>
                </div>
                <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                  In this demo app, your data stays only in your browser's localStorage — it is not sent to any server. In the production version, data is encrypted in Supabase Postgres
                  and protected with Row Level Security.
                </p>
              </section>

              <section className="surface-card rounded-[24px] p-4">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-white/[0.06] text-muted">
                    <Clock className="size-4" />
                  </span>
                  <h3 className="text-xs font-extrabold text-cream">When was your Account created?</h3>
                </div>
                <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
                  {state.account.name} · {state.account.email}
                  <br />
                  {timeAgo(state.account.joinedAt)} joined
                </p>
              </section>
            </div>
          </aside>
        </div>
      )}

      <Modal
        open={deleteOpen}
        onClose={closeDeleteModal}
        title="Are you sure you want to delete your Account?"
        subtitle="This action cannot be undone. All demo data will be permanently deleted from this browser."
        size="md"
      >
        <div className="space-y-4 px-5 py-5 sm:px-6">
          <div className="flex items-start gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-3">
            <Trash2 className="mt-0.5 size-4.5 shrink-0 text-rose-300" />
            <div className="text-[12px] leading-relaxed text-rose-100/90">
              <p className="font-extrabold text-rose-100">This will be deleted:</p>
              <ul className="mt-1.5 space-y-1 text-rose-100/80">
                <li>• Your Profile and your Posts, Stories</li>
                <li>• Your Circles and their Group Chat</li>
                <li>• All Chats, Anonymous threads and settings</li>
              </ul>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
              Type <span className="text-rose-200">DELETE</span> to confirm
            </span>
            <input
              value={deleteConfirm}
              onChange={(event) => setDeleteConfirm(event.target.value)}
              placeholder="DELETE"
              autoFocus
              aria-label="Confirm delete"
              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm font-bold uppercase tracking-widest text-cream placeholder:font-normal placeholder:tracking-normal placeholder:text-muted/45 transition focus:border-rose-400/50"
            />
          </label>
          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeDeleteModal}
              className="tap inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-muted hover:text-cream"
            >
              <X className="size-4" /> No, keep it
            </button>
            <button
              type="button"
              disabled={deleteConfirm.trim().toUpperCase() !== 'DELETE'}
              onClick={() => {
                closeDeleteModal();
                deleteAccount();
                navigate('/');
              }}
              className={cn(
                'tap inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold transition',
                deleteConfirm.trim().toUpperCase() === 'DELETE'
                  ? 'bg-rose-500 text-white hover:bg-rose-600'
                  : 'cursor-not-allowed bg-white/[0.05] text-muted',
              )}
            >
              <Trash2 className="size-4" /> Yes, Delete Account
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function SettingsGroup({
  title,
  hint,
  icon,
  tone,
  children,
}: {
  title: string;
  hint: string;
  icon: ReactNode;
  tone: string;
  children: ReactNode;
}) {
  return (
    <section className="surface-card rounded-[26px] p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-2xl', tone)}>{icon}</span>
        <div>
          <h3 className="font-display text-base font-extrabold text-cream">{title}</h3>
          <p className="text-[10.5px] text-muted">{hint}</p>
        </div>
      </div>
      <div className="mt-4 space-y-2.5">{children}</div>
    </section>
  );
}

function ToggleRow({ meta, checked, onChange }: { meta: ToggleMeta; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition hover:border-white/[0.1]">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', meta.tone)}>{meta.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-[13px] font-extrabold text-cream">{meta.title}</p>
          <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-semibold text-muted/80">{meta.hint}</span>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{meta.detail}</p>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
        <Switch checked={checked} onChange={() => onChange(!checked)} label={meta.title} />
        <span className={cn('text-[9px] font-extrabold uppercase tracking-wide', checked ? 'text-emerald-300' : 'text-muted/60')}>
          {checked ? 'On' : 'Off'}
        </span>
      </div>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full p-0.5 transition',
        checked ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-white/12',
      )}
    >
      <span className={cn('block size-5 rounded-full bg-white shadow transition', checked ? 'translate-x-5' : 'translate-x-0')} />
    </button>
  );
}

function PolicyButton({ label, hint, active, onClick }: { label: string; hint: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={hint}
      className={cn(
        'tap rounded-xl border px-3 py-2 text-left transition',
        active ? 'border-primary/55 bg-primary/15' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15]',
      )}
    >
      <span className="flex items-center justify-between gap-1.5">
        <span className={cn('text-[11.5px] font-extrabold', active ? 'text-cream' : 'text-muted')}>{label}</span>
        {active && <Check className="size-3.5 text-primary-soft" />}
      </span>
      <span className="mt-0.5 block text-[10px] leading-snug text-muted/75">{hint}</span>
    </button>
  );
}

function SummaryRow({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[11.5px] font-bold text-cream">{label}</p>
        <p className="truncate text-[10px] text-muted/70">{hint}</p>
      </div>
      <span className="shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-extrabold text-emerald-200">{value}</span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2.5 text-center">
      <p className="font-display text-lg font-extrabold text-cream">{value}</p>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted/70">{label}</p>
    </div>
  );
}
