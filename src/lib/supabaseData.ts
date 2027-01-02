import type {
  AppNotification,
  Blink,
  Circle,
  CircleMember,
  ConsentReceipt,
  Conversation,
  DeviceSession,
  Layer,
  LifeMode,
  LifeModePreferences,
  LayerModeKind,
  Message,
  NovaState,
  NotificationType,
  Post,
  PostComment,
  PrivacySettings,
  ReportRecord,
  ReportSnapshot,
  ReportStatus,
  ReportTargetType,
  Story,
  Thread,
  ThreadReply,
} from '../types';
import { GRADIENTS } from './brand';
import { supabase } from './supabase';
import { pseudonymForThread, timeAgo } from './utils';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const FALLBACK_GRADIENT = GRADIENTS.violet;

const ms = (value: unknown): number => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value) {
    const parsed = new Date(value).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
};

/* -------------------------------------------------------------------------- */
/* Enum / label mappings between the UI (Hinglish) and Supabase (English)      */
/* -------------------------------------------------------------------------- */

export const PRIVACY_COLUMNS: Record<keyof PrivacySettings, string> = {
  showInKhoj: 'show_in_discover',
  readReceipts: 'read_receipts',
  onlineStatus: 'online_status',
  storyReceipts: 'story_receipts',
  personalizedRecs: 'personalized_recs',
  contactSync: 'contact_sync',
  notificationPreview: 'notification_preview',
  dmPolicy: 'dm_policy',
  commentPolicy: 'comment_policy',
};

const DM_POLICY_TO_DB: Record<string, string> = { sab: 'everyone', sathi: 'followers', koi_nahi: 'nobody' };
const COMMENT_POLICY_TO_DB: Record<string, string> = { sab: 'everyone', sathi: 'followers', band: 'nobody' };

export function privacyColumnValue<K extends keyof PrivacySettings>(key: K, value: PrivacySettings[K]) {
  if (key === 'dmPolicy') return DM_POLICY_TO_DB[String(value)] ?? 'followers';
  if (key === 'commentPolicy') return COMMENT_POLICY_TO_DB[String(value)] ?? 'followers';
  return Boolean(value);
}

export const PURPOSE_TO_LABEL: Record<string, string> = {
  personalized_recommendations: 'Personalized recommendations',
  product_analytics: 'Product analytics',
  contact_sync: 'Contact sync',
};

export const LABEL_TO_PURPOSE: Record<string, string> = {
  'Personalized recommendations': 'personalized_recommendations',
  'Product analytics': 'product_analytics',
  'Contact sync': 'contact_sync',
};

export function consentPurposeToDb(label: string) {
  return LABEL_TO_PURPOSE[label] ?? label;
}

const NOTIFICATION_TYPES: Record<string, NotificationType> = {
  like: 'dil',
  comment: 'boli',
  follow: 'sathi',
  story: 'kissa',
  discussion: 'charcha',
  privacy: 'nijta',
  blink: 'blink',
};

/* -------------------------------------------------------------------------- */
/* Row mappers                                                                 */
/* -------------------------------------------------------------------------- */

type LayerIdSource = string | Set<string> | string[];

const LEGACY_CAMPUS_INTERESTS = new Set(['Campus', 'Study Together']);
const LEGACY_CAMPUS_RE = /campus|college/i;
const LEGACY_CAMPUS_DESCRIPTION = 'College, classmates, campus events aur student networking.';
const LEGACY_CAMPUS_REPLACEMENT_DESCRIPTION = 'Your favourite things, your people and your preferences.';
const VALID_MODE_KINDS: LayerModeKind[] = ['friends', 'creator', 'secret', 'custom'];

function isOwnLayerId(source: LayerIdSource, layerId: string): boolean {
  if (typeof source === 'string') return source === layerId;
  if (source instanceof Set) return source.has(layerId);
  return source.includes(layerId);
}

function sanitizeInterests(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter((item) => !LEGACY_CAMPUS_INTERESTS.has(item));
}

function sanitizeThreadTag(value: unknown): string {
  const tag = String(value ?? 'General');
  if (tag === 'Campus Life') return 'Life';
  if (LEGACY_CAMPUS_RE.test(tag)) return 'General';
  return tag;
}

function sanitizeLayer(layer: Layer): Layer {
  const legacyCampusTagline = LEGACY_CAMPUS_RE.test(layer.tagline ?? '');
  return {
    ...layer,
    emoji: legacyCampusTagline && layer.emoji === '🎓' ? '✨' : layer.emoji,
    interests: sanitizeInterests(layer.interests),
    tagline: legacyCampusTagline
      ? layer.privacy === 'niji'
        ? 'Private Profile'
        : 'Public Profile'
      : layer.tagline,
  };
}

function sanitizeLifeMode(mode: LifeMode): LifeMode {
  const rawKind = String(mode.kind ?? '');
  const legacyCampus =
    rawKind === 'campus' || LEGACY_CAMPUS_RE.test(mode.name ?? '') || LEGACY_CAMPUS_RE.test(mode.description ?? '');
  const kind: LayerModeKind =
    rawKind === 'campus' || !VALID_MODE_KINDS.includes(rawKind as LayerModeKind)
      ? 'custom'
      : (rawKind as LayerModeKind);
  return {
    ...mode,
    kind,
    name: LEGACY_CAMPUS_RE.test(mode.name ?? '') ? 'Personal' : mode.name,
    icon: legacyCampus && mode.icon === '🎓' ? '✨' : mode.icon,
    accent: legacyCampus && mode.accent === 'sky' ? 'violet' : mode.accent,
    description:
      legacyCampus || mode.description === LEGACY_CAMPUS_DESCRIPTION
        ? LEGACY_CAMPUS_REPLACEMENT_DESCRIPTION
        : mode.description,
    preferences: {
      ...mode.preferences,
      discoveryInterests: sanitizeInterests(mode.preferences?.discoveryInterests),
    },
    isDefault: kind !== 'custom',
  };
}

