export type LayerPrivacy = 'niji' | 'khula';
export type JoinPolicy = 'khula' | 'approval' | 'invite';
export type AudienceType = 'sathi' | 'circle';
export type LayerModeKind = 'friends' | 'creator' | 'secret' | 'custom';

export interface LifeModePreferences {
  feedSort?: 'foryou' | 'latest';
  discovery?: boolean;
  showFollowerCount?: boolean;
  discoveryInterests?: string[];
}

export interface LifeMode {
  id: string;
  layerId: string;
  kind: LayerModeKind;
  name: string;
  icon: string;
  accent: string;
  description: string;
  deactivated: boolean;
  preferences: LifeModePreferences;
  isDefault?: boolean;
}

export interface Layer {
  id: string;
  name: string;
  handle: string;
  bio: string;
  emoji: string;
  initials: string;
  avatarGradient: string;
  coverGradient: string;
  followers: number;
  following: number;
  postsCount: number;
  privacy: LayerPrivacy;
  joinPolicy: JoinPolicy;
  discoverable: boolean;
  interests: string[];
  isOwn: boolean;
  isDefault?: boolean;
  tagline?: string;
  modeKind?: LayerModeKind;
  modeId?: string;
}

export interface PostComment {
  id: string;
  layerId: string;
  text: string;
  createdAt: number;
}

export interface Post {
  id: string;
  layerId: string;
  caption: string;
  image?: string;
  video?: string;
  imageAlt?: string;
  gradient?: string;
  createdAt: number;
  audience: AudienceType;
  circleId?: string;
  interests: string[];
  likes: number;
  likedByMe: boolean;
  comments: PostComment[];
  saved: boolean;
  location?: string;
  isOwn?: boolean;
  sharedFromPostId?: string;
}

export interface Story {
  id: string;
  layerId: string;
  image?: string;
  video?: string;
  gradient?: string;
  caption: string;
  seen: boolean;
  createdAt: number;
  expiresAt: number;
  audience: 'sathi' | 'circle';
  circleId?: string;
}

export interface Blink {
  id: string;
  senderLayerId: string;
  recipientLayerId: string;
  image?: string;
  video?: string;
  /** Safe media type for unopened recipients (blinks_view hides the URL). */
  mediaKind?: 'image' | 'video';
  caption: string;
  createdAt: number;
  expiresAt: number;
  openedAt?: number;
}

export interface CircleMember {
  id: string;
  name: string;
  handle: string;
  initials: string;
  avatarGradient: string;
  role: 'owner' | 'member';
  isOwn?: boolean;
  online?: boolean;
}

export interface Circle {
  id: string;
  name: string;
  description: string;
  emoji: string;
  gradient: string;
  members: CircleMember[];
  createdAt: number;
}

export interface Message {
  id: string;
  sender: 'me' | 'them';
  senderLayerId?: string;
  senderName?: string;
  text: string;
  createdAt: number;
  status?: 'gaya' | 'pahuncha' | 'dekha';
}

export interface Conversation {
  id: string;
  kind: 'dm' | 'group' | 'circle';
  title: string;
  avatarGradient: string;
  emoji?: string;
  layerId?: string;
  circleId?: string;
  /** Which own mode/profile identity this conversation belongs to. */
  myLayerId?: string;
  request: boolean;
  messages: Message[];
  unread: number;
  online?: boolean;
  lastActive?: string;
}

export interface ThreadReply {
  id: string;
  alias: string;
  aliasColor: string;
  text: string;
  createdAt: number;
  upvotes: number;
  upvoted: boolean;
  isAuthor?: boolean;
}

export interface Thread {
  id: string;
  alias: string;
  aliasColor: string;
  title: string;
  body: string;
  createdAt: number;
  upvotes: number;
  upvoted: boolean;
  tag: string;
  replies: ThreadReply[];
  isOwn?: boolean;
}

export type NotificationType = 'dil' | 'boli' | 'sathi' | 'kissa' | 'charcha' | 'nijta' | 'blink';

export type ReportTargetType = 'post' | 'comment' | 'story' | 'layer' | 'thread' | 'reply' | 'message';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export interface ReportTarget {
  targetType: ReportTargetType;
  targetId: string;
  /** Human-readable label shown inside the report modal (never stored in DB). */
  label?: string;
}

export type ModerationAction = 'reviewing' | 'resolve' | 'dismiss' | 'remove';

export interface ReportSnapshot {
  existing?: boolean;
  authorLayerId?: string;
  authorHandle?: string;
  authorName?: string;
  text?: string;
  title?: string;
  tag?: string;
  authorAlias?: string;
  tagline?: string;
  imageUrl?: string;
  videoUrl?: string;
  postId?: string;
  threadId?: string;
  conversationId?: string;
}

export interface ReportRecord {
  id: string;
  reporterLayerId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  note: string;
  status: ReportStatus;
  createdAt: number;
  reviewedBy?: string;
  reviewedAt?: number;
  resolutionNote?: string;
  snapshot?: ReportSnapshot;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  layerId?: string;
  postId?: string;
  recipientLayerId?: string;
}

export interface PrivacySettings {
  showInKhoj: boolean;
  readReceipts: boolean;
  onlineStatus: boolean;
  storyReceipts: boolean;
  personalizedRecs: boolean;
  contactSync: boolean;
  notificationPreview: boolean;
  dmPolicy: 'sab' | 'sathi' | 'koi_nahi';
  commentPolicy: 'sab' | 'sathi' | 'band';
}

export interface ConsentReceipt {
  id: string;
  purpose: string;
  detail: string;
  granted: boolean;
  updatedAt: number;
}

export interface DeviceSession {
  id: string;
  device: string;
  browser: string;
  location: string;
  lastActive: string;
  current: boolean;
}

export interface AppLockOptions {
  lockOnSecret?: boolean;
  autoLockMinutes?: number;
}

export interface AppLockConfig {
  version: number;
  enabled: boolean;
  salt: string;
  pinHash: string;
  iterations: number;
  lockOnSecret: boolean;
  autoLockMinutes: number;
  /** WebAuthn credential id (base64url) when biometric / passkey unlock is on. */
  passkeyCredentialId?: string;
}

export interface Account {
  name: string;
  email: string;
  joinedAt: number;
  /** True when the account was granted the moderator role (Supabase only). */
  isModerator?: boolean;
}

export interface NovaState {
  version: number;
  onboarded: boolean;
  account: Account;
  layers: Layer[];
  lifeModes: LifeMode[];
  activeLayerId: string;
  followingLayerIds: string[];
  blockedLayerIds: string[];
  mutedLayerIds: string[];
  posts: Post[];
  stories: Story[];
  blinks: Blink[];
  circles: Circle[];
  conversations: Conversation[];
  threads: Thread[];
  notifications: AppNotification[];
  privacy: PrivacySettings;
  consents: ConsentReceipt[];
  sessions: DeviceSession[];
  /** Local record of reports submitted from this browser (Supabase keeps the server copy in remote mode). */
  reports?: ReportRecord[];
  /** Local per-mode feed history (post ids already seen), separate for each mode. */
  feedHistory?: Record<string, string[]>;
}

export interface OnboardingInput {
  name: string;
  email: string;
  handle: string;
  bio: string;
  privacy: LayerPrivacy;
  interests: string[];
  /** Profile display name (optional; defaults to first name). */
  layerName?: string;
  /** Required for real Supabase signup; ignored in local demo mode. */
  password?: string;
}
