-- ============================================================================
-- NOVA - 20261222000001_nova_tables.sql
-- Core tables + indexes for the NOVA MVP backend (PostgreSQL 15+ / Supabase).
--
-- Naming: every table, column and index uses common social-media English
-- names (layers = one Profile per account, posts, stories, circles, chats,
-- threads...). Anonymous discussions are standalone (no Communities).
-- Hinglish appears only in user-facing RPC error messages (see migration 2).
--
-- NOTE: validated on PGlite (PostgreSQL 19 WASM) with a Supabase auth stub
-- using supabase/tests/smoke.test.mjs, but NOT yet applied to a live Supabase
-- project. Run order: 000001 tables -> 000002 functions -> 000003 RLS -> seed.
-- gen_random_uuid() is built-in since PostgreSQL 13 (no extension needed).
-- ============================================================================

-- 1. ACCOUNT / PROFILE -------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  email text not null default '',
  college text not null default '' check (char_length(college) <= 120),
  campus_verified boolean not null default false,
  active_layer_id uuid,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.privacy_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  show_in_discover boolean not null default true,
  read_receipts boolean not null default false,
  online_status boolean not null default false,
  story_receipts boolean not null default false,
  personalized_recs boolean not null default false,
  contact_sync boolean not null default false,
  notification_preview boolean not null default false,
  dm_policy text not null default 'followers' check (dm_policy in ('everyone', 'followers', 'nobody')),
  comment_policy text not null default 'followers' check (comment_policy in ('everyone', 'followers', 'nobody')),
  updated_at timestamptz not null default now()
);

create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (char_length(purpose) between 1 and 80),
  detail text not null default '' check (char_length(detail) <= 400),
  granted boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, purpose)
);

create table if not exists public.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null,
  granted boolean not null,
  changed_at timestamptz not null default now()
);
create index if not exists consent_events_user_idx on public.consent_events (user_id, changed_at desc);

create table if not exists public.device_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device text not null check (char_length(device) <= 80),
  browser text not null default '' check (char_length(browser) <= 80),
  location text not null default '' check (char_length(location) <= 80),
  current boolean not null default false,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists device_sessions_user_idx on public.device_sessions (user_id, last_active_at desc);

-- 2. PROFILE (internal table name: layers) - one per Account ------------------
-- Each Account has exactly one Profile. The unique index on user_id enforces
-- "one Profile per Account" at the database level.

create table if not exists public.layers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  handle text not null check (handle ~ '^@[a-z0-9._]{2,30}$'),
  bio text not null default '' check (char_length(bio) <= 240),
  emoji text not null default '✨',
  initials text not null default '',
  avatar_gradient text not null default 'from-violet-500 via-fuchsia-500 to-pink-500',
  cover_gradient text not null default 'from-violet-500 via-fuchsia-500 to-pink-500',
  privacy text not null default 'private' check (privacy in ('private', 'public')),
  join_policy text not null default 'approval' check (join_policy in ('open', 'approval', 'invite')),
  discoverable boolean not null default false,
  interests text[] not null default '{}',
  verified_campus boolean not null default false,
  is_default boolean not null default false,
  tagline text check (char_length(tagline) <= 120),
  followers_count integer not null default 0 check (followers_count >= 0),
  following_count integer not null default 0 check (following_count >= 0),
  posts_count integer not null default 0 check (posts_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint layers_private_policy check (privacy = 'public' or (join_policy = 'approval' and discoverable = false)),
  constraint layers_interests_limit check (cardinality(interests) <= 12)
);
create unique index if not exists layers_handle_lower_idx on public.layers (lower(handle));
create unique index if not exists layers_user_id_key on public.layers (user_id);
create index if not exists layers_discover_idx on public.layers (privacy, discoverable);
create index if not exists layers_interests_gin on public.layers using gin (interests);

-- 3. FOLLOWS / BLOCKS / MUTES -------------------------------------------------