export function sanitizeNovaState(state: NovaState): NovaState {
  const lifeModes = (state.lifeModes ?? []).map(sanitizeLifeMode);
  const modeByLayer = new Map(lifeModes.map((mode) => [mode.layerId, mode]));
  const layers = (state.layers ?? []).map((layer) => {
    const mode = modeByLayer.get(layer.id);
    return sanitizeLayer(mode ? { ...layer, modeKind: mode.kind, modeId: mode.id } : layer);
  });
  return {
    ...state,
    lifeModes,
    layers,
    posts: (state.posts ?? []).map((post) => ({ ...post, interests: sanitizeInterests(post.interests) })),
    blinks: Array.isArray(state.blinks) ? state.blinks : [],
    threads: (state.threads ?? []).map((thread) => ({ ...thread, tag: sanitizeThreadTag(thread.tag) })),
    consents: (state.consents ?? []).filter((consent) => consent.purpose !== 'campus_verified'),
  };
}

export function mapLayerRow(row: Row): Layer {
  const privacy = row.privacy === 'public' ? 'khula' : 'niji';
  const discoverable = Boolean(row.discoverable);
  const rawTagline = String(
    row.tagline ?? (privacy === 'niji' ? 'Private Profile' : discoverable ? 'Public Profile · Visible in Discover' : 'Public Profile'),
  );
  return sanitizeLayer({
    id: String(row.id),
    name: String(row.name ?? 'NOVA User'),
    handle: String(row.handle ?? '@nova.user'),
    bio: String(row.bio ?? ''),
    emoji: String(row.emoji ?? '✨'),
    initials: String(row.initials || (row.name ?? 'N').slice(0, 1).toUpperCase()),
    avatarGradient: String(row.avatar_gradient || FALLBACK_GRADIENT),
    coverGradient: String(row.cover_gradient || FALLBACK_GRADIENT),
    followers: Number(row.followers_count ?? 0),
    following: Number(row.following_count ?? 0),
    postsCount: Number(row.posts_count ?? 0),
    privacy,
    joinPolicy: row.join_policy === 'open' ? 'khula' : row.join_policy === 'invite' ? 'invite' : 'approval',
    discoverable,
    interests: sanitizeInterests(row.interests),
    // layers_view never exposes user_id; ownership comes from the RPC-owned is_own flag.
    isOwn: Boolean(row.is_own),
    isDefault: Boolean(row.is_default),
    tagline: rawTagline,
  });
}

export function mapLifeModeRow(row: Row): LifeMode {
  const raw = row.preferences && typeof row.preferences === 'object' ? (row.preferences as Record<string, unknown>) : {};
  const preferences: LifeModePreferences = {
    feedSort: raw.feedSort === 'latest' ? 'latest' : 'foryou',
    discovery: raw.discovery !== false,
    showFollowerCount: raw.showFollowerCount !== false,
    discoveryInterests: sanitizeInterests(raw.discoveryInterests),
  };
  return sanitizeLifeMode({
    id: String(row.id),
    layerId: String(row.layer_id),
    kind: String(row.kind ?? 'custom') as LayerModeKind,
    name: String(row.name ?? 'Mode'),
    icon: String(row.icon ?? '✨'),
    accent: String(row.accent ?? 'violet'),
    description: String(row.description ?? ''),
    deactivated: Boolean(row.deactivated),
    preferences,
    isDefault: false,
  });
}

export function mapPostRow(
  row: Row,
  ownLayers: LayerIdSource,
  liked: boolean,
  saved: boolean,
  comments: PostComment[],
): Post {
  const layerId = String(row.layer_id);
  return {
    id: String(row.id),
    layerId,
    caption: String(row.caption ?? ''),
    image: row.image_url ?? undefined,
    video: row.video_url ?? undefined,
    imageAlt: row.image_alt ?? undefined,
    gradient: row.gradient ?? undefined,
    createdAt: ms(row.created_at),
    audience: row.audience === 'circle' ? 'circle' : 'sathi',
    circleId: row.circle_id ?? undefined,
    interests: sanitizeInterests(row.interests),
    likes: Number(row.likes_count ?? 0),
    likedByMe: liked,
    comments,
    saved,
    location: row.location ?? undefined,
    isOwn: isOwnLayerId(ownLayers, layerId),
    sharedFromPostId: row.shared_from_post_id ? String(row.shared_from_post_id) : undefined,
  };
}

export function mapStoryRow(row: Row, ownLayers: LayerIdSource, seen: boolean): Story {
  const layerId = String(row.layer_id);
  return {
    id: String(row.id),
    layerId,
    image: row.image_url ?? undefined,
    video: row.video_url ?? undefined,
    gradient: row.gradient ?? undefined,
    caption: String(row.caption ?? ''),
    seen: isOwnLayerId(ownLayers, layerId) || seen,
    createdAt: ms(row.created_at),
    expiresAt: ms(row.expires_at),
    audience: row.audience === 'circle' ? 'circle' : 'sathi',
    circleId: row.circle_id ?? undefined,
  };
}

export function mapBlinkRow(row: Row): Blink {
  const mediaKind =
    row.media_kind === 'image' || row.media_kind === 'video'
      ? row.media_kind
      : row.video_url
        ? 'video'
        : row.image_url
          ? 'image'
          : undefined;
  return {
    id: String(row.id),
    senderLayerId: String(row.sender_layer_id),
    recipientLayerId: String(row.recipient_layer_id),
    image: row.image_url ? String(row.image_url) : undefined,
    video: row.video_url ? String(row.video_url) : undefined,
    mediaKind,
    caption: String(row.caption ?? ''),
    createdAt: ms(row.created_at),
    expiresAt: ms(row.expires_at),
    openedAt: row.opened_at ? ms(row.opened_at) : undefined,
  };
}

