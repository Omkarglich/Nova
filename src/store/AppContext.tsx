import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AppLockConfig,
  AppLockOptions,
  AppNotification,
  AudienceType,
  Blink,
  Circle,
  Conversation,
  Layer,
  LayerModeKind,
  LayerPrivacy,
  LifeMode,
  LifeModePreferences,
  Message,
  ModerationAction,
  NovaState,
  OnboardingInput,
  Post,
  PrivacySettings,
  ReportRecord,
  ReportTarget,
  ReportTargetType,
  Story,
  Thread,
} from '../types';
import { createSeedState } from '../data/seed';
import { accentGradient, GRADIENTS, MODE_KIND_META, PSEUDONYM_POOL } from '../lib/brand';
import { initialsOf, normalizeHandle, pseudonymForThread, uid } from '../lib/utils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  buildVerificationRedirectUrl,
  callbackMatchesPending,
  clearPendingSignup,
  EMAIL_VERIFICATION_ENABLED,
  makeSignupNonce,
  readAuthCallback,
  readPendingSignup,
  sanitizeSignupDraft,
  savePendingSignup,
  toSignupDraft,
  type PendingSignup,
  type SignupDraft,
  type VerificationMethod,
} from '../lib/signupVerification';
import {
  clearAppLockConfig,
  createAppLockConfig,
  readAppLockConfig,
  registerAppLockPasskey,
  removeAppLockPasskey,
  saveAppLockOptions,
  toPublicAppLock,
  verifyAppLockPasskey,
  verifyAppLockPin,
  type AppLockPublicSettings,
} from '../lib/appLock';
import { disableDeviceNotifications, showDeviceNotification } from '../lib/push';
import {
  consentPurposeToDb,
  friendlyAuthError,
  friendlyDbError,
  hydrateNovaState,
  mapBlinkRow,
  mapNotificationRow,
  mapPostRow,
  mapReportRow,
  mapStoryRow,
  mapThreadReplyRow,
  mapThreadRow,
  PRIVACY_COLUMNS,
  privacyColumnValue,
  sanitizeNovaState,
} from '../lib/supabaseData';

const STORAGE_KEY = 'nova-store-v1';

export type BackendMode = 'demo' | 'supabase';

interface PersistedStore {
  state: NovaState | null;
  signedIn: boolean;
  mode?: BackendMode;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'info';
}

export interface CreatePostInput {
  layerId: string;
  caption: string;
  image?: string;
  video?: string;
  imageAlt?: string;
  gradient?: string;
  audience: AudienceType;
  circleId?: string;
  interests: string[];
  location?: string;
}

export type LayerPatch = Partial<
  Pick<Layer, 'name' | 'handle' | 'bio' | 'emoji' | 'privacy' | 'joinPolicy' | 'discoverable' | 'interests'>
>;

export interface CreateStoryInput {
  layerId: string;
  caption: string;
  image?: string;
  video?: string;
  gradient?: string;
  audience: 'sathi' | 'circle';
  circleId?: string;
}

export interface CreateBlinkInput {
  layerId: string;
  recipientLayerIds: string[];
  image?: string;
  video?: string;
  caption: string;
}

export interface CreateModeInput {
  name: string;
  icon: string;
  accent: string;
  description?: string;
  profileName?: string;
  handle?: string;
  bio?: string;
  privacy?: LayerPrivacy;
  preferences?: LifeModePreferences;
}

export interface UpdateModeInput {
  name?: string;
  icon?: string;
  accent?: string;
  description?: string;
  preferences?: LifeModePreferences;
  profileName?: string;
  profileBio?: string;
  handle?: string;
  privacy?: LayerPrivacy;
  discoverable?: boolean;
}

export type ActionResult = { ok: boolean; error?: string };

export interface CreateReportInput {
  target: ReportTarget;
  reason: string;
  note?: string;
}

const REPORT_TARGET_TYPES: ReportTargetType[] = ['post', 'comment', 'story', 'layer', 'thread', 'reply', 'message'];

export type OnboardingResult = ActionResult & {
  verificationRequired?: boolean;
  email?: string;
  method?: VerificationMethod;
};

const MODE_DEFAULT_PREFS: Required<LifeModePreferences> = {
  feedSort: 'foryou',
  discovery: true,
  showFollowerCount: true,
  discoveryInterests: [],
};

function modeKindOfLayer(layer: Layer | null | undefined, modes: LifeMode[] | undefined): LayerModeKind {
  if (!layer) return 'friends';
  const list = modes ?? [];
  const mode = list.find((item) => item.id === layer.modeId || item.layerId === layer.id);
  return mode?.kind ?? layer.modeKind ?? 'friends';
}

function findActiveLayer(state: NovaState | null): Layer | null {
  if (!state) return null;
  const own = state.layers.filter((layer) => layer.isOwn);
  if (own.length === 0) return null;
  const modes = state.lifeModes ?? [];
  const direct = own.find((layer) => layer.id === state.activeLayerId && !modes.find((mode) => mode.layerId === layer.id)?.deactivated);
  if (direct) return direct;
  const fallbackMode =
    modes.find((mode) => mode.kind === 'friends' && !mode.deactivated) ??
    modes.find((mode) => mode.kind !== 'secret' && !mode.deactivated) ??
    modes.find((mode) => !mode.deactivated);
  return (
    (fallbackMode ? own.find((layer) => layer.id === fallbackMode.layerId) : undefined) ??
    own.find((layer) => modeKindOfLayer(layer, modes) !== 'secret') ??
    own[0] ??
    null
  );
}

function findActiveMode(state: NovaState | null, layer: Layer | null): LifeMode | null {
  if (!state) return null;
  const modes = state.lifeModes ?? [];
  if (layer) {
    return modes.find((mode) => mode.layerId === layer.id || mode.id === layer.modeId) ?? null;
  }
  return modes.find((mode) => !mode.deactivated) ?? null;
}

export interface AppContextValue {
  state: NovaState | null;
  signedIn: boolean;
  backend: BackendMode;
  activeLayer: Layer | null;
  activeMode: LifeMode | null;
  toast: ToastMessage | null;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  startDemo: () => void;
  resumeSession: () => void | Promise<void>;
  login: (email: string, password: string) => Promise<ActionResult>;
  logout: () => void | Promise<void>;
  deleteAccount: () => void | Promise<void>;
  completeOnboarding: (input: OnboardingInput) => Promise<OnboardingResult>;
  pendingSignup: PendingSignup | null;
  resendVerificationEmail: () => Promise<ActionResult>;
  completePendingOnboarding: (draft?: SignupDraft, password?: string) => Promise<ActionResult>;
  cancelPendingSignup: () => Promise<ActionResult>;
  updateLayer: (layerId: string, patch: LayerPatch) => Promise<ActionResult>;
  switchMode: (modeId: string) => Promise<ActionResult>;
  createMode: (input: CreateModeInput) => Promise<ActionResult & { modeId?: string }>;
  updateMode: (modeId: string, input: UpdateModeInput) => Promise<ActionResult>;
  setModePreferences: (modeId: string, preferences: LifeModePreferences) => Promise<void>;
  deactivateMode: (modeId: string, deactivated?: boolean) => Promise<ActionResult>;
  deleteMode: (modeId: string) => Promise<ActionResult>;
  crossPost: (postId: string, targetModeId: string) => Promise<ActionResult>;
  recordFeedSeen: (modeId: string, postIds: string[]) => void;
  followLayer: (layerId: string) => void | Promise<void>;
  blockLayer: (layerId: string) => void;
  unblockLayer: (layerId: string) => void;
  muteLayer: (layerId: string) => void;
  toggleLike: (postId: string) => void;
  addComment: (postId: string, text: string) => Promise<boolean>;
  toggleSave: (postId: string) => void;
  createPost: (input: CreatePostInput) => Promise<string | undefined>;
  createStory: (input: CreateStoryInput) => Promise<boolean>;
  markStorySeen: (storyId: string) => void;
  markAllStoriesSeen: () => void;
  sendBlink: (input: CreateBlinkInput) => Promise<boolean>;
  openBlink: (blinkId: string) => Promise<Blink | undefined>;
  refreshBlinks: () => Promise<void>;
  sendMessage: (conversationId: string, text: string) => void;
  markConversationRead: (conversationId: string) => void;
  acceptRequest: (conversationId: string) => void;
  declineRequest: (conversationId: string) => void;
  startConversationWithLayer: (layerId: string) => Promise<string | undefined>;
  createThread: (input: { title: string; body: string; tag: string }) => Promise<string | undefined>;
  addReply: (threadId: string, text: string) => void;
  toggleThreadUpvote: (threadId: string) => void;
  toggleReplyUpvote: (threadId: string, replyId: string) => void;
  createCircle: (input: { name: string; description: string; emoji: string; gradient: string; memberIds: string[] }) => Promise<string | undefined>;
  addCircleMembers: (circleId: string, layerIds: string[]) => void | Promise<void>;
  updatePrivacy: <K extends keyof PrivacySettings>(key: K, value: PrivacySettings[K]) => void;
  toggleConsent: (consentId: string) => void;
  revokeSession: (sessionId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  reportTarget: ReportTarget | null;
  openReport: (target: ReportTarget) => void;
  closeReport: () => void;
  createReport: (input: CreateReportInput) => Promise<ActionResult>;
  reviewReport: (reportId: string, action: ModerationAction, note?: string) => Promise<ActionResult>;
  appLock: AppLockPublicSettings | null;
  isLocked: boolean;
  lockApp: () => void;
  unlockApp: (pin: string) => Promise<ActionResult>;
  unlockAppWithPasskey: () => Promise<ActionResult>;
  enableAppLock: (pin: string, options?: AppLockOptions) => Promise<ActionResult>;
  updateAppLockOptions: (options: AppLockOptions) => Promise<ActionResult>;
  disableAppLock: (pin: string) => Promise<ActionResult>;
  enableAppLockPasskey: () => Promise<ActionResult>;
  disableAppLockPasskey: () => Promise<ActionResult>;
  passwordRecovery: boolean;
  dismissPasswordRecovery: () => void;
  requestPasswordReset: (email: string) => Promise<ActionResult>;
  completePasswordReset: (newPassword: string) => Promise<ActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  changeEmail: (currentPassword: string, newEmail: string) => Promise<ActionResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadPersisted(): PersistedStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: null, signedIn: false };
    const parsed = JSON.parse(raw) as PersistedStore;
    if (!parsed.state || parsed.state.version !== 4 || !Array.isArray(parsed.state.lifeModes)) {
      return { state: null, signedIn: false };
    }
    return {
      state: sanitizeNovaState(parsed.state),
      signedIn: Boolean(parsed.signedIn),
      mode: parsed.mode === 'supabase' ? 'supabase' : 'demo',
    };
  } catch {
    return { state: null, signedIn: false };
  }
}