create table if not exists public.layer_follows (
  follower_layer_id uuid not null references public.layers(id) on delete cascade,
  followed_layer_id uuid not null references public.layers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (follower_layer_id, followed_layer_id),
  constraint layer_follows_not_self check (follower_layer_id <> followed_layer_id)
);
create index if not exists layer_follows_followed_idx on public.layer_follows (followed_layer_id, status);

create table if not exists public.layer_blocks (
  blocker_layer_id uuid not null references public.layers(id) on delete cascade,
  blocked_layer_id uuid not null references public.layers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_layer_id, blocked_layer_id),
  constraint layer_blocks_not_self check (blocker_layer_id <> blocked_layer_id)
);

create table if not exists public.layer_mutes (
  muter_layer_id uuid not null references public.layers(id) on delete cascade,
  muted_layer_id uuid not null references public.layers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_layer_id, muted_layer_id),
  constraint layer_mutes_not_self check (muter_layer_id <> muted_layer_id)
);

-- 4. CIRCLES (private friend groups) -----------------------------------------

create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '' check (char_length(description) <= 240),
  emoji text not null default '💜',
  gradient text not null default 'from-violet-500 via-fuchsia-500 to-pink-500',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists circles_owner_idx on public.circles (owner_id);

create table if not exists public.circle_members (
  circle_id uuid not null references public.circles(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, layer_id)
);
create index if not exists circle_members_layer_idx on public.circle_members (layer_id);

-- 5. REFERENCE DATA (Interests) ------------------------------------------------

create table if not exists public.interests (
  name text primary key,
  emoji text not null default '✨',
  sort_order integer not null default 0
);

-- 6. POSTS / LIKES / COMMENTS / SAVES ----------------------------------------

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  layer_id uuid not null references public.layers(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 2200),
  image_url text,
  video_url text,
  image_alt text check (char_length(image_alt) <= 300),
  gradient text,
  audience text not null default 'followers' check (audience in ('followers', 'circle')),
  circle_id uuid references public.circles(id) on delete cascade,
  location text check (char_length(location) <= 80),
  interests text[] not null default '{}',
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_audience_target check (
    (audience = 'followers' and circle_id is null)
    or (audience = 'circle' and circle_id is not null)
  ),
  constraint posts_has_content check (
    image_url is not null or video_url is not null or gradient is not null or char_length(caption) > 0
  ),
  constraint posts_interests_limit check (cardinality(interests) <= 10)
);
create index if not exists posts_layer_created_idx on public.posts (layer_id, created_at desc);
create index if not exists posts_circle_idx on public.posts (circle_id, created_at desc) where circle_id is not null;
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_interests_gin on public.posts using gin (interests);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, layer_id)
);
create index if not exists post_likes_layer_idx on public.post_likes (layer_id);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);
create index if not exists post_comments_layer_idx on public.post_comments (layer_id);

create table if not exists public.post_saves (
  post_id uuid not null references public.posts(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, layer_id)
);
create index if not exists post_saves_layer_idx on public.post_saves (layer_id, created_at desc);

-- 7. STORIES (24h ephemeral) -------------------------------------------------

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  layer_id uuid not null references public.layers(id) on delete cascade,
  image_url text,
  video_url text,
  gradient text,
  caption text not null default '' check (char_length(caption) <= 500),
  audience text not null default 'followers' check (audience in ('followers', 'circle')),
  circle_id uuid references public.circles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint stories_audience_target check (
    (audience = 'followers' and circle_id is null)
    or (audience = 'circle' and circle_id is not null)
  ),
  constraint stories_has_media check (
    image_url is not null or video_url is not null or gradient is not null or char_length(caption) > 0
  ),
  constraint stories_ttl check (expires_at > created_at and expires_at <= created_at + interval '24 hours')
);
create index if not exists stories_layer_expiry_idx on public.stories (layer_id, expires_at desc);
create index if not exists stories_expiry_idx on public.stories (expires_at);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_layer_id uuid not null references public.layers(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (story_id, viewer_layer_id)
);