function mapPrivacyRow(row: Row | null): PrivacySettings {
  if (!row) {
    return {
      showInKhoj: true,
      readReceipts: false,
      onlineStatus: false,
      storyReceipts: false,
      personalizedRecs: false,
      contactSync: false,
      notificationPreview: false,
      dmPolicy: 'sathi',
      commentPolicy: 'sathi',
    };
  }
  const dmPolicy = (value: unknown): PrivacySettings['dmPolicy'] =>
    value === 'everyone' ? 'sab' : value === 'nobody' ? 'koi_nahi' : 'sathi';
  const commentPolicy = (value: unknown): PrivacySettings['commentPolicy'] =>
    value === 'everyone' ? 'sab' : value === 'nobody' ? 'band' : 'sathi';
  return {
    showInKhoj: Boolean(row.show_in_discover),
    readReceipts: Boolean(row.read_receipts),
    onlineStatus: Boolean(row.online_status),
    storyReceipts: Boolean(row.story_receipts),
    personalizedRecs: Boolean(row.personalized_recs),
    contactSync: Boolean(row.contact_sync),
    notificationPreview: Boolean(row.notification_preview),
    dmPolicy: dmPolicy(row.dm_policy),
    commentPolicy: commentPolicy(row.comment_policy),
  };
}

function mapConsentRow(row: Row): ConsentReceipt {
  const purpose = PURPOSE_TO_LABEL[row.purpose] ?? String(row.purpose ?? 'Consent');
  return {
    id: String(row.id),
    purpose,
    detail: String(row.detail ?? ''),
    granted: Boolean(row.granted),
    updatedAt: ms(row.updated_at),
  };
}

function mapSessionRow(row: Row): DeviceSession {
  const current = Boolean(row.current);
  return {
    id: String(row.id),
    device: String(row.device ?? 'Device'),
    browser: String(row.browser ?? ''),
    location: String(row.location ?? ''),
    lastActive: current ? 'Here now' : timeAgo(ms(row.last_active_at)),
    current,
  };
}

const REPORT_TYPES: ReportTargetType[] = ['post', 'comment', 'story', 'layer', 'thread', 'reply', 'message'];
const REPORT_STATUSES: ReportStatus[] = ['open', 'reviewing', 'resolved', 'dismissed'];

function mapReportSnapshot(value: unknown): ReportSnapshot | undefined {
  if (!value) return undefined;
  let raw: unknown = value;
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const str = (key: string) => (typeof source[key] === 'string' && source[key] ? (source[key] as string) : undefined);
  const snapshot: ReportSnapshot = {
    existing: source.existing === true,
    authorLayerId: str('authorLayerId'),
    authorHandle: str('authorHandle'),
    authorName: str('authorName'),
    text: str('text'),
    title: str('title'),
    tag: str('tag'),
    authorAlias: str('authorAlias'),
    tagline: str('tagline'),
    imageUrl: str('imageUrl'),
    videoUrl: str('videoUrl'),
    postId: str('postId'),
    threadId: str('threadId'),
    conversationId: str('conversationId'),
  };
  return Object.values(snapshot).some((item) => item !== undefined) ? snapshot : undefined;
}

export function mapReportRow(row: Row): ReportRecord {
  const targetType = REPORT_TYPES.includes(row.target_type as ReportTargetType) ? (row.target_type as ReportTargetType) : 'post';
  const status = REPORT_STATUSES.includes(row.status as ReportStatus) ? (row.status as ReportStatus) : 'open';
  return {
    id: String(row.id),
    reporterLayerId: String(row.reporter_layer_id ?? ''),
    targetType,
    targetId: String(row.target_id ?? ''),
    reason: String(row.reason ?? ''),
    note: String(row.note ?? ''),
    status,
    createdAt: ms(row.created_at),
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewedAt: row.reviewed_at ? ms(row.reviewed_at) : undefined,
    resolutionNote: typeof row.resolution_note === 'string' && row.resolution_note ? row.resolution_note : undefined,
    snapshot: mapReportSnapshot(row.target_snapshot),
  };
}

export function mapNotificationRow(row: Row): AppNotification {
  return {
    id: String(row.id),
    type: NOTIFICATION_TYPES[row.type] ?? 'nijta',
    title: String(row.title ?? 'NOVA update'),
    body: String(row.body ?? ''),
    createdAt: ms(row.created_at),
    read: Boolean(row.read),
    layerId: row.actor_layer_id ?? undefined,
    postId: row.post_id ?? undefined,
    recipientLayerId: row.recipient_layer_id ?? undefined,
  };
}