function hashString(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function createFreshState(input: OnboardingInput): NovaState {
  const base = createSeedState();
  const now = Date.now();
  const handle = normalizeHandle(input.handle) || '@my.profile';
  const displayName = input.layerName?.trim() || input.name.trim().split(/\s+/)[0] || 'NOVA User';
  const handleBase = (handle.replace(/^@/, '').split('.')[0] || 'nova').slice(0, 20);
  const suffix = Math.random().toString(36).slice(2, 6);
  const interests = [...input.interests];
  const secretAlias = PSEUDONYM_POOL[hashString(handle) % PSEUDONYM_POOL.length] ?? PSEUDONYM_POOL[0];

  const friendsLayer: Layer = {
    id: 'layer-me',
    name: displayName,
    handle,
    bio: input.bio.trim() || 'My NOVA Profile, a new story. ✨',
    emoji: '🌙',
    initials: initialsOf(displayName),
    avatarGradient: GRADIENTS.violet,
    coverGradient: 'from-violet-600/70 via-fuchsia-600/40 to-sky-500/30',
    followers: 0,
    following: 0,
    postsCount: 0,
    privacy: input.privacy,
    joinPolicy: input.privacy === 'niji' ? 'approval' : 'khula',
    discoverable: input.privacy === 'khula',
    interests: [...interests],
    isOwn: true,
    isDefault: true,
    tagline: input.privacy === 'niji' ? 'Private Profile' : 'Public Profile · Visible on Discover',
    modeKind: 'friends',
    modeId: 'mode-me-friends',
  };
  const creatorLayer: Layer = {
    id: 'layer-me-creator',
    name: displayName,
    handle: `@${handleBase}.creator`,
    bio: 'Work, projects and ideas — a public creator profile. ✨',
    emoji: '✨',
    initials: initialsOf(displayName),
    avatarGradient: GRADIENTS.berry,
    coverGradient: 'from-fuchsia-500/70 via-pink-500/40 to-rose-500/30',
    followers: 0,
    following: 0,
    postsCount: 0,
    privacy: 'khula',
    joinPolicy: 'khula',
    discoverable: true,
    interests: [...interests],
    isOwn: true,
    tagline: 'Creator · Visible on Discover',
    modeKind: 'creator',
    modeId: 'mode-me-creator',
  };
  const secretLayer: Layer = {
    id: 'layer-me-secret',
    name: secretAlias.alias,
    handle: `@gumnaam.${suffix}`,
    bio: 'Anonymous identity — only for anonymous discussions.',
    emoji: '🎭',
    initials: initialsOf(secretAlias.alias),
    avatarGradient: GRADIENTS.slate,
    coverGradient: 'from-slate-500/70 via-slate-600/40 to-slate-800/30',
    followers: 0,
    following: 0,
    postsCount: 0,
    privacy: 'niji',
    joinPolicy: 'invite',
    discoverable: false,
    interests: [],
    isOwn: true,
    tagline: 'Secret · Anonymous',
    modeKind: 'secret',
    modeId: 'mode-me-secret',
  };

  const layers = [friendsLayer, creatorLayer, secretLayer, ...base.layers.filter((layer) => !layer.isOwn)];
  const lifeModes: LifeMode[] = [
    {
      id: 'mode-me-friends',
      layerId: friendsLayer.id,
      kind: 'friends',
      name: 'Friends',
      icon: '🌙',
      accent: 'violet',
      description: MODE_KIND_META.friends.blurb,
      deactivated: false,
      isDefault: true,
      preferences: { feedSort: 'foryou', discovery: input.privacy === 'khula', showFollowerCount: true, discoveryInterests: [...interests] },
    },
    {
      id: 'mode-me-creator',
      layerId: creatorLayer.id,
      kind: 'creator',
      name: 'Creator',
      icon: '✨',
      accent: 'pink',
      description: MODE_KIND_META.creator.blurb,
      deactivated: false,
      isDefault: true,
      preferences: { feedSort: 'foryou', discovery: true, showFollowerCount: true, discoveryInterests: [...interests] },
    },
    {
      id: 'mode-me-secret',
      layerId: secretLayer.id,
      kind: 'secret',
      name: 'Secret',
      icon: '🎭',
      accent: 'slate',
      description: MODE_KIND_META.secret.blurb,
      deactivated: false,
      isDefault: true,
      preferences: { feedSort: 'latest', discovery: false, showFollowerCount: false, discoveryInterests: [] },
    },
  ];

  const firstName = input.name.trim().split(/\s+/)[0] || 'Friend';
  const welcomeConversation: Conversation = {
    id: 'dm-nova-guide',
    kind: 'dm',
    title: 'NOVA Guide',
    emoji: '✨',
    avatarGradient: GRADIENTS.violet,
    myLayerId: friendsLayer.id,
    request: false,
    unread: 1,
    messages: [
      {
        id: 'm-nova-1',
        sender: 'them',
        text: `Hi ${firstName}! I am NOVA. Your Friends mode is ready — use the mode switcher at the top to try Creator or Secret mode too. Every mode has its own Profile, Feed and Chats. ✨`,
        createdAt: now,
      },
    ],
  };

  return {
    version: 4,
    onboarded: true,
    account: {
      name: input.name.trim() || 'NOVA User',
      email: input.email.trim() || 'hello@nova.app',
      joinedAt: now,
    },
    layers,
    lifeModes,
    activeLayerId: friendsLayer.id,
    followingLayerIds: [],
    blockedLayerIds: [],
    mutedLayerIds: [],
    feedHistory: {},
    posts: base.posts
      .filter((post) => !post.isOwn)
      .map((post) => ({ ...post, likedByMe: false, saved: false, comments: post.comments.map((comment) => ({ ...comment })) })),
    stories: base.stories
      .filter((story) => !base.layers.find((layer) => layer.id === story.layerId)?.isOwn)
      .map((story) => ({ ...story, seen: false })),
    blinks: [],
    circles: [],
    conversations: [welcomeConversation],
    threads: base.threads.map((thread) => ({ ...thread, replies: thread.replies.map((reply) => ({ ...reply })) })),
    notifications: [
      {
        id: 'n-welcome',
        type: 'nijta',
        title: `Welcome, ${firstName}! 🎉`,
        body: 'Your Account and 3 Life Modes are ready — Friends, Creator and Secret. Use the mode switcher to change your identity.',
        createdAt: now,
        read: false,
        recipientLayerId: friendsLayer.id,
      },
    ],
    privacy: { ...base.privacy, showInKhoj: true },
    consents: base.consents.map((consent) => ({
      ...consent,
      granted: consent.id === 'con-1' ? false : consent.granted,
      updatedAt: now,
    })),
    sessions: [
      { id: 'dev-current', device: 'This Device', browser: 'Browser', location: 'India', lastActive: 'Active now', current: true },
    ],
    reports: [],
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(loadPersisted, []);
  const initialPending = useMemo(
    () => (EMAIL_VERIFICATION_ENABLED ? readPendingSignup() : null),
    [],
  );
  const [state, setState] = useState<NovaState | null>(initial.state);
  const [signedIn, setSignedIn] = useState(initial.signedIn);
  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(initialPending);
  const [mode, setMode] = useState<BackendMode>(
    initial.mode ?? (initial.state ? 'demo' : isSupabaseConfigured ? 'supabase' : 'demo'),
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [appLockConfig, setAppLockConfig] = useState<AppLockConfig | null>(() => readAppLockConfig());
  const appLockConfigRef = useRef(appLockConfig);
  appLockConfigRef.current = appLockConfig;
  const [isLocked, setIsLocked] = useState(() => {
    if (!appLockConfig?.enabled || !appLockConfig.lockOnSecret) return false;
    const activeMode = initial.state?.lifeModes?.find((item) => item.layerId === initial.state?.activeLayerId);
    return activeMode?.kind === 'secret';
  });
  const [passwordRecovery, setPasswordRecovery] = useState(() => {
    const callback = readAuthCallback();
    return callback.type === 'recovery' && (callback.hasToken || Boolean(initial.signedIn));
  });
  const realtimeRefreshTimer = useRef<number | null>(null);
  const modeRef = useRef(mode);
  const stateRef = useRef(state);
  modeRef.current = mode;
  stateRef.current = state;

  const useRemote = () => modeRef.current === 'supabase' && isSupabaseConfigured;

  useEffect(() => {
    try {
      if (state) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ state, signedIn, mode } satisfies PersistedStore));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Storage can fail when large data URLs fill the quota. The in-memory session keeps working.
    }
  }, [state, signedIn, mode]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      if (realtimeRefreshTimer.current) window.clearTimeout(realtimeRefreshTimer.current);
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'default') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const activeLayer = useMemo(() => findActiveLayer(state), [state]);
  const activeMode = useMemo(() => findActiveMode(state, activeLayer), [state, activeLayer]);

  const refreshFromSupabase = useCallback(async () => {
    const result = await hydrateNovaState();
    if (result.state) {
      // Keep the ref in sync immediately so follow-up actions (e.g. story reply
      // sending a message right after start_chat) see the freshly loaded state.
      stateRef.current = result.state;
      setMode('supabase');
      setState(result.state);
      setSignedIn(true);
    }
    return result;
  }, []);

  const scheduleRealtimeRefresh = useCallback(() => {
    if (realtimeRefreshTimer.current) window.clearTimeout(realtimeRefreshTimer.current);
    realtimeRefreshTimer.current = window.setTimeout(() => {
      realtimeRefreshTimer.current = null;
      void refreshFromSupabase();
    }, 700);
  }, [refreshFromSupabase]);

  // Password-recovery links: detect the initial callback and Supabase's auth event.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  // App Lock: lock when entering Secret mode (if enabled in settings).
  useEffect(() => {
    if (!signedIn || !appLockConfig?.enabled || !appLockConfig.lockOnSecret) return;
    if (activeMode?.kind === 'secret') setIsLocked(true);
  }, [signedIn, activeMode?.kind, appLockConfig?.enabled, appLockConfig?.lockOnSecret]);

  // App Lock: auto-lock after inactivity / returning from background.
  useEffect(() => {
    if (!signedIn || !appLockConfig?.enabled || isLocked) return;
    const minutes = appLockConfig.autoLockMinutes;
    if (!minutes) return;
    const timeoutMs = minutes * 60_000;
    let lastActivity = Date.now();
    let hiddenAt: number | null = null;
    const touch = () => {
      lastActivity = Date.now();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const since = hiddenAt ?? lastActivity;
      hiddenAt = null;
      if (Date.now() - since >= timeoutMs) setIsLocked(true);
      else lastActivity = Date.now();
    };
    const activityEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    for (const name of activityEvents) window.addEventListener(name, touch, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivity >= timeoutMs) setIsLocked(true);
    }, 15_000);
    return () => {
      for (const name of activityEvents) window.removeEventListener(name, touch);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(interval);
    };
  }, [signedIn, appLockConfig?.enabled, appLockConfig?.autoLockMinutes, isLocked]);

  // Realtime chat + notifications, scoped to the active mode's identity.
  useEffect(() => {
    if (!signedIn || mode !== 'supabase' || !isSupabaseConfigured || !state?.onboarded || !activeLayer?.id) return;
    const layerId = activeLayer.id;
    let sawError = false;
    const channelName = `nova-live-${layerId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload.new as Record<string, unknown>;
        const conversationId = String(row.conversation_id ?? '');
        const messageId = String(row.id ?? '');
        const senderLayerId = String(row.sender_layer_id ?? '');
        if (!conversationId || !messageId) return;
        setState((latest) => {
          if (!latest) return latest;
          const me = findActiveLayer(latest);
          if (!me) return latest;
          const conversation = latest.conversations.find((item) => item.id === conversationId);
          if (!conversation || (conversation.myLayerId && conversation.myLayerId !== me.id)) return latest;
          if (conversation.messages.some((message) => message.id === messageId)) return latest;
          const isMine = senderLayerId === me.id;
          const sender = latest.layers.find((layer) => layer.id === senderLayerId);
          const parsedTime = new Date(String(row.created_at ?? '')).getTime();
          const nextMessage: Message = {
            id: messageId,
            sender: isMine ? 'me' : 'them',
            senderLayerId: senderLayerId || undefined,
            senderName: sender?.name,
            text: String(row.text ?? ''),
            createdAt: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
            status: isMine ? 'pahuncha' : undefined,
          };
          return {
            ...latest,
            conversations: latest.conversations.map((item) =>
              item.id === conversationId
                ? {
                    ...item,
                    messages: [...item.messages, nextMessage],
                    unread: isMine ? 0 : item.unread + 1,
                    lastActive: 'Active now',
                  }
                : item,
            ),
          };
        });
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_layer_id=eq.${layerId}` },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const id = String(row.id ?? '');
          if (!id) return;
          const next = mapNotificationRow(row);
          setState((latest) => {
            if (!latest) return latest;
            if (latest.notifications.some((item) => item.id === id)) return latest;
            return { ...latest, notifications: [next, ...latest.notifications] };
          });
          // Device notification (PWA / SW) while NOVA is open in a tab/app.
          // Lock-screen previews follow the Privacy setting.
          const preview = stateRef.current?.privacy.notificationPreview === true;
          const isBlink = String(row.type ?? '') === 'blink';
          if (isBlink) scheduleRealtimeRefresh();
          void showDeviceNotification(
            preview ? next.title : 'NOVA',
            preview ? next.body : 'You have a new notification. Open to see.',
            { url: isBlink ? '/blink' : '/sanket', tag: next.id },
          );
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, (payload) => {
        const row = payload.new as Record<string, unknown>;
        const id = String(row.id ?? '');
        if (!id) return;
        setState((latest) => {
          if (!latest || !latest.conversations.some((item) => item.id === id)) return latest;
          return {
            ...latest,
            conversations: latest.conversations.map((item) =>
              item.id === id
                ? {
                    ...item,
                    emoji: row.emoji ? String(row.emoji) : item.emoji,
                    avatarGradient: row.avatar_gradient ? String(row.avatar_gradient) : item.avatarGradient,
                  }
                : item,
            ),
          };
        });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_members' }, (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (String(row.layer_id ?? '') === layerId) scheduleRealtimeRefresh();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        // Own report status for reporters; every report for moderators (RLS).
        scheduleRealtimeRefresh();
      })
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          sawError = true;
          scheduleRealtimeRefresh();
        } else if (status === 'SUBSCRIBED' && sawError) {
          sawError = false;
          scheduleRealtimeRefresh();
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [signedIn, mode, state?.onboarded, activeLayer?.id, scheduleRealtimeRefresh]);

  const sendPendingVerificationEmail = useCallback(async (pending: PendingSignup): Promise<ActionResult> => {
    if (!isSupabaseConfigured) return { ok: false, error: 'Supabase is not configured.' };
    const email = pending.draft.email;
    const redirectTo = buildVerificationRedirectUrl(pending.nonce);
    let errorMessage: string | undefined;
    if (pending.method === 'confirm') {
      let res = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: redirectTo },
      });
      if (res.error && /redirect/i.test(res.error.message)) {
        res = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: window.location.origin },
        });
      }
      if (res.error && /already confirmed|already verified/i.test(res.error.message)) {
        // Email was verified in another tab/device — let the completion button finish the profile.
        const updated = savePendingSignup(pending.draft, pending.method, pending.nonce, true);
        setPendingSignup(updated);
        return { ok: true };
      }
      errorMessage = res.error?.message;
    } else {
      let res = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      if (res.error && /redirect/i.test(res.error.message)) {
        res = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        });
      }
      errorMessage = res.error?.message;
    }
    if (errorMessage) return { ok: false, error: friendlyAuthError(errorMessage) };
    return { ok: true };
  }, []);

  const saveOnboardingProfile = useCallback(
    async (draft: SignupDraft, successMessage: string): Promise<OnboardingResult> => {
      const { error } = await supabase.rpc('complete_onboarding', {
        p_name: draft.name,
        p_layer_name: (draft.layerName?.trim() || draft.name).slice(0, 60),
        p_handle: normalizeHandle(draft.handle) || '@my.profile',
        p_bio: draft.bio,
        p_privacy: draft.privacy === 'khula' ? 'public' : 'private',
        p_interests: draft.interests,
        p_email: draft.email || null,
      });
      if (error) return { ok: false, error: friendlyDbError(error, 'Onboarding could not be completed. Please try again.') };

      const result = await refreshFromSupabase();
      if (!result.state) return { ok: false, error: result.error ?? 'Profile could not be loaded. Please try again.' };
      clearPendingSignup();
      setPendingSignup(null);
      showToast(successMessage, 'success');
      return { ok: true };
    },
    [refreshFromSupabase, showToast],
  );

  const completePendingOnboarding = useCallback(
    async (draftOverride?: SignupDraft, passwordOverride?: string): Promise<ActionResult> => {
      if (!isSupabaseConfigured) return { ok: false, error: 'Supabase is not configured.' };
      const pending = readPendingSignup();
      if (!pending) return { ok: false, error: 'Pending signup not found. Please start again.' };

      // Email is locked to the pending auth user; everything else can be edited
      // on the verified screen before the profile is finally created.
      const draft = draftOverride
        ? sanitizeSignupDraft({ ...draftOverride, email: pending.draft.email })
        : pending.draft;
      if (!draft) return { ok: false, error: 'Signup details are not valid. Please check again.' };
      if (draftOverride) {
        setPendingSignup(savePendingSignup(draft, pending.method, pending.nonce, pending.verified));
      }

      const callback = readAuthCallback();
      const { data: sessionData } = await supabase.auth.getSession();
      let session = sessionData.session;
      const isPendingEmail = (value: string | undefined) =>
        Boolean(value && value.trim().toLowerCase() === draft.email.toLowerCase());

      let verified = pending.verified || callbackMatchesPending(pending, callback);
      if (!verified && pending.method === 'confirm' && isPendingEmail(session?.user?.email)) {
        verified = true;
      }

      // With Confirm-email ON, the original tab has no session until the user
      // signs in. A successful password sign-in proves the email was confirmed
      // because Supabase refuses unconfirmed accounts.
      if (!isPendingEmail(session?.user?.email) && passwordOverride) {
        const retry = await supabase.auth.signInWithPassword({ email: draft.email, password: passwordOverride });
        if (!retry.error && retry.data.session && isPendingEmail(retry.data.session.user.email)) {
          session = retry.data.session;
          if (pending.method === 'confirm') verified = true;
        }
      }

      if (!verified) {
        return {
          ok: false,
          error: 'Email is not verified yet. Open the verification link in your inbox, then tap the verification button.',
        };
      }
      if (!session || !isPendingEmail(session.user.email)) {
        return {
          ok: false,
          error:
            pending.method === 'confirm'
              ? 'Session not found. Enter your password and try again, or open the verification link in this browser.'
              : 'Session not found. Open the verification link in this browser, then complete your Profile.',
        };
      }

      const verifiedPending = savePendingSignup(draft, pending.method, pending.nonce, true);
      setPendingSignup(verifiedPending);

      return saveOnboardingProfile(draft, 'Email verified — welcome to NOVA! ✨');
    },
    [saveOnboardingProfile],
  );

  const resendVerificationEmail = useCallback(async (): Promise<ActionResult> => {
    const pending = readPendingSignup();
    if (!pending) return { ok: false, error: 'No pending verification found. Please start signup again.' };
    const result = await sendPendingVerificationEmail(pending);
    if (!result.ok) return result;
    showToast('Verification email sent again — please check your inbox.', 'info');
    return { ok: true };
  }, [sendPendingVerificationEmail, showToast]);

  const cancelPendingSignup = useCallback(async (): Promise<ActionResult> => {
    clearPendingSignup();
    setPendingSignup(null);
    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore sign-out/network errors while cancelling a pending signup.
      }
    }
    setState(null);
    setSignedIn(false);
    return { ok: true };
  }, []);

  const switchMode = useCallback(
    async (modeId: string): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const mode = (previous.lifeModes ?? []).find((item) => item.id === modeId);
      if (!mode) return { ok: false, error: 'This mode could not be found.' };
      if (mode.deactivated) {
        showToast('This mode is deactivated. Please turn it back on first.', 'info');
        return { ok: false, error: 'This mode is deactivated.' };
      }
      if (previous.activeLayerId === mode.layerId) return { ok: true };

      if (useRemote()) {
        const { error } = await supabase.rpc('switch_life_mode', { p_mode_id: modeId });
        if (error) {
          const message = friendlyDbError(error, 'Mode could not be switched. Please try again.');
          showToast(message, 'info');
          return { ok: false, error: message };
        }
        // Lock before flipping the mode so Secret content never renders unlocked.
        if (mode.kind === 'secret' && appLockConfigRef.current?.enabled && appLockConfigRef.current.lockOnSecret) {
          setIsLocked(true);
        }
        // Optimistically flip the active layer, then re-hydrate so RLS-scoped
        // posts, chats, notifications and search results belong to the new mode.
        setState((latest) => (latest ? { ...latest, activeLayerId: mode.layerId } : latest));
        const result = await refreshFromSupabase();
        if (result.state) stateRef.current = result.state;
        showToast(`${mode.icon} ${mode.name} mode is on.`, 'success');
        return { ok: true };
      }

      if (mode.kind === 'secret' && appLockConfigRef.current?.enabled && appLockConfigRef.current.lockOnSecret) {
        setIsLocked(true);
      }
      setState((latest) => (latest ? { ...latest, activeLayerId: mode.layerId } : latest));
      showToast(`${mode.icon} ${mode.name} mode is on.`, 'success');
      return { ok: true };
    },
    [refreshFromSupabase, showToast],
  );

  // On first load: if a Supabase auth session exists, refresh the cached state from the database.
  // Also detect email-verification callbacks so a pending signup can be marked verified.
  useEffect(() => {
    const callback = readAuthCallback();
    if (EMAIL_VERIFICATION_ENABLED) {
      const storedPending = readPendingSignup();
      if (storedPending && !storedPending.verified && callbackMatchesPending(storedPending, callback)) {
        setPendingSignup(savePendingSignup(storedPending.draft, storedPending.method, storedPending.nonce, true));
      }
    } else {
      clearPendingSignup();
    }
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        if (data.session) {
          if (EMAIL_VERIFICATION_ENABLED) {
            // Cross-device/cleared-storage recovery: rebuild the draft from signup metadata
            // once the email verification link has been opened.
            let pendingNow = readPendingSignup();
            if (!pendingNow && callback.verified) {
              const { data: userData } = await supabase.auth.getUser();
              if (cancelled) return;
              const metadata = userData.user?.user_metadata as Record<string, unknown> | undefined;
              const draft = sanitizeSignupDraft(metadata?.nova_onboarding_draft);
              if (draft) {
                const saved = savePendingSignup(
                  draft,
                  callback.type === 'signup' ? 'confirm' : 'magiclink',
                  callback.nonce ?? makeSignupNonce(),
                  true,
                );
                setPendingSignup(saved);
                pendingNow = saved;
              }
            }
            void pendingNow;
          }
          const result = await hydrateNovaState();
          if (cancelled) return;
          if (result.state) {
            setMode('supabase');
            setState(result.state);
            setSignedIn(true);
            if (EMAIL_VERIFICATION_ENABLED && readPendingSignup()) {
              clearPendingSignup();
              setPendingSignup(null);
            }
          } else if (result.needsOnboarding && modeRef.current === 'supabase') {
            setState(null);
            setSignedIn(false);
          }
          // Network errors: keep the cached remote state so offline reload still works.
        } else if (modeRef.current === 'supabase' && stateRef.current) {
          // Auth session expired or was revoked: drop cached remote data.
          setState(null);
          setSignedIn(false);
        }
      } catch {
        // Keep cached state when the network is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const startDemo = useCallback(() => {
    const keep = stateRef.current && stateRef.current.onboarded && modeRef.current === 'demo';
    setMode('demo');
    if (!keep) setState(createSeedState());
    setSignedIn(true);
    showToast('Demo is open — everything stays safe in your browser.', 'info');
  }, [showToast]);

  const resumeSession = useCallback(async () => {
    if (modeRef.current === 'supabase' && isSupabaseConfigured) {
      const result = await refreshFromSupabase();
      if (result.state) {
        showToast('Welcome back! Your Home is ready.', 'success');
      } else {
        showToast(result.error ?? 'Session expired — please log in again.', 'info');
      }
      return;
    }
    setSignedIn(true);
    showToast('Welcome back! Your Home is ready.', 'success');
  }, [refreshFromSupabase, showToast]);

  const login = useCallback(
    async (emailInput: string, password: string): Promise<ActionResult> => {
      if (!isSupabaseConfigured) return { ok: false, error: 'Supabase is not configured.' };
      const email = emailInput.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
      if (!password) return { ok: false, error: 'Please enter your password.' };
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, error: friendlyAuthError(error.message) };
      const result = await refreshFromSupabase();
      if (result.state) {
        const firstName = result.state.account.name.split(' ')[0];
        showToast(`Welcome back, ${firstName}! ✨`, 'success');
        return { ok: true };
      }
      if (result.needsOnboarding) {
        return { ok: false, error: 'This account is not complete yet. Please complete your Profile from the signup screen.' };
      }
      return { ok: false, error: result.error ?? 'Account could not be loaded. Please try again.' };
    },
    [refreshFromSupabase, showToast],
  );

  const logout = useCallback(async () => {
    // Stop this device's local + Web Push alerts before clearing the session so
    // a signed-out / switched Account never keeps receiving pushes here.
    await disableDeviceNotifications();
    if (useRemote()) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Even if sign-out request fails, clear local session below.
      }
      setState(null);
      setSignedIn(false);
      showToast('You are logged out. See you soon! 👋', 'info');
      return;
    }
    setSignedIn(false);
    showToast('You are logged out. See you soon! 👋', 'info');
  }, [showToast]);

  const deleteAccount = useCallback(async () => {
    if (useRemote()) {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) {
        showToast(friendlyDbError(error, 'Account could not be deleted. Please try again.'), 'info');
        return;
      }
      await disableDeviceNotifications();
      try {
        await supabase.auth.signOut();
      } catch {
        // Auth user is already removed by the RPC; ignore sign-out errors.
      }
      setState(null);
      setSignedIn(false);
      showToast('Your Account and all data have been deleted.', 'info');
      return;
    }
    await disableDeviceNotifications();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setState(null);
    setSignedIn(false);
    showToast('Your Account and demo data have been deleted.', 'info');
  }, [showToast]);

  const completeOnboarding = useCallback(
    async (input: OnboardingInput): Promise<OnboardingResult> => {
      if (modeRef.current === 'demo' && stateRef.current?.onboarded && !useRemote()) {
        // A demo account is stored; a fresh signup from the landing page should still use Supabase when available.
        if (!isSupabaseConfigured) {
          setState(createFreshState(input));
          setSignedIn(true);
          showToast('Welcome to NOVA! Your Profile is ready ✨', 'success');
          return { ok: true };
        }
      }

      if (!isSupabaseConfigured) {
        setMode('demo');
        setState(createFreshState(input));
        setSignedIn(true);
        showToast('Welcome to NOVA! Your Profile is ready ✨', 'success');
        return { ok: true };
      }

      const email = input.email.trim();
      const password = input.password ?? '';
      const draft = toSignupDraft(input);
      const callback = readAuthCallback();
      try {
        const existingPending = EMAIL_VERIFICATION_ENABLED ? readPendingSignup() : null;
        if (
          EMAIL_VERIFICATION_ENABLED &&
          existingPending &&
          existingPending.draft.email.toLowerCase() === email.toLowerCase() &&
          (existingPending.verified || callbackMatchesPending(existingPending, callback))
        ) {
          setPendingSignup(savePendingSignup(draft, existingPending.method, existingPending.nonce, true));
          return await completePendingOnboarding(draft, password || undefined);
        }

        const { data: sessionData } = await supabase.auth.getSession();
        let session = sessionData.session;

        if (session) {
          const { data: userData } = await supabase.auth.getUser();
          const sessionEmail = userData.user?.email?.trim().toLowerCase() ?? '';
          if (sessionEmail && sessionEmail !== email.toLowerCase()) {
            // A different account was signed in (for example from an old session); start clean for this signup.
            await supabase.auth.signOut();
            session = null;
          } else {
            // Same auth user: maybe the NOVA profile already exists (login-like resume).
            const existing = await refreshFromSupabase();
            if (existing.state) {
              clearPendingSignup();
              setPendingSignup(null);
              showToast('Welcome back! Your Profile is already ready ✨', 'success');
              return { ok: true };
            }
            if (!existing.needsOnboarding && existing.error) {
              return { ok: false, error: existing.error };
            }
            if (!EMAIL_VERIFICATION_ENABLED) {
              return await saveOnboardingProfile(draft, 'Welcome to NOVA! Your Profile is ready ✨');
            }
            const nonce =
              existingPending && existingPending.draft.email.toLowerCase() === email.toLowerCase()
                ? existingPending.nonce
                : makeSignupNonce();
            const saved = savePendingSignup(draft, 'magiclink', nonce, false);
            setPendingSignup(saved);
            const sent = await sendPendingVerificationEmail(saved);
            if (!sent.ok) {
              return {
                ok: false,
                error: `Account created, but we could not send the verification email: ${sent.error ?? 'Please try again.'}`,
              };
            }
            showToast('Verification email sent — please check your inbox.', 'info');
            return { ok: true, verificationRequired: true, email, method: 'magiclink' };
          }
        }

        if (password.length < 6) {
          return { ok: false, error: 'Password must be at least 6 characters.' };
        }

        const nonce = makeSignupNonce();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name: draft.name, nova_onboarding_draft: draft },
            emailRedirectTo: buildVerificationRedirectUrl(nonce),
          },
        });
        if (error) return { ok: false, error: friendlyAuthError(error.message) };

        if (data.session) {
          if (!EMAIL_VERIFICATION_ENABLED) {
            // Confirm email is OFF during development: the session is ready, so
            // create the NOVA Profile immediately without any email-link step.
            return await saveOnboardingProfile(draft, 'Welcome to NOVA! Your Profile is ready ✨');
          }
          // Confirm-email is OFF on this Supabase project (autoconfirm). Still verify the inbox
          // with a one-time email link before creating the NOVA profile.
          const saved = savePendingSignup(draft, 'magiclink', nonce, false);
          setPendingSignup(saved);
          const sent = await sendPendingVerificationEmail(saved);
          if (!sent.ok) {
            return {
              ok: false,
              error: `Account created, but we could not send the verification email: ${sent.error ?? 'Please try again.'}`,
            };
          }
          showToast('Verification email sent — please check your inbox.', 'info');
          return { ok: true, verificationRequired: true, email, method: 'magiclink' };
        }

        const alreadyRegistered = Array.isArray(data.user?.identities) && data.user.identities.length === 0;
        if (alreadyRegistered) {
          const retry = await supabase.auth.signInWithPassword({ email, password });
          if (retry.error || !retry.data.session) {
            if (retry.error && /email not confirmed/i.test(retry.error.message)) {
              if (!EMAIL_VERIFICATION_ENABLED) {
                return {
                  ok: false,
                  error:
                    'Confirm email is ON in Supabase. To keep email verification off right now, turn OFF Confirm email in Supabase Dashboard → Authentication → Sign In / Providers → Email, then sign up.',
                };
              }
              const saved = savePendingSignup(draft, 'confirm', nonce, false);
              setPendingSignup(saved);
              const sent = await sendPendingVerificationEmail(saved);
              if (!sent.ok) return { ok: false, error: sent.error ?? 'Verification email could not be sent.' };
              showToast('Verification email sent again — please check your inbox.', 'info');
              return { ok: true, verificationRequired: true, email, method: 'confirm' };
            }
            return { ok: false, error: 'This email is already registered. Enter the correct password or tap “Login”.' };
          }
          const existing = await refreshFromSupabase();
          if (existing.state) {
            clearPendingSignup();
            setPendingSignup(null);
            showToast(`Welcome back, ${existing.state.account.name.split(' ')[0]}! ✨`, 'success');
            return { ok: true };
          }
          if (!EMAIL_VERIFICATION_ENABLED) {
            return await saveOnboardingProfile(draft, 'Welcome to NOVA! Your Profile is ready ✨');
          }
          const saved = savePendingSignup(draft, 'magiclink', nonce, false);
          setPendingSignup(saved);
          const sent = await sendPendingVerificationEmail(saved);
          if (!sent.ok) return { ok: false, error: sent.error ?? 'Verification email could not be sent.' };
          return { ok: true, verificationRequired: true, email, method: 'magiclink' };
        }

        if (!EMAIL_VERIFICATION_ENABLED) {
          return {
            ok: false,
            error:
              'Confirm email is ON in Supabase. To keep email verification off right now, turn OFF Confirm email in Supabase Dashboard → Authentication → Sign In / Providers → Email, then sign up.',
          };
        }

        // New signup with Confirm-email ON: Supabase has already sent the confirmation link.
        const saved = savePendingSignup(draft, 'confirm', nonce, false);
        setPendingSignup(saved);
        showToast('Verification email sent — please check your inbox.', 'info');
        return { ok: true, verificationRequired: true, email, method: 'confirm' };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Something went wrong. Please try again.' };
      }
    },
    [
      completePendingOnboarding,
      refreshFromSupabase,
      saveOnboardingProfile,
      sendPendingVerificationEmail,
      showToast,
    ],
  );

  const updateLayer = useCallback(
    async (layerId: string, patch: LayerPatch): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const current = previous.layers.find((layer) => layer.id === layerId && layer.isOwn);
      if (!current) return { ok: false, error: 'You can only edit your own Profile.' };
      const nextHandle = patch.handle !== undefined ? normalizeHandle(patch.handle) : current.handle;
      if (nextHandle.length < 3) return { ok: false, error: 'Handle must be at least 3 characters.' };
      if (previous.layers.some((layer) => layer.id !== layerId && layer.handle.toLowerCase() === nextHandle.toLowerCase())) {
        return { ok: false, error: 'This handle is already taken.' };
      }
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      if (!nextName) return { ok: false, error: 'Profile name cannot be empty.' };
      const nextPrivacy = patch.privacy ?? current.privacy;
      const nextDiscoverable = nextPrivacy === 'niji' ? false : (patch.discoverable ?? current.discoverable);
      const nextJoinPolicy = nextPrivacy === 'niji' ? 'approval' : (patch.joinPolicy ?? current.joinPolicy);
      const nextTagline = nextPrivacy === 'niji' ? 'Private Profile' : nextDiscoverable ? 'Public Profile · Visible on Discover' : 'Public Profile';
      const nextInitials = initialsOf(nextName);

      if (useRemote()) {
        const updates: Record<string, unknown> = {};
        if (patch.name !== undefined) updates.name = nextName;
        if (patch.handle !== undefined) updates.handle = nextHandle;
        if (patch.bio !== undefined) updates.bio = patch.bio.trim();
        if (patch.emoji !== undefined) updates.emoji = patch.emoji;
        if (patch.interests !== undefined) updates.interests = patch.interests;
        if (patch.privacy !== undefined || patch.discoverable !== undefined || patch.joinPolicy !== undefined) {
          updates.privacy = nextPrivacy === 'khula' ? 'public' : 'private';
          updates.join_policy = nextJoinPolicy === 'khula' ? 'open' : nextJoinPolicy;
          updates.discoverable = nextDiscoverable;
          updates.tagline = nextTagline;
        }
        if (patch.name !== undefined) updates.initials = nextInitials;
        if (Object.keys(updates).length === 0) return { ok: true };

        const { error } = await supabase.from('layers').update(updates).eq('id', layerId);
        if (error) {
          if (error.code === '23505') return { ok: false, error: 'This handle is already taken.' };
          return { ok: false, error: friendlyDbError(error, 'Profile could not be updated. Please try again.') };
        }
      }

      setState((latest) => {
        if (!latest) return latest;
        return {
          ...latest,
          layers: latest.layers.map((layer) => {
            if (layer.id !== layerId) return layer;
            return {
              ...layer,
              ...patch,
              name: nextName,
              handle: nextHandle,
              bio: patch.bio !== undefined ? patch.bio.trim() : layer.bio,
              privacy: nextPrivacy,
              discoverable: nextDiscoverable,
              joinPolicy: nextJoinPolicy,
              initials: nextInitials,
              tagline: nextTagline,
            };
          }),
        };
      });
      showToast('Profile updated.', 'success');
      return { ok: true };
    },
    [showToast],
  );

  const createMode = useCallback(
    async (input: CreateModeInput): Promise<ActionResult & { modeId?: string }> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const name = input.name.trim();
      if (name.length < 1 || name.length > 32) return { ok: false, error: 'Mode name must be 1-32 characters.' };
      const description = (input.description ?? '').trim();
      if (description.length > 160) return { ok: false, error: 'Description must be under 160 characters.' };
      const bio = (input.bio ?? '').trim();
      if (bio.length > 240) return { ok: false, error: 'Bio must be under 240 characters.' };
      const icon = input.icon.trim() || '🧩';
      const accent = input.accent.trim() || 'emerald';
      const privacy: LayerPrivacy = input.privacy === 'khula' ? 'khula' : 'niji';
      const handle = input.handle ? normalizeHandle(input.handle) : '';
      if (handle && handle.length < 3) return { ok: false, error: 'Handle must be at least 3 characters.' };
      if ((previous.lifeModes ?? []).filter((mode) => mode.kind === 'custom').length >= 8) {
        return { ok: false, error: 'You can create up to 8 custom modes.' };
      }
      const profileName = (input.profileName ?? '').trim() || name;
      const preferences: LifeModePreferences = {
        feedSort: input.preferences?.feedSort ?? 'foryou',
        discovery: input.preferences?.discovery ?? (privacy === 'khula'),
        showFollowerCount: input.preferences?.showFollowerCount ?? true,
        discoveryInterests: input.preferences?.discoveryInterests ?? [],
      };

      if (useRemote()) {
        const { data, error } = await supabase.rpc('create_life_mode', {
          p_name: name,
          p_icon: icon,
          p_accent: accent,
          p_description: description,
          p_layer_name: profileName,
          p_handle: handle || null,
          p_bio: bio,
          p_privacy: privacy === 'khula' ? 'public' : 'private',
        });
        if (error || !data) return { ok: false, error: friendlyDbError(error, 'Mode could not be created. Please try again.') };
        const row = Array.isArray(data) ? data[0] : (data as Record<string, unknown>);
        const modeId = row?.id ? String(row.id) : undefined;
        if (modeId) {
          await supabase.rpc('update_life_mode', {
            p_mode_id: modeId,
            p_name: null,
            p_icon: null,
            p_accent: null,
            p_description: null,
            p_preferences: preferences,
          });
        }
        await refreshFromSupabase();
        showToast(`${icon} ${name} mode created.`, 'success');
        return { ok: true, modeId };
      }

      const usedHandles = new Set(previous.layers.map((layer) => layer.handle.toLowerCase()));
      const sourceBase =
        (previous.layers.find((layer) => layer.id === previous.activeLayerId)?.handle ?? previous.account.name)
          .replace(/^@/, '')
          .split('.')[0]
          .replace(/[^a-z0-9]/g, '') || 'nova';
      const nameSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'mode';
      let nextHandle = handle || normalizeHandle(`${sourceBase.slice(0, 18)}.${nameSlug}`);
      let counter = 1;
      while (usedHandles.has(nextHandle.toLowerCase()) && counter < 100) {
        nextHandle = normalizeHandle(`${sourceBase.slice(0, 16)}.${nameSlug}${counter}`);
        counter += 1;
      }

      const layerId = `layer-mode-${uid('m')}`;
      const modeId = `mode-${uid('m')}`;
      const gradient = accentGradient(accent);
      const newLayer: Layer = {
        id: layerId,
        name: profileName,
        handle: nextHandle,
        bio: bio || `${name} mode profile`,
        emoji: icon,
        initials: initialsOf(profileName),
        avatarGradient: gradient,
        coverGradient: gradient,
        followers: 0,
        following: 0,
        postsCount: 0,
        privacy,
        joinPolicy: privacy === 'khula' ? 'khula' : 'approval',
        discoverable: privacy === 'khula' ? preferences.discovery !== false : false,
        interests: [...(preferences.discoveryInterests ?? [])],
        isOwn: true,
        tagline: privacy === 'khula' ? 'Custom mode · Public Profile' : 'Custom mode · Private Profile',
        modeKind: 'custom',
        modeId,
      };
      const newMode: LifeMode = {
        id: modeId,
        layerId,
        kind: 'custom',
        name,
        icon,
        accent,
        description,
        deactivated: false,
        isDefault: false,
        preferences,
      };
      setState((latest) =>
        latest
          ? {
              ...latest,
              layers: [newLayer, ...latest.layers],
              lifeModes: [...(latest.lifeModes ?? []), newMode],
            }
          : latest,
      );
      showToast(`${icon} ${name} mode created.`, 'success');
      return { ok: true, modeId };
    },
    [refreshFromSupabase, showToast],
  );

  const updateMode = useCallback(
    async (modeId: string, input: UpdateModeInput): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const mode = (previous.lifeModes ?? []).find((item) => item.id === modeId);
      if (!mode) return { ok: false, error: 'This mode could not be found.' };

      const nextName = input.name !== undefined ? input.name.trim() : undefined;
      if (nextName !== undefined && (nextName.length < 1 || nextName.length > 32)) {
        return { ok: false, error: 'Mode name must be 1-32 characters.' };
      }
      const nextDescription = input.description !== undefined ? input.description.trim() : undefined;
      if (nextDescription !== undefined && nextDescription.length > 160) {
        return { ok: false, error: 'Description must be under 160 characters.' };
      }

      const layerPatch: LayerPatch = {};
      if (input.profileName !== undefined) layerPatch.name = input.profileName;
      if (input.profileBio !== undefined) layerPatch.bio = input.profileBio;
      if (input.handle !== undefined) layerPatch.handle = input.handle;
      if (input.privacy !== undefined) layerPatch.privacy = input.privacy;
      if (input.discoverable !== undefined) layerPatch.discoverable = input.discoverable;
      if (Object.keys(layerPatch).length > 0) {
        const result = await updateLayer(mode.layerId, layerPatch);
        if (!result.ok) return result;
      }

      const nextIcon = input.icon !== undefined ? input.icon.trim() || mode.icon : null;
      const nextAccent = input.accent !== undefined ? input.accent.trim() || mode.accent : null;
      const prefsPatch = input.preferences ?? null;

      if (useRemote()) {
        const { error } = await supabase.rpc('update_life_mode', {
          p_mode_id: modeId,
          p_name: nextName ?? null,
          p_icon: nextIcon,
          p_accent: nextAccent,
          p_description: nextDescription ?? null,
          p_preferences: prefsPatch,
        });
        if (error) return { ok: false, error: friendlyDbError(error, 'Mode could not be updated. Please try again.') };
        await refreshFromSupabase();
      }

      setState((latest) => {
        if (!latest) return latest;
        return {
          ...latest,
          lifeModes: (latest.lifeModes ?? []).map((item) =>
            item.id === modeId
              ? {
                  ...item,
                  name: nextName ?? item.name,
                  icon: nextIcon ?? item.icon,
                  accent: nextAccent ?? item.accent,
                  description: nextDescription !== undefined ? nextDescription : item.description,
                  preferences: prefsPatch ? { ...item.preferences, ...prefsPatch } : item.preferences,
                }
              : item,
          ),
        };
      });
      showToast('Mode updated.', 'success');
      return { ok: true };
    },
    [refreshFromSupabase, showToast, updateLayer],
  );

  const setModePreferences = useCallback(
    async (modeId: string, preferences: LifeModePreferences): Promise<void> => {
      const previous = stateRef.current;
      if (!previous) return;
      const mode = (previous.lifeModes ?? []).find((item) => item.id === modeId);
      if (!mode) return;
      setState((latest) =>
        latest
          ? {
              ...latest,
              lifeModes: (latest.lifeModes ?? []).map((item) =>
                item.id === modeId ? { ...item, preferences: { ...item.preferences, ...preferences } } : item,
              ),
            }
          : latest,
      );
      if (useRemote()) {
        const { error } = await supabase.rpc('update_life_mode', {
          p_mode_id: modeId,
          p_name: null,
          p_icon: null,
          p_accent: null,
          p_description: null,
          p_preferences: preferences,
        });
        if (error) showToast(friendlyDbError(error, 'Mode preference could not be saved.'), 'info');
      }
    },
    [showToast],
  );

  const deactivateMode = useCallback(
    async (modeId: string, deactivated = true): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const mode = (previous.lifeModes ?? []).find((item) => item.id === modeId);
      if (!mode) return { ok: false, error: 'This mode could not be found.' };
      if (mode.kind !== 'custom') return { ok: false, error: 'Default modes cannot be deactivated.' };

      if (useRemote()) {
        const { error } = await supabase.rpc('deactivate_life_mode', { p_mode_id: modeId, p_deactivated: deactivated });
        if (error) return { ok: false, error: friendlyDbError(error, 'Mode could not be updated. Please try again.') };
        await refreshFromSupabase();
      } else {
        setState((latest) => {
          if (!latest) return latest;
          const nextModes = (latest.lifeModes ?? []).map((item) => (item.id === modeId ? { ...item, deactivated } : item));
          let activeLayerId = latest.activeLayerId;
          if (deactivated && activeLayerId === mode.layerId) {
            const fallback =
              nextModes.find((item) => item.kind === 'friends' && !item.deactivated) ??
              nextModes.find((item) => item.kind !== 'secret' && !item.deactivated) ??
              nextModes.find((item) => !item.deactivated);
            if (fallback) activeLayerId = fallback.layerId;
          }
          return { ...latest, lifeModes: nextModes, activeLayerId };
        });
      }
      showToast(
        deactivated ? `${mode.icon} ${mode.name} mode deactivated.` : `${mode.icon} ${mode.name} mode turned back on.`,
        'info',
      );
      return { ok: true };
    },
    [refreshFromSupabase, showToast],
  );

  const deleteMode = useCallback(
    async (modeId: string): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const mode = (previous.lifeModes ?? []).find((item) => item.id === modeId);
      if (!mode) return { ok: false, error: 'This mode could not be found.' };
      if (mode.kind !== 'custom') return { ok: false, error: 'Default modes cannot be deleted.' };

      if (useRemote()) {
        const { error } = await supabase.rpc('delete_life_mode', { p_mode_id: modeId });
        if (error) return { ok: false, error: friendlyDbError(error, 'Mode could not be deleted. Please try again.') };
        await refreshFromSupabase();
      } else {
        setState((latest) => {
          if (!latest) return latest;
          const nextModes = (latest.lifeModes ?? []).filter((item) => item.id !== modeId);
          const fallback =
            nextModes.find((item) => item.kind === 'friends' && !item.deactivated) ??
            nextModes.find((item) => item.kind !== 'secret' && !item.deactivated) ??
            nextModes.find((item) => !item.deactivated);
          const activeLayerId = latest.activeLayerId === mode.layerId ? (fallback?.layerId ?? latest.activeLayerId) : latest.activeLayerId;
          return {
            ...latest,
            lifeModes: nextModes,
            activeLayerId,
            layers: latest.layers.filter((layer) => layer.id !== mode.layerId),
            posts: latest.posts.filter((post) => post.layerId !== mode.layerId),
            stories: latest.stories.filter((story) => story.layerId !== mode.layerId),
            conversations: latest.conversations.filter((item) => item.myLayerId !== mode.layerId),
            circles: latest.circles.map((circle) => ({
              ...circle,
              members: circle.members.filter((member) => member.id !== mode.layerId),
            })),
            notifications: latest.notifications.filter((item) => item.recipientLayerId !== mode.layerId),
          };
        });
      }
      showToast(`${mode.icon} ${mode.name} mode and all its content were deleted.`, 'info');
      return { ok: true };
    },
    [refreshFromSupabase, showToast],
  );

  const crossPost = useCallback(
    async (postId: string, targetModeId: string): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const post = previous.posts.find((item) => item.id === postId);
      const targetMode = (previous.lifeModes ?? []).find((item) => item.id === targetModeId);
      if (!post || !targetMode) return { ok: false, error: 'Post or mode not found.' };
      if (post.audience === 'circle') return { ok: false, error: 'A Circle-only Post cannot be shared to another mode.' };
      const sourceKind = modeKindOfLayer(previous.layers.find((layer) => layer.id === post.layerId), previous.lifeModes);
      if (sourceKind === 'secret') return { ok: false, error: 'Content from Secret mode cannot be shared.' };
      if (targetMode.kind === 'secret') return { ok: false, error: 'A named Post cannot be shared to Secret mode.' };
      if (targetMode.deactivated) return { ok: false, error: 'The target mode is deactivated.' };
      if (targetMode.layerId === post.layerId) return { ok: false, error: 'Source and target modes must be different.' };

      if (useRemote()) {
        const { data, error } = await supabase.rpc('cross_post', {
          p_post_id: postId,
          p_target_layer_id: targetMode.layerId,
          p_confirmed: true,
        });
        if (error || !data) return { ok: false, error: friendlyDbError(error, 'Cross-mode share failed. Please try again.') };
        const newPost = mapPostRow(data, targetMode.layerId, false, false, []);
        setState((latest) =>
          latest
            ? {
                ...latest,
                posts: [newPost, ...latest.posts.filter((item) => item.id !== newPost.id)],
                layers: latest.layers.map((layer) =>
                  layer.id === targetMode.layerId ? { ...layer, postsCount: layer.postsCount + 1 } : layer,
                ),
              }
            : latest,
        );
        showToast(`Post shared to ${targetMode.icon} ${targetMode.name} mode.`, 'success');
        return { ok: true };
      }

      const newPost: Post = {
        ...post,
        id: `post-${uid('share')}`,
        layerId: targetMode.layerId,
        createdAt: Date.now(),
        audience: 'sathi',
        circleId: undefined,
        likes: 0,
        likedByMe: false,
        comments: [],
        saved: false,
        isOwn: true,
        sharedFromPostId: postId,
      };
      setState((latest) =>
        latest
          ? {
              ...latest,
              posts: [newPost, ...latest.posts],
              layers: latest.layers.map((layer) =>
                layer.id === targetMode.layerId ? { ...layer, postsCount: layer.postsCount + 1 } : layer,
              ),
            }
          : latest,
      );
      showToast(`Post shared to ${targetMode.icon} ${targetMode.name} mode.`, 'success');
      return { ok: true };
    },
    [showToast],
  );

  const recordFeedSeen = useCallback((modeId: string, postIds: string[]) => {
    if (!modeId || postIds.length === 0) return;
    const previous = stateRef.current;
    const existing = previous?.feedHistory?.[modeId] ?? [];
    const seen = new Set(existing);
    const merged = [...existing];
    let changed = false;
    for (const id of postIds) {
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(id);
        changed = true;
      }
    }
    if (!changed) return;
    const trimmed = merged.slice(-80);
    setState((latest) => (latest ? { ...latest, feedHistory: { ...(latest.feedHistory ?? {}), [modeId]: trimmed } } : latest));
  }, []);

  const followLayer = useCallback(
    async (layerId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const target = previous.layers.find((layer) => layer.id === layerId);
      if (!target || target.isOwn) return;
      if (previous.blockedLayerIds.includes(layerId)) {
        showToast('Please unblock this user first.', 'info');
        return;
      }
      const isFollowing = previous.followingLayerIds.includes(layerId);
      const own = findActiveLayer(previous);
      if (!own) return;
      if (modeKindOfLayer(own, previous.lifeModes) === 'secret') {
        showToast('You cannot follow from Secret mode. Please turn on another mode.', 'info');
        return;
      }

      if (useRemote()) {
        if (isFollowing) {
          const { error } = await supabase.rpc('unfollow_layer', { p_layer_id: layerId, p_follower_layer_id: own.id });
          if (error) {
            showToast(friendlyDbError(error, 'Could not unfollow.'), 'info');
            return;
          }
          setState((latest) =>
            latest
              ? {
                  ...latest,
                  followingLayerIds: latest.followingLayerIds.filter((id) => id !== layerId),
                  layers: latest.layers.map((layer) =>
                    layer.id === layerId ? { ...layer, followers: Math.max(0, layer.followers - 1) } : layer,
                  ),
                }
              : latest,
          );
          showToast(`Unfollowed ${target.name}.`, 'info');
          return;
        }
        const { data, error } = await supabase.rpc('follow_layer', { p_layer_id: layerId, p_follower_layer_id: own.id });
        if (error) {
          showToast(friendlyDbError(error, 'Could not follow.'), 'info');
          return;
        }
        if (data === 'accepted') {
          setState((latest) =>
            latest
              ? {
                  ...latest,
                  followingLayerIds: Array.from(new Set([...latest.followingLayerIds, layerId])),
                  layers: latest.layers.map((layer) => (layer.id === layerId ? { ...layer, followers: layer.followers + 1 } : layer)),
                }
              : latest,
          );
          showToast(`You now follow ${target.name}. 🤝`, 'success');
        } else {
          showToast(`Follow request sent to ${target.name} — wait for approval.`, 'info');
        }
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const targetLayer = prev.layers.find((layer) => layer.id === layerId);
        if (!targetLayer || targetLayer.isOwn) return prev;
        if (prev.blockedLayerIds.includes(layerId)) {
          showToast('Please unblock this user first.', 'info');
          return prev;
        }
        const following = prev.followingLayerIds.includes(layerId);
        const followingLayerIds = following
          ? prev.followingLayerIds.filter((id) => id !== layerId)
          : [...prev.followingLayerIds, layerId];
        const layers = prev.layers.map((layer) =>
          layer.id === layerId ? { ...layer, followers: Math.max(0, layer.followers + (following ? -1 : 1)) } : layer,
        );
        showToast(following ? `Unfollowed ${targetLayer.name}.` : `You now follow ${targetLayer.name}. 🤝`, following ? 'info' : 'success');
        return { ...prev, followingLayerIds, layers };
      });
    },
    [showToast],
  );

  const blockLayer = useCallback(
    (layerId: string) => {
      const previous = stateRef.current;
      if (!previous || previous.blockedLayerIds.includes(layerId)) return;
      const target = previous.layers.find((layer) => layer.id === layerId);
      if (!target || target.isOwn) return;
      const own = findActiveLayer(previous);

      if (useRemote() && own) {
        void (async () => {
          const { error } = await supabase
            .from('layer_blocks')
            .insert({ blocker_layer_id: own.id, blocked_layer_id: layerId });
          if (error && error.code !== '23505') {
            showToast(friendlyDbError(error, 'Could not block.'), 'info');
            return;
          }
          setState((latest) => {
            if (!latest || latest.blockedLayerIds.includes(layerId)) return latest;
            return {
              ...latest,
              blockedLayerIds: [...latest.blockedLayerIds, layerId],
              mutedLayerIds: latest.mutedLayerIds.filter((id) => id !== layerId),
              followingLayerIds: latest.followingLayerIds.filter((id) => id !== layerId),
            };
          });
          showToast(`Blocked ${target.name}. Their content and Chats will no longer be shown.`, 'info');
        })();
        return;
      }

      setState((prev) => {
        if (!prev || prev.blockedLayerIds.includes(layerId)) return prev;
        const targetLayer = prev.layers.find((layer) => layer.id === layerId);
        if (!targetLayer || targetLayer.isOwn) return prev;
        showToast(`Blocked ${targetLayer.name}. Their content and Chats will no longer be shown.`, 'info');
        return {
          ...prev,
          blockedLayerIds: [...prev.blockedLayerIds, layerId],
          mutedLayerIds: prev.mutedLayerIds.filter((id) => id !== layerId),
          followingLayerIds: prev.followingLayerIds.filter((id) => id !== layerId),
        };
      });
    },
    [showToast],
  );

  const unblockLayer = useCallback(
    (layerId: string) => {
      const previous = stateRef.current;
      if (!previous || !previous.blockedLayerIds.includes(layerId)) return;
      const target = previous.layers.find((layer) => layer.id === layerId);
      const own = findActiveLayer(previous);

      if (useRemote() && own) {
        void (async () => {
          const { error } = await supabase
            .from('layer_blocks')
            .delete()
            .eq('blocker_layer_id', own.id)
            .eq('blocked_layer_id', layerId);
          if (error) {
            showToast(friendlyDbError(error, 'Could not unblock.'), 'info');
            return;
          }
          setState((latest) =>
            latest ? { ...latest, blockedLayerIds: latest.blockedLayerIds.filter((id) => id !== layerId) } : latest,
          );
          showToast(`Unblocked ${target?.name ?? 'User'}. Their content is visible again.`, 'info');
        })();
        return;
      }

      setState((prev) => {
        if (!prev || !prev.blockedLayerIds.includes(layerId)) return prev;
        const targetLayer = prev.layers.find((layer) => layer.id === layerId);
        showToast(`Unblocked ${targetLayer?.name ?? 'User'}. Their content is visible again.`, 'info');
        return { ...prev, blockedLayerIds: prev.blockedLayerIds.filter((id) => id !== layerId) };
      });
    },
    [showToast],
  );

  const muteLayer = useCallback(
    (layerId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const target = previous.layers.find((layer) => layer.id === layerId);
      if (!target || target.isOwn) return;
      const isMuted = previous.mutedLayerIds.includes(layerId);
      const own = findActiveLayer(previous);

      if (useRemote() && own) {
        void (async () => {
          const query = isMuted
            ? supabase.from('layer_mutes').delete().eq('muter_layer_id', own.id).eq('muted_layer_id', layerId)
            : supabase.from('layer_mutes').insert({ muter_layer_id: own.id, muted_layer_id: layerId });
          const { error } = await query;
          if (error && error.code !== '23505') {
            showToast(friendlyDbError(error, 'Mute could not be updated.'), 'info');
            return;
          }
          setState((latest) =>
            latest
              ? {
                  ...latest,
                  mutedLayerIds: isMuted
                    ? latest.mutedLayerIds.filter((id) => id !== layerId)
                    : Array.from(new Set([...latest.mutedLayerIds, layerId])),
                }
              : latest,
          );
          showToast(
            isMuted ? `${target.name} is unmuted.` : `Muted ${target.name} — they will not know.`,
            'info',
          );
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const targetLayer = prev.layers.find((layer) => layer.id === layerId);
        if (!targetLayer || targetLayer.isOwn) return prev;
        const muted = prev.mutedLayerIds.includes(layerId);
        showToast(muted ? `${targetLayer.name} is unmuted.` : `Muted ${targetLayer.name} — they will not know.`, 'info');
        return {
          ...prev,
          mutedLayerIds: muted ? prev.mutedLayerIds.filter((id) => id !== layerId) : [...prev.mutedLayerIds, layerId],
        };
      });
    },
    [showToast],
  );

  const toggleLike = useCallback(
    (postId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const own = findActiveLayer(previous);
      if (!own) return;
      if (modeKindOfLayer(own, previous.lifeModes) === 'secret') {
        showToast('Named Posts cannot be liked in Secret mode.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('toggle_post_like', { p_post_id: postId, p_layer_id: own.id });
          if (error) {
            showToast(friendlyDbError(error, 'Like could not be updated.'), 'info');
            return;
          }
          const liked = Boolean(data);
          setState((latest) => {
            if (!latest) return latest;
            return {
              ...latest,
              posts: latest.posts.map((post) => {
                if (post.id !== postId || post.likedByMe === liked) return post;
                return { ...post, likedByMe: liked, likes: Math.max(0, post.likes + (liked ? 1 : -1)) };
              }),
            };
          });
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.map((post) =>
            post.id === postId
              ? { ...post, likedByMe: !post.likedByMe, likes: Math.max(0, post.likes + (post.likedByMe ? -1 : 1)) }
              : post,
          ),
        };
      });
    },
    [showToast],
  );

  const addComment = useCallback(
    async (postId: string, text: string): Promise<boolean> => {
      const clean = text.trim();
      if (!clean) return false;
      const previous = stateRef.current;
      if (!previous) return false;
      const own = findActiveLayer(previous);
      if (!own) return false;
      if (modeKindOfLayer(own, previous.lifeModes) === 'secret') {
        showToast('Named Posts cannot be commented on in Secret mode.', 'info');
        return false;
      }

      if (useRemote()) {
        const { data, error } = await supabase
          .from('post_comments')
          .insert({ post_id: postId, layer_id: own.id, text: clean })
          .select('*')
          .single();
        if (error || !data) {
          showToast(
            friendlyDbError(error, 'Comments are not allowed on this Post right now (owner comment policy).'),
            'info',
          );
          return false;
        }
        const comment = { id: String(data.id), layerId: String(data.layer_id), text: String(data.text), createdAt: new Date(data.created_at).getTime() };
        setState((latest) => {
          if (!latest) return latest;
          if (!latest.posts.some((post) => post.id === postId)) return latest;
          return {
            ...latest,
            posts: latest.posts.map((post) =>
              post.id === postId ? { ...post, comments: [...post.comments, comment] } : post,
            ),
          };
        });
        return true;
      }

      setState((prev) => {
        if (!prev) return prev;
        const actor = findActiveLayer(prev);
        if (!actor) return prev;
        const post = prev.posts.find((item) => item.id === postId);
        if (!post) return prev;
        const comment = { id: uid('boli'), layerId: actor.id, text: clean, createdAt: Date.now() };
        const notification: AppNotification | null =
          post.isOwn || post.layerId === actor.id
            ? null
            : {
                id: uid('n'),
                type: 'boli',
                title: `${actor.name} commented on your Post`,
                body: `“${clean}”`,
                createdAt: Date.now(),
                read: false,
                layerId: actor.id,
                postId: post.id,
              };
        return {
          ...prev,
          posts: prev.posts.map((item) => (item.id === postId ? { ...item, comments: [...item.comments, comment] } : item)),
          notifications: notification ? [notification, ...prev.notifications] : prev.notifications,
        };
      });
      return true;
    },
    [showToast],
  );

  const toggleSave = useCallback(
    (postId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const own = findActiveLayer(previous);
      if (!own) return;
      if (modeKindOfLayer(own, previous.lifeModes) === 'secret') {
        showToast('Named Posts cannot be saved in Secret mode.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('toggle_post_save', { p_post_id: postId, p_layer_id: own.id });
          if (error) {
            showToast(friendlyDbError(error, 'Save could not be updated.'), 'info');
            return;
          }
          const saved = Boolean(data);
          setState((latest) =>
            latest
              ? { ...latest, posts: latest.posts.map((post) => (post.id === postId ? { ...post, saved } : post)) }
              : latest,
          );
          showToast(saved ? 'Post added to Saved. 🔖' : 'Removed from Saved.', 'info');
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const target = prev.posts.find((post) => post.id === postId);
        if (target) showToast(target.saved ? 'Removed from Saved.' : 'Post added to Saved. 🔖', 'info');
        return {
          ...prev,
          posts: prev.posts.map((post) => (post.id === postId ? { ...post, saved: !post.saved } : post)),
        };
      });
    },
    [showToast],
  );

  const createPost = useCallback(
    async (input: CreatePostInput): Promise<string | undefined> => {
      const caption = input.caption.trim();
      if (!caption && !input.image && !input.video) {
        showToast('Write something or add a Photo/Video.', 'info');
        return undefined;
      }
      const previous = stateRef.current;
      if (!previous) return undefined;
      const ownLayer = findActiveLayer(previous);
      if (!ownLayer) {
        showToast('Please create your Profile first.', 'info');
        return undefined;
      }
      const ownerKind = modeKindOfLayer(ownLayer, previous.lifeModes);
      if (ownerKind === 'secret') {
        showToast('Named Posts cannot be made in Secret mode — share an Anonymous thread instead.', 'info');
        return undefined;
      }
      if (input.audience === 'circle' && ownerKind !== 'friends') {
        showToast('Circle audience is available only in Friends mode.', 'info');
        return undefined;
      }
      if (input.audience === 'circle' && !previous.circles.some((circle) => circle.id === input.circleId)) {
        showToast('Please create or choose a Circle first.', 'info');
        return undefined;
      }

      if (useRemote()) {
        const { data, error } = await supabase.rpc('create_post', {
          p_layer_id: ownLayer.id,
          p_caption: caption,
          p_audience: input.audience === 'circle' ? 'circle' : 'followers',
          p_circle_id: input.audience === 'circle' ? (input.circleId ?? null) : null,
          p_interests: input.interests,
          p_image_url: input.image ?? null,
          p_video_url: input.video ?? null,
          p_image_alt: (input.imageAlt || caption || 'NOVA Post').slice(0, 300),
          p_gradient: input.image || input.video ? null : (input.gradient ?? GRADIENTS.violet),
          p_location: input.location?.trim() || null,
        });
        if (error || !data) {
          showToast(friendlyDbError(error, 'Post could not be published. Please try again.'), 'info');
          return undefined;
        }
        const newPost = mapPostRow(data, ownLayer.id, false, false, []);
        setState((latest) => {
          if (!latest) return latest;
          return {
            ...latest,
            posts: [newPost, ...latest.posts.filter((post) => post.id !== newPost.id)],
            layers: latest.layers.map((item) => (item.id === ownLayer.id ? { ...item, postsCount: item.postsCount + 1 } : item)),
          };
        });
        showToast('Your Post is published ✨', 'success');
        return newPost.id;
      }

      const id = `post-${uid('kissa')}`;
      setState((prev) => {
        if (!prev) return prev;
        const layer = findActiveLayer(prev);
        if (!layer) return prev;
        if (input.audience === 'circle' && !prev.circles.some((circle) => circle.id === input.circleId)) return prev;
        const newPost: Post = {
          id,
          layerId: layer.id,
          caption,
          image: input.image,
          video: input.video,
          imageAlt: input.imageAlt || caption || 'NOVA Post',
          gradient: input.image || input.video ? undefined : (input.gradient ?? GRADIENTS.violet),
          createdAt: Date.now(),
          audience: input.audience,
          circleId: input.audience === 'circle' ? input.circleId : undefined,
          interests: [...input.interests],
          likes: 0,
          likedByMe: false,
          comments: [],
          saved: false,
          location: input.location?.trim() || undefined,
          isOwn: true,
        };
        return {
          ...prev,
          posts: [newPost, ...prev.posts],
          layers: prev.layers.map((item) => (item.id === layer.id ? { ...item, postsCount: item.postsCount + 1 } : item)),
        };
      });
      showToast('Your Post is published ✨', 'success');
      return id;
    },
    [showToast],
  );

  const createStory = useCallback(
    async (input: CreateStoryInput): Promise<boolean> => {
      const caption = input.caption.trim();
      if (!caption && !input.image && !input.video) {
        showToast('A Story needs a caption or photo/video.', 'info');
        return false;
      }
      const previous = stateRef.current;
      if (!previous) return false;
      const ownLayer = findActiveLayer(previous);
      if (!ownLayer) return false;
      const ownerKind = modeKindOfLayer(ownLayer, previous.lifeModes);
      if (ownerKind === 'secret') {
        showToast('Named Stories cannot be made in Secret mode.', 'info');
        return false;
      }
      if (input.audience === 'circle' && ownerKind !== 'friends') {
        showToast('Circle audience is available only in Friends mode.', 'info');
        return false;
      }

      if (useRemote()) {
        const { data, error } = await supabase.rpc('create_story', {
          p_layer_id: ownLayer.id,
          p_caption: caption,
          p_audience: input.audience === 'circle' ? 'circle' : 'followers',
          p_circle_id: input.audience === 'circle' ? (input.circleId ?? null) : null,
          p_image_url: input.image ?? null,
          p_video_url: input.video ?? null,
          p_gradient: input.image || input.video ? null : (input.gradient ?? GRADIENTS.violet),
        });
        if (error || !data) {
          showToast(friendlyDbError(error, 'Story could not be published. Please try again.'), 'info');
          return false;
        }
        const story = mapStoryRow(data, ownLayer.id, true);
        setState((latest) =>
          latest ? { ...latest, stories: [story, ...latest.stories.filter((item) => item.id !== story.id)] } : latest,
        );
        showToast('Your Story is live for 24 hours ✨', 'success');
        return true;
      }

      setState((prev) => {
        if (!prev) return prev;
        const layer = findActiveLayer(prev);
        if (!layer) return prev;
        const now = Date.now();
        const story: Story = {
          id: `story-${uid('pal')}`,
          layerId: layer.id,
          caption: caption || 'Today’s Story ✨',
          image: input.image,
          video: input.video,
          gradient: input.image || input.video ? undefined : (input.gradient ?? GRADIENTS.violet),
          seen: true,
          createdAt: now,
          expiresAt: now + 24 * 60 * 60_000,
          audience: input.audience,
          circleId: input.audience === 'circle' ? input.circleId : undefined,
        };
        return { ...prev, stories: [story, ...prev.stories] };
      });
      showToast('Your Story is live for 24 hours ✨', 'success');
      return true;
    },
    [showToast],
  );

  const markStorySeen = useCallback((storyId: string) => {
    const previous = stateRef.current;
    if (!previous) return;
    const story = previous.stories.find((item) => item.id === storyId);
    if (!story) return;
    const ownLayer = findActiveLayer(previous);
    if (ownLayer && story.layerId !== ownLayer.id) {
      if (useRemote()) {
        void supabase
          .rpc('mark_story_seen', { p_story_id: storyId, p_viewer_layer_id: ownLayer.id })
          .then(({ error }: { error: unknown }) => {
            if (error) {
              // Story receipts are optional; ignore errors silently.
            }
          });
      }
    }
    setState((latest) => {
      if (!latest) return latest;
      const current = latest.stories.find((item) => item.id === storyId);
      if (!current || current.seen) return latest;
      return { ...latest, stories: latest.stories.map((item) => (item.id === storyId ? { ...item, seen: true } : item)) };
    });
  }, []);

  const markAllStoriesSeen = useCallback(() => {
    const previous = stateRef.current;
    if (previous && useRemote()) {
      const ownLayer = findActiveLayer(previous);
      if (ownLayer) {
        for (const story of previous.stories) {
          if (!story.seen && story.layerId !== ownLayer.id) {
            void supabase.rpc('mark_story_seen', { p_story_id: story.id, p_viewer_layer_id: ownLayer.id });
          }
        }
      }
    }
    setState((latest) => {
      if (!latest) return latest;
      return { ...latest, stories: latest.stories.map((story) => ({ ...story, seen: true })) };
    });
  }, []);

  const sendBlink = useCallback(
    async (input: CreateBlinkInput): Promise<boolean> => {
      const caption = input.caption.trim();
      if (!input.image && !input.video) {
        showToast('Add a photo or video to send a Blink.', 'info');
        return false;
      }
      if (caption.length > 150) {
        showToast('Blink caption must be under 150 characters.', 'info');
        return false;
      }
      const previous = stateRef.current;
      if (!previous) return false;
      const ownLayer = findActiveLayer(previous);
      if (!ownLayer) return false;
      if (modeKindOfLayer(ownLayer, previous.lifeModes) !== 'friends') {
        showToast('Blinks work only in Friends mode.', 'info');
        return false;
      }
      if (ownLayer.id !== input.layerId) {
        showToast('Send Blinks from your active Friends Profile.', 'info');
        return false;
      }
      const recipientIds = Array.from(new Set(input.recipientLayerIds));
      if (recipientIds.length === 0) {
        showToast('Choose at least one person to send this Blink to.', 'info');
        return false;
      }
      const recipients: Layer[] = [];
      for (const recipientId of recipientIds) {
        const recipient = previous.layers.find((layer) => layer.id === recipientId);
        if (!recipient) {
          showToast('Choose someone to send this Blink to.', 'info');
          return false;
        }
        if (recipient.isOwn) {
          showToast('Send a Blink to someone else.', 'info');
          return false;
        }
        if (previous.blockedLayerIds.includes(recipient.id) || previous.mutedLayerIds.includes(recipient.id)) {
          showToast('This Profile is not available.', 'info');
          return false;
        }
        if (modeKindOfLayer(recipient, previous.lifeModes) === 'secret') {
          showToast('This Profile cannot receive Blinks.', 'info');
          return false;
        }
        recipients.push(recipient);
      }

      const successMessage =
        recipients.length === 1
          ? 'Blink sent — it disappears after one open.'
          : `Blink sent to ${recipients.length} people — each disappears after one open.`;

      if (useRemote()) {
        const created: Blink[] = [];
        let failedName = '';
        let lastError: unknown = null;
        for (const recipient of recipients) {
          const { data, error } = await supabase.rpc('send_blink', {
            p_layer_id: ownLayer.id,
            p_recipient_layer_id: recipient.id,
            p_image_url: input.image ?? null,
            p_video_url: input.video ?? null,
            p_caption: caption,
          });
          if (error || !data) {
            failedName = recipient.name;
            lastError = error;
            continue;
          }
          created.push(mapBlinkRow(data));
        }
        if (created.length > 0) {
          setState((latest) => {
            if (!latest) return latest;
            const createdIds = new Set(created.map((item) => item.id));
            return {
              ...latest,
              blinks: [...created, ...(latest.blinks ?? []).filter((item) => !createdIds.has(item.id))],
            };
          });
        }
        if (created.length === 0) {
          showToast(friendlyDbError(lastError, 'Blink could not be sent. Please try again.'), 'info');
          return false;
        }
        if (created.length < recipients.length) {
          showToast(
            `Blink sent to ${created.length} of ${recipients.length} people. Could not send to ${failedName}.`,
            'info',
          );
          return true;
        }
        showToast(successMessage, 'success');
        return true;
      }

      const now = Date.now();
      const blinks: Blink[] = recipients.map((recipient) => ({
        id: `blink-${uid('blink')}`,
        senderLayerId: ownLayer.id,
        recipientLayerId: recipient.id,
        image: input.image,
        video: input.video,
        caption,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60_000,
      }));
      setState((prev) => (prev ? { ...prev, blinks: [...blinks, ...(prev.blinks ?? [])] } : prev));
      showToast(successMessage, 'success');
      return true;
    },
    [showToast],
  );

  const openBlink = useCallback(
    async (blinkId: string): Promise<Blink | undefined> => {
      const previous = stateRef.current;
      if (!previous) return undefined;
      const ownLayer = findActiveLayer(previous);
      if (!ownLayer) return undefined;
      if (modeKindOfLayer(ownLayer, previous.lifeModes) !== 'friends') {
        showToast('Blinks work only in Friends mode.', 'info');
        return undefined;
      }
      const blink = (previous.blinks ?? []).find((item) => item.id === blinkId);
      if (!blink) {
        showToast('This Blink is no longer available.', 'info');
        return undefined;
      }
      if (blink.expiresAt <= Date.now()) {
        showToast('This Blink has expired.', 'info');
        return undefined;
      }
      if (blink.openedAt) {
        showToast('This Blink has already been opened.', 'info');
        return undefined;
      }
      const recipientIsOwn = previous.layers.some((layer) => layer.id === blink.recipientLayerId && layer.isOwn);
      if (!recipientIsOwn) {
        showToast('This Blink is not for you.', 'info');
        return undefined;
      }

      if (useRemote()) {
        const { data, error } = await supabase.rpc('open_blink', {
          p_blink_id: blinkId,
          p_layer_id: ownLayer.id,
        });
        if (error || !data) {
          showToast(friendlyDbError(error, 'This Blink is no longer available.'), 'info');
          return undefined;
        }
        const opened = mapBlinkRow(data);
        setState((latest) =>
          latest ? { ...latest, blinks: (latest.blinks ?? []).filter((item) => item.id !== blinkId) } : latest,
        );
        return opened;
      }

      const opened: Blink = { ...blink, openedAt: Date.now() };
      setState((latest) =>
        latest ? { ...latest, blinks: (latest.blinks ?? []).filter((item) => item.id !== blinkId) } : latest,
      );
      return opened;
    },
    [showToast],
  );

  const refreshBlinks = useCallback(async () => {
    if (useRemote()) {
      await refreshFromSupabase();
    }
  }, [refreshFromSupabase]);

  const sendMessage = useCallback(
    (conversationId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const previous = stateRef.current;
      if (!previous) return;
      const actor = findActiveLayer(previous);
      const conversation = previous.conversations.find((item) => item.id === conversationId);
      if (!actor || !conversation || conversation.request) return;
      const ownerLayerId = conversation.myLayerId;
      if (ownerLayerId && ownerLayerId !== actor.id) {
        showToast('This chat belongs to another mode. Please turn on that mode first.', 'info');
        return;
      }
      if (modeKindOfLayer(actor, previous.lifeModes) === 'secret') {
        showToast('Named Chat is not available in Secret mode — use Anonymous instead.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('send_message', {
            p_conversation_id: conversationId,
            p_layer_id: actor.id,
            p_text: clean,
          });
          if (error || !data) {
            showToast(
              friendlyDbError(error, 'Message not sent — wait for the Message Request to be accepted.'),
              'info',
            );
            return;
          }
          setState((latest) => {
            if (!latest) return latest;
            return {
              ...latest,
              conversations: latest.conversations.map((item) =>
                item.id === conversationId
                  ? {
                      ...item,
                      unread: 0,
                      messages: [
                        ...item.messages.filter((message) => message.id !== String(data.id)),
                        {
                          id: String(data.id),
                          sender: 'me' as const,
                          senderLayerId: actor.id,
                          senderName: actor.name,
                          text: String(data.text ?? clean),
                          createdAt: new Date(data.created_at).getTime(),
                          status: 'pahuncha' as const,
                        },
                      ],
                    }
                  : item,
              ),
            };
          });
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const me = findActiveLayer(prev);
        const current = prev.conversations.find((item) => item.id === conversationId);
        if (!me || !current || current.request) return prev;
        return {
          ...prev,
          conversations: prev.conversations.map((item) =>
            item.id === conversationId
              ? {
                  ...item,
                  unread: 0,
                  messages: [
                    ...item.messages,
                    {
                      id: uid('m'),
                      sender: 'me' as const,
                      senderLayerId: me.id,
                      senderName: me.name,
                      text: clean,
                      createdAt: Date.now(),
                      status: prev.privacy.readReceipts ? ('dekha' as const) : ('pahuncha' as const),
                    },
                  ],
                }
              : item,
          ),
        };
      });
    },
    [showToast],
  );

  const markConversationRead = useCallback((conversationId: string) => {
    const previous = stateRef.current;
    if (!previous) return;
    const conversation = previous.conversations.find((item) => item.id === conversationId);
    if (!conversation || conversation.unread === 0) return;
    setState((latest) => {
      if (!latest) return latest;
      return {
        ...latest,
        conversations: latest.conversations.map((item) => (item.id === conversationId ? { ...item, unread: 0 } : item)),
      };
    });
    if (useRemote()) {
      const own = findActiveLayer(previous);
      if (own && (!conversation.myLayerId || conversation.myLayerId === own.id)) {
        void supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId, p_layer_id: own.id });
      }
    }
  }, []);

  const acceptRequest = useCallback(
    (conversationId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const conversation = previous.conversations.find((item) => item.id === conversationId);
      if (!conversation) return;
      const modeOwn = findActiveLayer(previous);
      if (conversation.myLayerId && modeOwn && conversation.myLayerId !== modeOwn.id) {
        showToast('This Message Request belongs to another mode. Please turn on that mode first.', 'info');
        return;
      }
      const applyLocal = () => {
        setState((latest) => {
          if (!latest) return latest;
          return {
            ...latest,
            conversations: latest.conversations.map((item) =>
              item.id === conversationId ? { ...item, request: false, unread: 0 } : item,
            ),
          };
        });
        showToast(`Message Request accepted — you can now Chat with ${conversation.title}.`, 'success');
      };

      if (useRemote()) {
        const own = modeOwn;
        if (!own) return;
        void (async () => {
          const { error } = await supabase.rpc('respond_message_request', {
            p_conversation_id: conversationId,
            p_layer_id: own.id,
            p_accept: true,
          });
          if (error) {
            showToast(friendlyDbError(error, 'Message Request could not be accepted.'), 'info');
            return;
          }
          applyLocal();
        })();
        return;
      }
      applyLocal();
    },
    [showToast],
  );

  const declineRequest = useCallback(
    (conversationId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const conversation = previous.conversations.find((item) => item.id === conversationId);
      if (!conversation) return;
      const modeOwn = findActiveLayer(previous);
      if (conversation.myLayerId && modeOwn && conversation.myLayerId !== modeOwn.id) {
        showToast('This Message Request belongs to another mode. Please turn on that mode first.', 'info');
        return;
      }
      const applyLocal = () => {
        setState((latest) => {
          if (!latest) return latest;
          return { ...latest, conversations: latest.conversations.filter((item) => item.id !== conversationId) };
        });
        showToast('Message Request declined. They will not get any message from you.', 'info');
      };

      if (useRemote()) {
        const own = modeOwn;
        if (!own) return;
        void (async () => {
          const { error } = await supabase.rpc('respond_message_request', {
            p_conversation_id: conversationId,
            p_layer_id: own.id,
            p_accept: false,
          });
          if (error) {
            showToast(friendlyDbError(error, 'Message Request could not be declined.'), 'info');
            return;
          }
          applyLocal();
        })();
        return;
      }
      applyLocal();
    },
    [showToast],
  );

  const startConversationWithLayer = useCallback(
    async (layerId: string): Promise<string | undefined> => {
      const previous = stateRef.current;
      if (!previous) return undefined;
      const layer = previous.layers.find((item) => item.id === layerId && !item.isOwn);
      if (!layer) return undefined;
      const own = findActiveLayer(previous);
      if (!own) return undefined;
      if (modeKindOfLayer(own, previous.lifeModes) === 'secret') {
        showToast('You cannot start a named Chat from Secret mode. Please turn on another mode.', 'info');
        return undefined;
      }
      const existing = previous.conversations.find(
        (item) => item.kind === 'dm' && item.layerId === layerId && item.myLayerId === own.id && !item.request,
      );
      if (existing) return existing.id;

      if (useRemote()) {
        const { data, error } = await supabase.rpc('start_chat', {
          p_from_layer_id: own.id,
          p_to_layer_id: layerId,
          p_text: null,
        });
        if (error) {
          showToast(friendlyDbError(error, 'Could not start Chat.'), 'info');
          return undefined;
        }
        const row = Array.isArray(data) ? data[0] : data;
        const conversationId = row?.conversation_id ? String(row.conversation_id) : undefined;
        if (!conversationId) {
          showToast('Could not start Chat.', 'info');
          return undefined;
        }
        const result = await refreshFromSupabase();
        const stateNow = result.state ?? stateRef.current;
        const found = stateNow?.conversations.find((item) => item.id === conversationId || (item.kind === 'dm' && item.layerId === layerId && !item.request));
        if (row?.request_status === 'pending') {
          showToast(`Message Request sent — chat will start once ${layer.name} accepts.`, 'info');
        }
        return found?.id ?? conversationId;
      }

      const id = `dm-${uid('baat')}`;
      const conversation: Conversation = {
        id,
        kind: 'dm',
        title: layer.name,
        layerId: layer.id,
        myLayerId: own.id,
        avatarGradient: layer.avatarGradient,
        request: false,
        unread: 0,
        online: false,
        lastActive: 'Just joined',
        messages: [],
      };
      setState((prev) => (prev ? { ...prev, conversations: [conversation, ...prev.conversations] } : prev));
      return id;
    },
    [refreshFromSupabase, showToast],
  );

  const createThread = useCallback(
    async (input: { title: string; body: string; tag: string }): Promise<string | undefined> => {
      const title = input.title.trim();
      const body = input.body.trim();
      if (!title || !body) {
        showToast('Please write both the question title and details.', 'info');
        return undefined;
      }
      const previous = stateRef.current;
      if (!previous) return undefined;
      const own = findActiveLayer(previous);
      if (!own) return undefined;
      if (modeKindOfLayer(own, previous.lifeModes) !== 'secret') {
        showToast('Anonymous discussions work only in Secret mode. Please turn on Secret mode first.', 'info');
        return undefined;
      }

      if (useRemote()) {
        const { data, error } = await supabase.rpc('create_anonymous_thread', {
          p_layer_id: own.id,
          p_title: title,
          p_body: body,
          p_tag: input.tag.trim() || 'General',
        });
        if (error || !data) {
          showToast(friendlyDbError(error, 'Anonymous thread could not be posted. Please try again.'), 'info');
          return undefined;
        }
        const thread = mapThreadRow(data, true);
        setState((latest) =>
          latest ? { ...latest, threads: [thread, ...latest.threads.filter((item) => item.id !== thread.id)] } : latest,
        );
        showToast('Anonymous discussion started. This alias is only for this thread.', 'success');
        return thread.id;
      }

      const pseudonym = PSEUDONYM_POOL[(previous.threads.length + hashString(title)) % PSEUDONYM_POOL.length];
      const id = `thread-${uid('gumnaam')}`;
      setState((prev) => {
        if (!prev) return prev;
        const thread: Thread = {
          id,
          alias: pseudonym.alias,
          aliasColor: pseudonym.color,
          title,
          body,
          createdAt: Date.now(),
          upvotes: 0,
          upvoted: false,
          tag: input.tag.trim() || 'General',
          replies: [],
          isOwn: true,
        };
        return { ...prev, threads: [thread, ...prev.threads] };
      });
      showToast('Anonymous discussion started. This alias is only for this thread.', 'success');
      return id;
    },
    [showToast],
  );

  const addReply = useCallback(
    (threadId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const previous = stateRef.current;
      if (!previous) return;
      const thread = previous.threads.find((item) => item.id === threadId);
      if (!thread) return;
      const own = findActiveLayer(previous);
      if (!own) return;
      if (modeKindOfLayer(own, previous.lifeModes) !== 'secret') {
        showToast('Anonymous replies work only in Secret mode. Please turn on Secret mode first.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('create_anonymous_reply', {
            p_thread_id: threadId,
            p_layer_id: own.id,
            p_body: clean,
          });
          if (error || !data) {
            showToast(friendlyDbError(error, 'Anonymous reply could not be posted. Please try again.'), 'info');
            return;
          }
          const reply = mapThreadReplyRow(data, Boolean(thread.isOwn));
          setState((latest) => {
            if (!latest) return latest;
            return {
              ...latest,
              threads: latest.threads.map((item) =>
                item.id === threadId
                  ? { ...item, replies: [...item.replies.filter((existing) => existing.id !== reply.id), reply] }
                  : item,
              ),
            };
          });
          showToast('Your Anonymous reply is posted.', 'success');
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const currentThread = prev.threads.find((item) => item.id === threadId);
        if (!currentThread) return prev;
        const pseudonym = currentThread.isOwn
          ? { alias: currentThread.alias, color: currentThread.aliasColor }
          : pseudonymForThread(currentThread.id, currentThread.alias);
        return {
          ...prev,
          threads: prev.threads.map((item) =>
            item.id === threadId
              ? {
                  ...item,
                  replies: [
                    ...item.replies,
                    {
                      id: uid('jawab'),
                      alias: pseudonym.alias,
                      aliasColor: pseudonym.color,
                      text: clean,
                      createdAt: Date.now(),
                      upvotes: 0,
                      upvoted: false,
                      isAuthor: Boolean(item.isOwn),
                    },
                  ],
                }
              : item,
          ),
        };
      });
      showToast('Your Anonymous reply is posted.', 'success');
    },
    [showToast],
  );

  const toggleThreadUpvote = useCallback(
    (threadId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const own = findActiveLayer(previous);
      if (!own || modeKindOfLayer(own, previous.lifeModes) !== 'secret') {
        showToast('Anonymous votes work only in Secret mode. Please turn on Secret mode first.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('toggle_thread_vote', { p_thread_id: threadId, p_layer_id: own.id });
          if (error) {
            showToast(friendlyDbError(error, 'Vote could not be updated.'), 'info');
            return;
          }
          const upvoted = Boolean(data);
          setState((latest) =>
            latest
              ? {
                  ...latest,
                  threads: latest.threads.map((thread) => {
                    if (thread.id !== threadId || thread.upvoted === upvoted) return thread;
                    return { ...thread, upvoted, upvotes: Math.max(0, thread.upvotes + (upvoted ? 1 : -1)) };
                  }),
                }
              : latest,
          );
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          threads: prev.threads.map((thread) =>
            thread.id === threadId
              ? { ...thread, upvoted: !thread.upvoted, upvotes: Math.max(0, thread.upvotes + (thread.upvoted ? -1 : 1)) }
              : thread,
          ),
        };
      });
    },
    [showToast],
  );

  const toggleReplyUpvote = useCallback(
    (threadId: string, replyId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const own = findActiveLayer(previous);
      if (!own || modeKindOfLayer(own, previous.lifeModes) !== 'secret') {
        showToast('Anonymous votes work only in Secret mode. Please turn on Secret mode first.', 'info');
        return;
      }

      if (useRemote()) {
        void (async () => {
          const { data, error } = await supabase.rpc('toggle_reply_vote', { p_reply_id: replyId, p_layer_id: own.id });
          if (error) {
            showToast(friendlyDbError(error, 'Vote could not be updated.'), 'info');
            return;
          }
          const upvoted = Boolean(data);
          setState((latest) =>
            latest
              ? {
                  ...latest,
                  threads: latest.threads.map((thread) =>
                    thread.id === threadId
                      ? {
                          ...thread,
                          replies: thread.replies.map((reply) => {
                            if (reply.id !== replyId || reply.upvoted === upvoted) return reply;
                            return { ...reply, upvoted, upvotes: Math.max(0, reply.upvotes + (upvoted ? 1 : -1)) };
                          }),
                        }
                      : thread,
                  ),
                }
              : latest,
          );
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          threads: prev.threads.map((thread) =>
            thread.id === threadId
              ? {
                  ...thread,
                  replies: thread.replies.map((reply) =>
                    reply.id === replyId
                      ? { ...reply, upvoted: !reply.upvoted, upvotes: Math.max(0, reply.upvotes + (reply.upvoted ? -1 : 1)) }
                      : reply,
                  ),
                }
              : thread,
          ),
        };
      });
    },
    [showToast],
  );

  const createCircle = useCallback(
    async (input: { name: string; description: string; emoji: string; gradient: string; memberIds: string[] }): Promise<string | undefined> => {
      const name = input.name.trim();
      if (!name) {
        showToast('Please enter a Circle name.', 'info');
        return undefined;
      }
      const previous = stateRef.current;
      if (!previous) return undefined;
      const ownerLayer = findActiveLayer(previous);
      if (!ownerLayer) {
        showToast('You need a Profile before creating a Circle.', 'info');
        return undefined;
      }
      if (modeKindOfLayer(ownerLayer, previous.lifeModes) !== 'friends') {
        showToast('Circles can be created only in Friends mode. Please turn on Friends mode first.', 'info');
        return undefined;
      }

      if (useRemote()) {
        const { data, error } = await supabase.rpc('create_circle', {
          p_name: name,
          p_description: input.description.trim(),
          p_emoji: input.emoji || '💜',
          p_gradient: input.gradient || GRADIENTS.violet,
          p_member_layer_ids: input.memberIds,
        });
        if (error || !data) {
          showToast(friendlyDbError(error, 'Circle could not be created. Please try again.'), 'info');
          return undefined;
        }
        const circleId = String(data.id);
        const chat = await supabase.rpc('create_circle_chat', { p_circle_id: circleId });
        if (chat.error) {
          // Circle exists even if the chat could not be created right now.
        }
        const result = await refreshFromSupabase();
        if (!result.state) {
          showToast('Circle created but could not refresh. Please reload the page.', 'info');
        }
        showToast(`“${name}” Circle created. Now only members can see it. 🤫`, 'success');
        return circleId;
      }

      const id = `circle-${uid('apna')}`;
      setState((prev) => {
        if (!prev) return prev;
        const currentOwner = findActiveLayer(prev);
        if (!currentOwner) return prev;
        const ownerMember = {
          id: currentOwner.id,
          name: currentOwner.name,
          handle: currentOwner.handle,
          initials: currentOwner.initials,
          avatarGradient: currentOwner.avatarGradient,
          role: 'owner' as const,
          isOwn: true,
        };
        const selectedMembers = prev.layers
          .filter((layer) => !layer.isOwn && input.memberIds.includes(layer.id))
          .map((layer) => ({
            id: layer.id,
            name: layer.name,
            handle: layer.handle,
            initials: layer.initials,
            avatarGradient: layer.avatarGradient,
            role: 'member' as const,
            online: false,
          }));
        const circle: Circle = {
          id,
          name,
          description: input.description.trim() || 'A private Circle for your people only.',
          emoji: input.emoji || '💜',
          gradient: input.gradient || GRADIENTS.violet,
          members: [ownerMember, ...selectedMembers],
          createdAt: Date.now(),
        };
        const conversation: Conversation = {
          id: `circle-baat-${id}`,
          kind: 'circle',
          title: name,
          circleId: id,
          myLayerId: currentOwner.id,
          emoji: circle.emoji,
          avatarGradient: circle.gradient,
          request: false,
          unread: 0,
          messages: [],
        };
        return { ...prev, circles: [circle, ...prev.circles], conversations: [conversation, ...prev.conversations] };
      });
      showToast(`“${name}” Circle created. Now only members can see it. 🤫`, 'success');
      return id;
    },
    [refreshFromSupabase, showToast],
  );

  const addCircleMembers = useCallback(
    async (circleId: string, layerIds: string[]) => {
      const previous = stateRef.current;
      if (!previous) return;

      if (useRemote()) {
        let added = 0;
        let lastError: unknown = null;
        for (const layerId of layerIds) {
          const { error } = await supabase.rpc('add_circle_member', { p_circle_id: circleId, p_layer_id: layerId });
          if (error) lastError = error;
          else added += 1;
        }
        const result = await refreshFromSupabase();
        if (added === 0) {
          showToast(friendlyDbError(lastError, 'No members were added.'), 'info');
          return;
        }
        if (!result.state) {
          showToast(`${added} people added to the Circle. 🤝`, 'success');
          return;
        }
        showToast(`${added} people added to the Circle. 🤝`, 'success');
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const circle = prev.circles.find((item) => item.id === circleId);
        if (!circle) return prev;
        const existing = new Set(circle.members.map((member) => member.id));
        const additions = prev.layers
          .filter((layer) => !layer.isOwn && layerIds.includes(layer.id) && !existing.has(layer.id))
          .map((layer) => ({
            id: layer.id,
            name: layer.name,
            handle: layer.handle,
            initials: layer.initials,
            avatarGradient: layer.avatarGradient,
            role: 'member' as const,
            online: false,
          }));
        if (additions.length === 0) return prev;
        showToast(`${additions.length} people added to the Circle. 🤝`, 'success');
        return {
          ...prev,
          circles: prev.circles.map((item) =>
            item.id === circleId ? { ...item, members: [...item.members, ...additions] } : item,
          ),
        };
      });
    },
    [refreshFromSupabase, showToast],
  );

  const updatePrivacy = useCallback(
    <K extends keyof PrivacySettings>(key: K, value: PrivacySettings[K]) => {
      setState((previous) => {
        if (!previous) return previous;
        const privacy = { ...previous.privacy, [key]: value };
        const now = Date.now();
        let consents = previous.consents;
        if (key === 'personalizedRecs') {
          consents = consents.map((consent) =>
            consent.purpose === 'Personalized recommendations' ? { ...consent, granted: Boolean(value), updatedAt: now } : consent,
          );
        }
        if (key === 'contactSync') {
          consents = consents.map((consent) =>
            consent.purpose === 'Contact sync' ? { ...consent, granted: Boolean(value), updatedAt: now } : consent,
          );
        }
        return { ...previous, privacy, consents };
      });

      if (useRemote()) {
        void (async () => {
          const { data: userData } = await supabase.auth.getUser();
          const userId = userData.user?.id;
          if (!userId) return;
          const payload: Record<string, unknown> = { [PRIVACY_COLUMNS[key]]: privacyColumnValue(key, value) };
          const { error } = await supabase.from('privacy_settings').update(payload).eq('user_id', userId);
          if (error) {
            showToast(friendlyDbError(error, 'Privacy setting could not be saved. Please try again.'), 'info');
            return;
          }
          if (key === 'personalizedRecs') {
            void supabase.rpc('set_consent', { p_purpose: 'personalized_recommendations', p_granted: Boolean(value) });
          }
          if (key === 'contactSync') {
            void supabase.rpc('set_consent', { p_purpose: 'contact_sync', p_granted: Boolean(value) });
          }
        })();
      }
    },
    [showToast],
  );

  const toggleConsent = useCallback(
    (consentId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const receipt = previous.consents.find((consent) => consent.id === consentId);
      if (!receipt) return;
      const granted = !receipt.granted;
      const now = Date.now();

      setState((prev) => {
        if (!prev) return prev;
        let privacy = prev.privacy;
        if (receipt.purpose === 'Personalized recommendations') privacy = { ...privacy, personalizedRecs: granted };
        if (receipt.purpose === 'Contact sync') privacy = { ...privacy, contactSync: granted };
        return {
          ...prev,
          privacy,
          consents: prev.consents.map((consent) =>
            consent.id === consentId ? { ...consent, granted, updatedAt: now } : consent,
          ),
        };
      });
      showToast(
        granted ? `Consent given: ${receipt.purpose}` : `Consent withdrawn: ${receipt.purpose}`,
        granted ? 'success' : 'info',
      );

      if (useRemote()) {
        void supabase
          .rpc('set_consent', {
            p_purpose: consentPurposeToDb(receipt.purpose),
            p_granted: granted,
            p_detail: receipt.detail || null,
          })
          .then(({ error }: { error: unknown }) => {
            if (error) showToast(friendlyDbError(error, 'Consent could not be saved.'), 'info');
          });
      }
    },
    [showToast],
  );

  const revokeSession = useCallback(
    (sessionId: string) => {
      const previous = stateRef.current;
      if (!previous) return;
      const target = previous.sessions.find((session) => session.id === sessionId);
      if (!target || target.current) return;

      if (useRemote()) {
        void (async () => {
          const { error } = await supabase.from('device_sessions').delete().eq('id', sessionId);
          if (error) {
            showToast(friendlyDbError(error, 'Could not remove session.'), 'info');
            return;
          }
          setState((latest) =>
            latest ? { ...latest, sessions: latest.sessions.filter((session) => session.id !== sessionId) } : latest,
          );
          showToast(`Session on ${target.device} removed.`, 'success');
        })();
        return;
      }

      setState((prev) => {
        if (!prev) return prev;
        const current = prev.sessions.find((session) => session.id === sessionId);
        if (!current || current.current) return prev;
        showToast(`Session on ${current.device} removed.`, 'success');
        return { ...prev, sessions: prev.sessions.filter((session) => session.id !== sessionId) };
      });
    },
    [showToast],
  );

  const markNotificationRead = useCallback(
    (notificationId: string) => {
      setState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((notification) =>
            notification.id === notificationId ? { ...notification, read: true } : notification,
          ),
        };
      });
      if (useRemote()) {
        void supabase.from('notifications').update({ read: true }).eq('id', notificationId);
      }
    },
    [],
  );

  const markAllNotificationsRead = useCallback(() => {
    showToast('All notifications marked as read. ✨', 'info');
    setState((prev) => {
      if (!prev) return prev;
      return { ...prev, notifications: prev.notifications.map((notification) => ({ ...notification, read: true })) };
    });
    if (useRemote()) {
      void supabase.rpc('mark_all_notifications_read');
    }
  }, [showToast]);

  /* ----------------------------- Reporting ----------------------------- */

  const openReport = useCallback((target: ReportTarget) => {
    if (!REPORT_TARGET_TYPES.includes(target.targetType)) return;
    if (!target.targetId) return;
    setReportTarget(target);
  }, []);

  const closeReport = useCallback(() => setReportTarget(null), []);

  const createReport = useCallback(
    async ({ target, reason, note = '' }: CreateReportInput): Promise<ActionResult> => {
      const cleanReason = reason.trim().slice(0, 80);
      const cleanNote = note.trim().slice(0, 1000);
      if (!REPORT_TARGET_TYPES.includes(target.targetType) || !target.targetId) {
        return { ok: false, error: 'This item cannot be reported.' };
      }
      if (!cleanReason) return { ok: false, error: 'Please choose or write a reason for the report.' };
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      const reporter = findActiveLayer(previous);
      if (!reporter) return { ok: false, error: 'Please create your Profile first.' };
      const already = (previous.reports ?? []).some(
        (item) =>
          item.reporterLayerId === reporter.id &&
          item.targetType === target.targetType &&
          item.targetId === target.targetId &&
          item.status !== 'dismissed',
      );
      if (already) {
        return { ok: false, error: 'You have already reported this content from this mode. A moderator is checking it.' };
      }

      if (useRemote()) {
        const { data, error } = await supabase
          .from('reports')
          .insert({
            reporter_layer_id: reporter.id,
            target_type: target.targetType,
            target_id: target.targetId,
            reason: cleanReason,
            note: cleanNote,
          })
          .select('*')
          .single();
        if (error || !data) {
          return { ok: false, error: friendlyDbError(error, 'Report could not be sent. Please try again.') };
        }
        const record = mapReportRow(data as Record<string, unknown>);
        setState((latest) =>
          latest
            ? {
                ...latest,
                reports: [record, ...(latest.reports ?? []).filter((item) => item.id !== record.id)],
              }
            : latest,
        );
      } else {
        const record: ReportRecord = {
          id: `report-${uid('r')}`,
          reporterLayerId: reporter.id,
          targetType: target.targetType,
          targetId: target.targetId,
          reason: cleanReason,
          note: cleanNote,
          status: 'open',
          createdAt: Date.now(),
        };
        setState((latest) => (latest ? { ...latest, reports: [record, ...(latest.reports ?? [])] } : latest));
      }
      showToast('Report sent — a Moderator and the NOVA team will review it.', 'success');
      return { ok: true };
    },
    [showToast],
  );

  const reviewReport = useCallback(
    async (reportId: string, action: ModerationAction, note = ''): Promise<ActionResult> => {
      const previous = stateRef.current;
      if (!previous) return { ok: false, error: 'Please log in first.' };
      if (!previous.account.isModerator) {
        return { ok: false, error: 'The moderation queue is only for moderators.' };
      }
      if (!useRemote()) {
        return { ok: false, error: 'The moderation queue works only on a real Account (Supabase).' };
      }
      const cleanNote = note.trim().slice(0, 500);
      const { data, error } = await supabase.rpc('review_report', {
        p_report_id: reportId,
        p_action: action,
        p_note: cleanNote,
      });
      if (error || !data) {
        return { ok: false, error: friendlyDbError(error, 'Moderation action failed. Please try again.') };
      }
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown>;
      const updated = mapReportRow(row);
      setState((latest) => {
        if (!latest) return latest;
        const reports = (latest.reports ?? []).map((item) => (item.id === updated.id ? updated : item));
        return { ...latest, reports };
      });
      if (action === 'remove') {
        await refreshFromSupabase();
        showToast('Content removed and report marked as resolved.', 'success');
      } else if (action === 'dismiss') {
        showToast('Report dismissed.', 'info');
      } else if (action === 'resolve') {
        showToast('Report marked as resolved.', 'success');
      } else {
        showToast('Report moved to reviewing.', 'info');
      }
      return { ok: true };
    },
    [refreshFromSupabase, showToast],
  );

  /* -------------------------- Password & Account ------------------------ */

  const requestPasswordReset = useCallback(async (emailInput: string): Promise<ActionResult> => {
    if (!isSupabaseConfigured) {
      return { ok: false, error: 'Supabase is not configured — password reset is not available right now.' };
    }
    const email = emailInput.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) return { ok: false, error: friendlyAuthError(error.message) };
    return { ok: true };
  }, []);

  const dismissPasswordRecovery = useCallback(() => setPasswordRecovery(false), []);

  const completePasswordReset = useCallback(
    async (newPassword: string): Promise<ActionResult> => {
      if (!isSupabaseConfigured) return { ok: false, error: 'Supabase is not configured.' };
      if (newPassword.length < 6) return { ok: false, error: 'New password must be at least 6 characters.' };
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, error: friendlyAuthError(error.message) };
      setPasswordRecovery(false);
      showToast('Password set — you can now log in with your new password. 🔐', 'success');
      return { ok: true };
    },
    [showToast],
  );

  const reauthenticate = useCallback(async (currentPassword: string): Promise<ActionResult> => {
    const current = stateRef.current;
    if (!current) return { ok: false, error: 'Please log in first.' };
    if (modeRef.current !== 'supabase' || !isSupabaseConfigured) {
      return { ok: false, error: 'Demo mode is local — you need a real Account (Supabase) to change your email or password.' };
    }
    if (!currentPassword) return { ok: false, error: 'Please enter your current password first.' };
    const email = current.account.email;
    if (!email) return { ok: false, error: 'Account email not found.' };
    const { error } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (error) return { ok: false, error: friendlyAuthError(error.message) };
    return { ok: true };
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<ActionResult> => {
      if (newPassword.length < 6) return { ok: false, error: 'New password must be at least 6 characters.' };
      if (newPassword === currentPassword) return { ok: false, error: 'New password must be different from the old one.' };
      const verified = await reauthenticate(currentPassword);
      if (!verified.ok) return verified;
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { ok: false, error: friendlyAuthError(error.message) };
      showToast('Password changed. 🔐', 'success');
      return { ok: true };
    },
    [reauthenticate, showToast],
  );

  const changeEmail = useCallback(
    async (currentPassword: string, newEmailInput: string): Promise<ActionResult> => {
      const newEmail = newEmailInput.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return { ok: false, error: 'Please enter a valid new email address.' };
      if (stateRef.current && newEmail.toLowerCase() === stateRef.current.account.email.toLowerCase()) {
        return { ok: false, error: 'This is already the email on your Account.' };
      }
      const verified = await reauthenticate(currentPassword);
      if (!verified.ok) return verified;
      const { data, error } = await supabase.auth.updateUser({ email: newEmail }, { emailRedirectTo: window.location.origin });
      if (error) return { ok: false, error: friendlyAuthError(error.message) };
      const updatedNow = data.user?.email?.toLowerCase() === newEmail.toLowerCase();
      if (updatedNow) {
        setState((latest) =>
          latest ? { ...latest, account: { ...latest.account, email: newEmail } } : latest,
        );
        showToast(`Account email updated to ${newEmail}.`, 'success');
      } else {
        showToast(`Confirmation link sent to ${newEmail} - your email will change once you open the link.`, 'success');
      }
      return { ok: true };
    },
    [reauthenticate, showToast],
  );

  /* ------------------------------ App Lock ----------------------------- */

  const lockApp = useCallback(() => {
    if (!appLockConfigRef.current?.enabled) return;
    setIsLocked(true);
  }, []);

  const unlockApp = useCallback(async (pin: string): Promise<ActionResult> => {
    const config = appLockConfigRef.current ?? readAppLockConfig();
    if (!config?.enabled) {
      setIsLocked(false);
      return { ok: true };
    }
    const valid = await verifyAppLockPin(pin, config);
    if (!valid) return { ok: false, error: 'Incorrect PIN. Please try again.' };
    setIsLocked(false);
    return { ok: true };
  }, []);

  const unlockAppWithPasskey = useCallback(async (): Promise<ActionResult> => {
    const config = appLockConfigRef.current ?? readAppLockConfig();
    if (!config?.enabled) {
      setIsLocked(false);
      return { ok: true };
    }
    if (!config.passkeyCredentialId) {
      return { ok: false, error: 'Please turn on biometric / passkey in App Lock settings first.' };
    }
    try {
      const valid = await verifyAppLockPasskey(config);
      if (!valid) return { ok: false, error: 'Passkey verification failed. Please try your PIN.' };
      setIsLocked(false);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Passkey verification failed. Please try your PIN.' };
    }
  }, []);

  const enableAppLockPasskey = useCallback(async (): Promise<ActionResult> => {
    const account = stateRef.current?.account;
    try {
      const next = await registerAppLockPasskey(
        { email: account?.email, name: account?.name },
        appLockConfigRef.current ?? readAppLockConfig(),
      );
      appLockConfigRef.current = next;
      setAppLockConfig(next);
      showToast('Biometric / Passkey unlock is on. PIN will always work as a fallback.', 'success');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Passkey setup failed.' };
    }
  }, [showToast]);

  const disableAppLockPasskey = useCallback(async (): Promise<ActionResult> => {
    const next = removeAppLockPasskey(appLockConfigRef.current ?? readAppLockConfig());
    appLockConfigRef.current = next;
    setAppLockConfig(next);
    showToast('Passkey unlock removed. Please unlock with your PIN now.', 'info');
    return { ok: true };
  }, [showToast]);

  const enableAppLock = useCallback(
    async (pin: string, options?: AppLockOptions): Promise<ActionResult> => {
      try {
        const current = appLockConfigRef.current;
        const chosen: AppLockOptions | undefined =
          options ??
          (current
            ? { lockOnSecret: current.lockOnSecret, autoLockMinutes: current.autoLockMinutes }
            : undefined);
        const next = await createAppLockConfig(pin, chosen, current);
        appLockConfigRef.current = next;
        setAppLockConfig(next);
        showToast('App Lock is on — remember your PIN. 🔒', 'success');
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'App Lock setup failed.' };
      }
    },
    [showToast],
  );

  const updateAppLockOptions = useCallback(async (options: AppLockOptions): Promise<ActionResult> => {
    try {
      const next = await saveAppLockOptions(options, appLockConfigRef.current ?? readAppLockConfig());
      appLockConfigRef.current = next;
      setAppLockConfig(next);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'App Lock settings could not be saved.' };
    }
  }, []);

  const disableAppLock = useCallback(
    async (pin: string): Promise<ActionResult> => {
      const config = appLockConfigRef.current ?? readAppLockConfig();
      if (!config?.enabled) {
        setAppLockConfig(null);
        return { ok: true };
      }
      const valid = await verifyAppLockPin(pin, config);
      if (!valid) return { ok: false, error: 'Incorrect PIN — App Lock was not turned off.' };
      clearAppLockConfig();
      appLockConfigRef.current = null;
      setAppLockConfig(null);
      setIsLocked(false);
      showToast('App Lock turned off.', 'info');
      return { ok: true };
    },
    [showToast],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      signedIn,
      backend: mode,
      activeLayer,
      activeMode,
      toast,
      showToast,
      dismissToast,
      startDemo,
      resumeSession,
      login,
      logout,
      deleteAccount,
      completeOnboarding,
      pendingSignup,
      resendVerificationEmail,
      completePendingOnboarding,
      cancelPendingSignup,
      updateLayer,
      switchMode,
      createMode,
      updateMode,
      setModePreferences,
      deactivateMode,
      deleteMode,
      crossPost,
      recordFeedSeen,
      followLayer,
      blockLayer,
      unblockLayer,
      muteLayer,
      toggleLike,
      addComment,
      toggleSave,
      createPost,
      createStory,
      markStorySeen,
      markAllStoriesSeen,
      sendBlink,
      openBlink,
      refreshBlinks,
      sendMessage,
      markConversationRead,
      acceptRequest,
      declineRequest,
      startConversationWithLayer,
      createThread,
      addReply,
      toggleThreadUpvote,
      toggleReplyUpvote,
      createCircle,
      addCircleMembers,
      updatePrivacy,
      toggleConsent,
      revokeSession,
      markNotificationRead,
      markAllNotificationsRead,
      reportTarget,
      openReport,
      closeReport,
      createReport,
      reviewReport,
      appLock: toPublicAppLock(appLockConfig),
      isLocked,
      lockApp,
      unlockApp,
      unlockAppWithPasskey,
      enableAppLock,
      updateAppLockOptions,
      disableAppLock,
      enableAppLockPasskey,
      disableAppLockPasskey,
      passwordRecovery,
      dismissPasswordRecovery,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      changeEmail,
    }),
    [
      state,
      signedIn,
      mode,
      activeLayer,
      activeMode,
      toast,
      showToast,
      dismissToast,
      startDemo,
      resumeSession,
      login,
      logout,
      deleteAccount,
      completeOnboarding,
      pendingSignup,
      resendVerificationEmail,
      completePendingOnboarding,
      cancelPendingSignup,
      updateLayer,
      switchMode,
      createMode,
      updateMode,
      setModePreferences,
      deactivateMode,
      deleteMode,
      crossPost,
      recordFeedSeen,
      followLayer,
      blockLayer,
      unblockLayer,
      muteLayer,
      toggleLike,
      addComment,
      toggleSave,
      createPost,
      createStory,
      markStorySeen,
      markAllStoriesSeen,
      sendBlink,
      openBlink,
      refreshBlinks,
      sendMessage,
      markConversationRead,
      acceptRequest,
      declineRequest,
      startConversationWithLayer,
      createThread,
      addReply,
      toggleThreadUpvote,
      toggleReplyUpvote,
      createCircle,
      addCircleMembers,
      updatePrivacy,
      toggleConsent,
      revokeSession,
      markNotificationRead,
      markAllNotificationsRead,
      reportTarget,
      openReport,
      closeReport,
      createReport,
      reviewReport,
      appLockConfig,
      isLocked,
      lockApp,
      unlockApp,
      unlockAppWithPasskey,
      enableAppLock,
      updateAppLockOptions,
      disableAppLock,
      enableAppLockPasskey,
      disableAppLockPasskey,
      passwordRecovery,
      dismissPasswordRecovery,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      changeEmail,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