-- 8. CHAT / MESSAGES ----------------------------------------------------------

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'dm' check (kind in ('dm', 'group', 'circle')),
  title text not null default '' check (char_length(title) <= 80),
  avatar_gradient text not null default 'from-violet-500 via-fuchsia-500 to-pink-500',
  emoji text,
  circle_id uuid references public.circles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_circle_idx on public.conversations (circle_id) where circle_id is not null;

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  request_status text not null default 'accepted' check (request_status in ('pending', 'accepted', 'declined')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, layer_id)
);
create index if not exists conversation_members_layer_idx on public.conversation_members (layer_id, request_status);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_layer_id uuid not null references public.layers(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create index if not exists messages_sender_idx on public.messages (sender_layer_id);

-- 9. ANONYMOUS DISCUSSIONS (standalone, public to signed-in users) -----------

create table if not exists public.alias_pool (
  alias text primary key check (char_length(alias) between 2 and 40),
  alias_color text not null default '#A78BFA' check (alias_color ~ '^#[0-9A-Fa-f]{6}$')
);

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  author_alias text not null,
  alias_color text not null default '#A78BFA',
  title text not null check (char_length(title) between 3 and 140),
  body text not null default '' check (char_length(body) <= 4000),
  tag text not null default 'General' check (char_length(tag) <= 30),
  upvotes_count integer not null default 0 check (upvotes_count >= 0),
  replies_count integer not null default 0 check (replies_count >= 0),
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists threads_created_idx on public.threads (created_at desc);
create index if not exists threads_trending_idx on public.threads (upvotes_count desc, created_at desc);

-- Private mapping: who wrote which anonymous thread. Never exposed via RLS.
create table if not exists public.thread_authors (
  thread_id uuid primary key references public.threads(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists thread_authors_layer_idx on public.thread_authors (layer_id);

create table if not exists public.thread_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  author_alias text not null,
  alias_color text not null default '#A78BFA',
  body text not null check (char_length(body) between 1 and 2000),
  upvotes_count integer not null default 0 check (upvotes_count >= 0),
  created_at timestamptz not null default now()
);
create index if not exists thread_replies_thread_idx on public.thread_replies (thread_id, created_at);

create table if not exists public.thread_reply_authors (
  reply_id uuid primary key references public.thread_replies(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade
);
create index if not exists thread_reply_authors_layer_idx on public.thread_reply_authors (layer_id);

create table if not exists public.thread_votes (
  thread_id uuid not null references public.threads(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  value smallint not null default 1 check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (thread_id, layer_id)
);
create index if not exists thread_votes_layer_idx on public.thread_votes (layer_id);

create table if not exists public.thread_reply_votes (
  reply_id uuid not null references public.thread_replies(id) on delete cascade,
  layer_id uuid not null references public.layers(id) on delete cascade,
  value smallint not null default 1 check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (reply_id, layer_id)
);
create index if not exists thread_reply_votes_layer_idx on public.thread_reply_votes (layer_id);

-- 10. NOTIFICATIONS / REPORTS -------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_layer_id uuid references public.layers(id) on delete set null,
  type text not null check (type in ('like', 'comment', 'follow', 'story', 'discussion', 'privacy')),
  title text not null check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 400),
  post_id uuid references public.posts(id) on delete cascade,
  thread_id uuid references public.threads(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, read, created_at desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_layer_id uuid not null references public.layers(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'story', 'layer', 'thread', 'reply', 'message')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 80),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reports_status_idx on public.reports (status, created_at);
create index if not exists reports_reporter_idx on public.reports (reporter_layer_id);

-- 11. DEFERRED FOREIGN KEY: profiles.active_layer_id -> layers.id ------------

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_active_layer_fk'
  ) then
    alter table public.profiles
      add constraint profiles_active_layer_fk
      foreign key (active_layer_id) references public.layers(id) on delete set null;
  end if;
end $$;