export function detectBrowser() {
  if (typeof navigator === 'undefined') return 'Browser';
  const agent = navigator.userAgent;
  if (/Edg\//.test(agent)) return 'Edge';
  if (/OPR\//.test(agent)) return 'Opera';
  if (/Chrome\//.test(agent) && !/Chromium/.test(agent)) return 'Chrome';
  if (/Firefox\//.test(agent)) return 'Firefox';
  if (/Safari\//.test(agent)) return 'Safari';
  return 'Browser';
}

function detectDevice() {
  if (typeof navigator === 'undefined') return 'This Device';
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop';
}

/* -------------------------------------------------------------------------- */
/* Hydration: Supabase rows -> NovaState                                      */
/* -------------------------------------------------------------------------- */

interface UnwrapResult<T> {
  data: T | null;
  error: { message: string } | null;
}

function unwrap<T>(label: string, result: UnwrapResult<T>): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return (result.data ?? []) as T;
}

export interface HydrateResult {
  state: NovaState | null;
  error?: string;
  needsOnboarding?: boolean;
  userId?: string;
}

export async function hydrateNovaState(): Promise<HydrateResult> {
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) return { state: null, error: 'Login required.' };
    const userId = user.id;

    const accountResult = await supabase.rpc('my_account');
    if (accountResult.error) throw new Error(`my_account: ${accountResult.error.message}`);
    const accountRows = (accountResult.data ?? []) as unknown as Row[];
    const acct = Array.isArray(accountRows) ? accountRows[0] : (accountRows as unknown as Row | undefined);
    if (!acct) return { state: null, needsOnboarding: true, userId };
    if (!acct.onboarded) return { state: null, needsOnboarding: true, userId };

    // Phase A: the signed-in user's own mode profiles scope everything else.
    const [layersRes, modesRes, followsRes, blocksRes, mutesRes] = await Promise.all([
      supabase.from('layers_view').select('*'),
      supabase.from('life_modes').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase.from('layer_follows').select('*'),
      supabase.from('layer_blocks').select('*'),
      supabase.from('layer_mutes').select('*'),
    ]);

    const layerRows = unwrap<Row[]>('layers_view', layersRes);
    const modeRows = unwrap<Row[]>('life_modes', modesRes);
    const followRows = unwrap<Row[]>('layer_follows', followsRes);
    const blockRows = unwrap<Row[]>('layer_blocks', blocksRes);
    const muteRows = unwrap<Row[]>('layer_mutes', mutesRes);

    const modeOrder: Record<string, number> = { friends: 0, creator: 1, secret: 2, custom: 3 };
    const lifeModes = modeRows
      .map(mapLifeModeRow)
      .sort((a, b) => (modeOrder[a.kind] ?? 9) - (modeOrder[b.kind] ?? 9) || a.name.localeCompare(b.name));
    const modeByLayer = new Map(lifeModes.map((mode) => [mode.layerId, mode]));

    const layers = layerRows
      .map(mapLayerRow)
      .map((layer) => {
        const mode = modeByLayer.get(layer.id);
        return mode ? { ...layer, modeKind: mode.kind, modeId: mode.id } : layer;
      })
      .sort((a, b) => Number(b.isOwn) - Number(a.isOwn) || b.followers - a.followers || a.name.localeCompare(b.name));
    const layerMap = new Map(layers.map((layer) => [layer.id, layer]));

    const ownLayers = layers.filter((layer) => layer.isOwn);
    if (ownLayers.length === 0) return { state: null, needsOnboarding: true, userId };
    const ownLayerIds = new Set(ownLayers.map((layer) => layer.id));
    const requestedActive = acct.active_layer_id ? String(acct.active_layer_id) : '';
    const activeMode =
      lifeModes.find((mode) => mode.layerId === requestedActive && !mode.deactivated && ownLayerIds.has(mode.layerId)) ??
      lifeModes.find((mode) => mode.kind === 'friends' && !mode.deactivated && ownLayerIds.has(mode.layerId)) ??
      lifeModes.find((mode) => mode.kind !== 'secret' && !mode.deactivated && ownLayerIds.has(mode.layerId)) ??
      lifeModes.find((mode) => !mode.deactivated && ownLayerIds.has(mode.layerId));
    const activeLayerId =
      activeMode?.layerId ??
      ownLayers.find((layer) => layer.modeKind !== 'secret')?.id ??
      ownLayers[0].id;

    // Phase B: everything else the signed-in user is allowed to see (RLS).
    const [
      postsRes,
      likesRes,
      savesRes,
      commentsRes,
      storiesRes,
      viewsRes,
      blinksRes,
      circlesRes,
      circleMembersRes,
      conversationsRes,
      convMembersRes,
      messagesRes,
      threadsRes,
      repliesRes,
      threadVotesRes,
      replyVotesRes,
      threadAuthorsRes,
      replyAuthorsRes,
      notificationsRes,
      privacyRes,
      consentsRes,
      sessionsRes,
      reportsRes,
    ] = await Promise.all([
      supabase.from('posts').select('*').order('created_at', { ascending: false }),
      supabase.from('post_likes').select('post_id').eq('layer_id', activeLayerId),
      supabase.from('post_saves').select('post_id').eq('layer_id', activeLayerId),
      supabase.from('post_comments').select('*').order('created_at', { ascending: true }),
      supabase.from('stories').select('*').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }),
      supabase.from('story_views').select('story_id').eq('viewer_layer_id', activeLayerId),
      supabase.from('blinks_view').select('*').order('created_at', { ascending: false }),
      supabase.from('circles').select('*').order('created_at', { ascending: false }),
      supabase.from('circle_members').select('*'),
      supabase.from('conversations').select('*').order('updated_at', { ascending: false }),
      supabase.from('conversation_members').select('*'),
      supabase.from('messages').select('*').order('created_at', { ascending: true }),
      supabase.from('threads').select('*').order('created_at', { ascending: false }),
      supabase.from('thread_replies').select('*').order('created_at', { ascending: true }),
      supabase.from('thread_votes').select('thread_id').eq('layer_id', activeLayerId),
      supabase.from('thread_reply_votes').select('reply_id').eq('layer_id', activeLayerId),
      supabase.from('thread_authors').select('thread_id').in('layer_id', [...ownLayerIds]),
      supabase.from('thread_reply_authors').select('reply_id').in('layer_id', [...ownLayerIds]),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('privacy_settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('consents').select('*').eq('user_id', userId),
      supabase.from('device_sessions').select('*').eq('user_id', userId).order('last_active_at', { ascending: false }),
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
    ]);

    const postRows = unwrap<Row[]>('posts', postsRes);
    const likeRows = unwrap<Row[]>('post_likes', likesRes);
    const saveRows = unwrap<Row[]>('post_saves', savesRes);
    const commentRows = unwrap<Row[]>('post_comments', commentsRes);
    const storyRows = unwrap<Row[]>('stories', storiesRes);
    const viewRows = unwrap<Row[]>('story_views', viewsRes);
    // blinks_view is additive: keep the app usable if the Blinks migration has
    // not been applied yet instead of failing the whole hydrate.
    const blinkRows = blinksRes.error ? [] : unwrap<Row[]>('blinks_view', blinksRes);
    const circleRows = unwrap<Row[]>('circles', circlesRes);
    const circleMemberRows = unwrap<Row[]>('circle_members', circleMembersRes);
    const conversationRows = unwrap<Row[]>('conversations', conversationsRes);
    const convMemberRows = unwrap<Row[]>('conversation_members', convMembersRes);
    const messageRows = unwrap<Row[]>('messages', messagesRes);
    const threadRows = unwrap<Row[]>('threads', threadsRes);
    const replyRows = unwrap<Row[]>('thread_replies', repliesRes);
    const threadVoteRows = unwrap<Row[]>('thread_votes', threadVotesRes);
    const replyVoteRows = unwrap<Row[]>('thread_reply_votes', replyVotesRes);
    const threadAuthorRows = unwrap<Row[]>('thread_authors', threadAuthorsRes);
    const replyAuthorRows = unwrap<Row[]>('thread_reply_authors', replyAuthorsRes);
    const notificationRows = unwrap<Row[]>('notifications', notificationsRes);
    const consentRows = unwrap<Row[]>('consents', consentsRes);
    let sessionRows = unwrap<Row[]>('device_sessions', sessionsRes);
    const reportRows = unwrap<Row[]>('reports', reportsRes);

    /* ------------------------------ Account ------------------------------ */

    const privacy = mapPrivacyRow(privacyRes.error ? null : (privacyRes.data as Row | null));

    /* ------------------------------ Layers ------------------------------- */

    const followingLayerIds = followRows
      .filter((row) => row.follower_layer_id === activeLayerId && row.status === 'accepted')
      .map((row) => String(row.followed_layer_id));
    const blockedLayerIds = blockRows.filter((row) => row.blocker_layer_id === activeLayerId).map((row) => String(row.blocked_layer_id));
    const mutedLayerIds = muteRows.filter((row) => row.muter_layer_id === activeLayerId).map((row) => String(row.muted_layer_id));

    /* ------------------------------- Posts ------------------------------- */

    const likedPostIds = new Set(likeRows.map((row) => String(row.post_id)));
    const savedPostIds = new Set(saveRows.map((row) => String(row.post_id)));
    const commentsByPost = new Map<string, PostComment[]>();
    for (const row of commentRows) {
      const postId = String(row.post_id);
      const list = commentsByPost.get(postId) ?? [];
      list.push({ id: String(row.id), layerId: String(row.layer_id), text: String(row.text ?? ''), createdAt: ms(row.created_at) });
      commentsByPost.set(postId, list);
    }
    const posts = postRows.map((row) =>
      mapPostRow(row, ownLayerIds, likedPostIds.has(String(row.id)), savedPostIds.has(String(row.id)), commentsByPost.get(String(row.id)) ?? []),
    );

    /* ------------------------------ Stories ------------------------------ */

    const viewedStoryIds = new Set(viewRows.map((row) => String(row.story_id)));
    const stories = storyRows.map((row) => mapStoryRow(row, ownLayerIds, viewedStoryIds.has(String(row.id))));

    /* ------------------------------ Blinks ------------------------------- */

    const blinks = blinkRows.map(mapBlinkRow);

    /* ------------------------------ Circles ------------------------------ */

    const circleMembersByCircle = new Map<string, Row[]>();
    for (const row of circleMemberRows) {
      const list = circleMembersByCircle.get(String(row.circle_id)) ?? [];
      list.push(row);
      circleMembersByCircle.set(String(row.circle_id), list);
    }
    const circles: Circle[] = circleRows.map((row) => {
      const memberRows = circleMembersByCircle.get(String(row.id)) ?? [];
      const members: CircleMember[] = [];
      for (const member of memberRows) {
        const layer = layerMap.get(String(member.layer_id));
        if (!layer) continue;
        members.push({
          id: layer.id,
          name: layer.name,
          handle: layer.handle,
          initials: layer.initials,
          avatarGradient: layer.avatarGradient,
          role: member.role === 'owner' ? 'owner' : 'member',
          isOwn: layer.isOwn,
          online: false,
        });
      }
      members.sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || Number(Boolean(b.isOwn)) - Number(Boolean(a.isOwn)));
      return {
        id: String(row.id),
        name: String(row.name ?? 'Circle'),
        description: String(row.description ?? ''),
        emoji: String(row.emoji ?? '💜'),
        gradient: String(row.gradient || FALLBACK_GRADIENT),
        members,
        createdAt: ms(row.created_at),
      };
    });

    /* --------------------------- Conversations --------------------------- */

    const membersByConv = new Map<string, Row[]>();
    for (const row of convMemberRows) {
      const list = membersByConv.get(String(row.conversation_id)) ?? [];
      list.push(row);
      membersByConv.set(String(row.conversation_id), list);
    }
    const messagesByConv = new Map<string, Row[]>();
    for (const row of messageRows) {
      const list = messagesByConv.get(String(row.conversation_id)) ?? [];
      list.push(row);
      messagesByConv.set(String(row.conversation_id), list);
    }

    const conversations: Conversation[] = [];
    for (const row of conversationRows) {
      const members = membersByConv.get(String(row.id)) ?? [];
      // A conversation is visible only through one of my own mode layers, and
      // each mode only sees the chats started with its own identity.
      const ownMemberships = members.filter(
        (member) => ownLayerIds.has(String(member.layer_id)) && member.request_status !== 'declined',
      );
      if (ownMemberships.length === 0) continue;
      const mine = ownMemberships.find((member) => String(member.layer_id) === activeLayerId) ?? ownMemberships[0];
      const myLayerId = String(mine.layer_id);
      const others = members.filter((member) => !ownLayerIds.has(String(member.layer_id)));
      const isDm = row.kind === 'dm';
      const other = isDm ? others[0] : undefined;
      const otherLayer = other ? layerMap.get(String(other.layer_id)) : undefined;
      const myLastRead = mine.last_read_at ? ms(mine.last_read_at) : 0;
      const otherLastRead = others.reduce((latest, member) => Math.max(latest, member.last_read_at ? ms(member.last_read_at) : 0), 0);

      const messages: Message[] = (messagesByConv.get(String(row.id)) ?? []).map((message) => {
        const isMine = message.sender_layer_id === myLayerId;
        const createdAt = ms(message.created_at);
        const sender = layerMap.get(String(message.sender_layer_id));
        return {
          id: String(message.id),
          sender: isMine ? 'me' : 'them',
          senderLayerId: String(message.sender_layer_id),
          senderName: sender?.name,
          text: String(message.text ?? ''),
          createdAt,
          status: isMine ? (privacy.readReceipts && otherLastRead >= createdAt ? 'dekha' : 'pahuncha') : undefined,
        };
      });
      const unread = messages.filter((message) => message.sender !== 'me' && message.createdAt > myLastRead).length;
      const lastMessage = messages[messages.length - 1];

      conversations.push({
        id: String(row.id),
        kind: row.kind === 'dm' ? 'dm' : row.kind === 'group' ? 'group' : 'circle',
        title: isDm ? (otherLayer?.name ?? String(row.title || 'Chat')) : String(row.title || 'Circle Chat'),
        avatarGradient: isDm ? (otherLayer?.avatarGradient ?? String(row.avatar_gradient || FALLBACK_GRADIENT)) : String(row.avatar_gradient || FALLBACK_GRADIENT),
        emoji: row.emoji ?? undefined,
        layerId: isDm && other ? String(other.layer_id) : undefined,
        circleId: row.circle_id ?? undefined,
        myLayerId,
        request: mine.request_status === 'pending',
        messages,
        unread,
        online: false,
        lastActive: lastMessage ? timeAgo(lastMessage.createdAt) : undefined,
      });
    }

    /* ------------------------------ Threads ------------------------------ */

    const votedThreadIds = new Set(threadVoteRows.map((row) => String(row.thread_id)));
    const votedReplyIds = new Set(replyVoteRows.map((row) => String(row.reply_id)));
    const myThreadIds = new Set(threadAuthorRows.map((row) => String(row.thread_id)));
    const myReplyIds = new Set(replyAuthorRows.map((row) => String(row.reply_id)));
    const repliesByThread = new Map<string, Row[]>();
    for (const row of replyRows) {
      const list = repliesByThread.get(String(row.thread_id)) ?? [];
      list.push(row);
      repliesByThread.set(String(row.thread_id), list);
    }
    const threads: Thread[] = threadRows.map((row) => {
      const threadId = String(row.id);
      const isOwn = myThreadIds.has(threadId);
      const replies: ThreadReply[] = (repliesByThread.get(threadId) ?? []).map((reply) => ({
        id: String(reply.id),
        alias: String(reply.author_alias ?? 'Anonymous'),
        aliasColor: String(reply.alias_color ?? '#A78BFA'),
        text: String(reply.body ?? ''),
        createdAt: ms(reply.created_at),
        upvotes: Number(reply.upvotes_count ?? 0),
        upvoted: votedReplyIds.has(String(reply.id)),
        isAuthor: isOwn && myReplyIds.has(String(reply.id)),
      }));
      return {
        id: threadId,
        alias: String(row.author_alias ?? 'Anonymous'),
        aliasColor: String(row.alias_color ?? '#A78BFA'),
        title: String(row.title ?? ''),
        body: String(row.body ?? ''),
        createdAt: ms(row.created_at),
        upvotes: Number(row.upvotes_count ?? 0),
        upvoted: votedThreadIds.has(threadId),
        tag: sanitizeThreadTag(row.tag),
        replies,
        isOwn,
      };
    });

    /* --------------------------- Notifications --------------------------- */

    const notifications = notificationRows.map(mapNotificationRow);
    const reports = reportRows.map(mapReportRow);

    /* ------------------------ Consents + sessions ------------------------ */

    const consentOrder = ['Personalized recommendations', 'Product analytics', 'Contact sync'];
    const consents = consentRows
      .filter((row) => row.purpose !== 'campus_verified')
      .map(mapConsentRow)
      .sort((a, b) => {
        const aIndex = consentOrder.indexOf(a.purpose);
        const bIndex = consentOrder.indexOf(b.purpose);
        return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex) || a.purpose.localeCompare(b.purpose);
      });

    if (sessionRows.length === 0) {
      const created = await supabase
        .from('device_sessions')
        .insert({ user_id: userId, device: detectDevice(), browser: detectBrowser(), location: 'India', current: true })
        .select('*')
        .single();
      if (!created.error && created.data) sessionRows = [created.data as Row];
    }
    const sessions = sessionRows.map(mapSessionRow);

    /* ------------------------------ Assemble ----------------------------- */

    const state: NovaState = {
      version: 4,
      onboarded: true,
      account: {
        name: String(acct.name ?? user.user_metadata?.name ?? 'NOVA User'),
        email: String(acct.email || user.email || ''),
        joinedAt: ms(acct.created_at),
        isModerator: Boolean(acct.is_moderator),
      },
      layers,
      lifeModes,
      activeLayerId,
      followingLayerIds,
      blockedLayerIds,
      mutedLayerIds,
      posts,
      stories,
      blinks,
      circles,
      conversations,
      threads,
      notifications,
      privacy,
      consents,
      sessions,
      reports,
      feedHistory: {},
    };

    return { state, userId };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load data from Supabase.';
    return { state: null, error: friendlyLoadError(message) };
  }
}

function friendlyLoadError(message: string) {
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(message)) {
    return 'Could not connect to Supabase. Check your internet and try again.';
  }
  if (/permission denied for table|not found|PGRST205|does not exist|life_modes|layers_view|schema cache/i.test(message)) {
    return 'Supabase tables are not ready yet. Apply the migrations (supabase/migrations, especially Life Modes) and try again.';
  }
  return message;
}

/* -------------------------------------------------------------------------- */
/* Error text helpers                                                          */
/* -------------------------------------------------------------------------- */

export function friendlyDbError(error: unknown, fallback: string) {
  const err = error as { message?: string; code?: string } | null;
  if (!err) return fallback;
  const message = err.message ?? '';
  if (!message) return fallback;
  if (err.code === '23505' || /duplicate key|unique constraint/i.test(message)) {
    return 'This handle or item is already taken. Try something else.';
  }
  if (err.code === '23514' || err.code === '23502') return fallback;
  if (/row-level security|permission denied|violates row-level|JWT|not authenticated/i.test(message)) {
    return fallback;
  }
  if (/blinks_view|send_blink|open_blink/i.test(message)) {
    return 'Blinks are not ready yet. Apply the latest Supabase migration and try again.';
  }
  const rpcHinglish: Array<[RegExp, string]> = [
    [/Login zaroori hai/i, 'Please log in.'],
    [/Pehle apna email verify karo/i, 'Please verify your email first, then complete your Profile.'],
    [/Pehle onboarding complete karo/i, 'Please complete onboarding first.'],
    [/Apna naam likho/i, 'Enter your name (1-80 characters).'],
    [/Profile ka naam likho/i, 'Enter a Profile name (1-60 characters).'],
    [/Mode ka naam/i, 'Keep the mode name 1-32 characters long.'],
    [/Mode description/i, 'Keep the mode description under 160 characters.'],
    [/Circle banane ke liye pehle apna Profile banao/i, 'Create your Profile first to make a Circle.'],
    [/Pehle apna Profile banao/i, 'Create your Profile first.'],
    [/Circle ka naam likho/i, 'Enter a Circle name (1-60 characters).'],
    [/Circle description/i, 'Keep the Circle description under 240 characters.'],
    [/Circles sirf Friends mode/i, 'Circles can only be made in Friends mode.'],
    [/Ek Circle mein maximum 50 members/i, 'A Circle can have up to 50 members.'],
    [/Sirf Circle ka owner naye members/i, 'Only the Circle owner can add new members.'],
    [/Circle owner ko remove nahi/i, 'The Circle owner cannot be removed.'],
    [/Sirf apne aap ko ya/i, 'You can only remove yourself, or remove a member as the owner.'],
    [/Is Profile ko Circle mein add nahi/i, 'This Profile cannot be added to the Circle.'],
    [/Ye Circle mili nahi/i, 'Circle not found.'],
    [/Ye Circle aapki nahi hai/i, 'This Circle is not yours.'],
    [/Handle sirf letters/i, 'Handle can only use letters, numbers, dot and underscore (2-30 characters).'],
    [/Ye handle already liya|handle already liya/i, 'This handle is already taken. Try another handle.'],
    [/Profile privacy private ya public/i, 'Profile privacy must be private or public.'],
    [/Bio 240 characters/i, 'Keep your bio under 240 characters.'],
    [/Caption 2200 characters/i, 'Keep the caption under 2200 characters.'],
    [/Story caption 500 characters/i, 'Keep the Story caption under 500 characters.'],
    [/12 se zyada Interests select/i, 'You can select up to 12 Interests.'],
    [/10 se zyada Interests add/i, 'You can add up to 10 Interests.'],
    [/Join policy open, approval ya invite/i, 'Join policy must be open, approval or invite.'],
    [/Maximum 8 custom modes/i, 'You can make up to 8 custom modes.'],
    [/Apni hi Profile ko follow nahi/i, 'You cannot follow your own Profile.'],
    [/Ye Profile mili nahi|Ye Profile available nahi|Ye Layer available nahi/i, 'This Profile is not available.'],
    [/Ye Profile sirf invite se follow/i, 'This Profile can only be followed by invite.'],
    [/Follow request/i, 'Follow request was not found.'],
    [/Follow apne active mode/i, 'You can only follow from your active mode.'],
    [/Unfollow apne active mode/i, 'You can only unfollow from your active mode.'],
    [/Khud ko message nahi/i, 'You cannot message yourself.'],
    [/Is Profile ko message nahi/i, 'You cannot message this Profile.'],
    [/Is Profile ne Message Request accept nahi/i, 'This Profile has not accepted the Message Request.'],
    [/Is Profile ne messages band/i, 'This Profile has turned off messages.'],
    [/Message Request already bheji/i, 'A Message Request is already sent. Wait for a reply.'],
    [/Message Request pehle accept karo/i, 'Accept the Message Request first.'],
    [/Message Request nahi mili|Ye Message Request/i, 'Message Request was not found.'],
    [/Is Chat mein message nahi bhej sakte/i, 'You cannot send messages in this Chat. Wait for the Message Request to be accepted.'],
    [/Message 1-4000 characters/i, 'Message must be 1-4000 characters.'],
    [/Message 4000 characters/i, 'Keep the message under 4000 characters.'],
    [/Post ki audience followers ya circle/i, 'Post audience must be followers or circle.'],
    [/Story ki audience followers ya circle/i, 'Story audience must be followers or circle.'],
    [/Secret mode mein named Post nahi banti/i, 'Named Posts are not available in Secret mode — use an Anonymous thread instead.'],
    [/Secret mode mein named Story nahi banti/i, 'Named Stories are not available in Secret mode.'],
    [/Secret mode ki content share nahi/i, 'Secret mode content cannot be shared.'],
    [/Secret mode par named Post share nahi/i, 'Named Posts cannot be shared to Secret mode.'],
    [/Secret mode mein hi/i, 'This is only available in Secret mode.'],
    [/Circle audience sirf Friends mode/i, 'Circle audience is only available in Friends mode.'],
    [/Is Circle mein Post karne ke liye pehle us Circle ka member bano/i, 'Join the Circle before posting in it.'],
    [/Is Circle mein Story daalne ke liye pehle us Circle ka member bano/i, 'Join the Circle before adding a Story in it.'],
    [/Post mein kuch content toh daalo/i, 'Add some content to your Post.'],
    [/Story mein kuch content toh daalo/i, 'Add some content to your Story.'],
    [/Post apne active mode se hi publish/i, 'Publish Posts from your active mode only.'],
    [/Story apne active mode se hi publish/i, 'Publish Stories from your active mode only.'],
    [/Ye Post is mode par pehle se shared/i, 'This Post is already shared in this mode.'],
    [/Ye Post mili nahi|Ye Post aapke liye available nahi/i, 'This Post is not available.'],
    [/Ye Story aapke liye available nahi/i, 'This Story is not available.'],
    [/Ye thread lock ho chuka/i, 'This thread is locked. New replies are not allowed.'],
    [/Ye thread mila nahi/i, 'Thread not found.'],
    [/Thread ka title/i, 'Keep the thread title between 3 and 140 characters.'],
    [/Thread 4000 characters/i, 'Keep the thread under 4000 characters.'],
    [/Tag 30 characters/i, 'Keep the tag under 30 characters.'],
    [/Reply 1-2000 characters/i, 'Reply must be 1-2000 characters.'],
    [/Ye reply mila nahi/i, 'Reply not found.'],
    [/Sirf moderator reports review/i, 'Only moderators can review reports.'],
    [/Moderation action sahi nahi/i, 'Invalid moderation action.'],
    [/Report mili nahi/i, 'Report not found.'],
    [/Profile ko queue se remove nahi/i, 'Cannot remove this Profile from the queue — resolve or dismiss it instead.'],
    [/Cross-mode share ke liye confirmation/i, 'Please confirm before sharing across modes.'],
    [/Sirf apni Post share/i, 'You can only share your own Post.'],
    [/Circle-only Post doosre mode/i, 'Circle-only Posts cannot be shared to another mode.'],
    [/Source aur target mode alag/i, 'Source and target modes must be different.'],
    [/Target mode aapka nahi|Ye mode aapka nahi/i, 'This mode is not yours.'],
    [/mode deactivate ho chuka/i, 'This mode is deactivated.'],
    [/Default modes/i, 'Default modes cannot be deactivated or deleted.'],
    [/bharosemand/i, 'This action is only for trusted members.'],
    [/apne active mode se hi/i, 'Use your active mode for this action.'],
  ];
  for (const [pattern, translated] of rpcHinglish) {
    if (pattern.test(message)) return translated;
  }
  // Our RPCs raise short Hinglish exception messages meant for the user.
  if (/[A-Za-z]/.test(message) && message.length <= 180 && !/^(ERROR|PGRST|PostgREST|Failed|TypeError)/i.test(message)) {
    if (/\b(?:hai|karo|nahi|nahin|pehle|zaroori|likho|banao|mili|apne|aapka|aapki|sakte|sakti|chuka|chuki|mein|aur|honi|hona|hoon|raha|rahi|wala|wali|bharosemand)\b/i.test(message)) {
      return fallback;
    }
    return message;
  }
  return fallback;
}

export function friendlyAuthError(message: string | undefined) {
  const text = message ?? '';
  if (/invalid login credentials/i.test(text)) return 'Email or password is wrong. Please check again.';
  if (/email not confirmed/i.test(text)) return 'Please verify your email first, then log in.';
  if (/user already registered|already been registered/i.test(text)) return 'This email is already registered — tap “Login”.';
  if (/password should be at least|password.*6/i.test(text)) return 'Keep your password at least 6 characters long.';
  if (/unable to validate email|invalid email|email address .* is invalid/i.test(text)) {
    return 'Enter a valid email address — like aarav@example.com.';
  }
  if (/rate limit|too many/i.test(text)) return 'Too many tries. Please try again in a little while.';
  if (/error sending|smtp|email address not authorized/i.test(text)) {
    return 'Could not send the verification email. Check Supabase SMTP settings or try again later.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return 'Could not connect to Supabase. Check your internet.';
  return text || 'Something went wrong. Please try again.';
}

/* -------------------------------------------------------------------------- */
/* Conversation fallback (used right after start_chat if refresh lags)         */
/* -------------------------------------------------------------------------- */

export function mapThreadReplyRow(row: Row, isOwnThread: boolean): ThreadReply {
  return {
    id: String(row.id),
    alias: String(row.author_alias ?? 'Anonymous'),
    aliasColor: String(row.alias_color ?? '#A78BFA'),
    text: String(row.body ?? ''),
    createdAt: ms(row.created_at),
    upvotes: Number(row.upvotes_count ?? 0),
    upvoted: false,
    isAuthor: isOwnThread,
  };
}

export function mapThreadRow(row: Row, ownThread: boolean): Thread {
  return {
    id: String(row.id),
    alias: String(row.author_alias ?? 'Anonymous'),
    aliasColor: String(row.alias_color ?? '#A78BFA'),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    createdAt: ms(row.created_at),
    upvotes: Number(row.upvotes_count ?? 0),
    upvoted: false,
    tag: sanitizeThreadTag(row.tag),
    replies: [],
    isOwn: ownThread,
  };
}

/** Local alias for a reply in demo mode (kept for parity with AppContext). */
export function replyPseudonym(threadId: string, threadAlias: string) {
  return pseudonymForThread(threadId, threadAlias);
}
