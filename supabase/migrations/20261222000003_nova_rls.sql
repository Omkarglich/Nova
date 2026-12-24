-- ============================================================================
-- NOVA - 20261222000003_nova_rls.sql
-- Row Level Security policies + least-privilege table/column grants.
--
-- Model: every authenticated user has exactly one Profile (layers.user_id =
-- auth.uid(), enforced by a unique index). They can only touch rows tied to
-- that Profile. Privacy-sensitive tables are owner-only or read-only for
-- clients; writes go through the RPCs in migration 2.
-- Anonymous threads are standalone: readable by any signed-in user.
-- anon gets nothing (NOVA requires login).
--
-- NOTE: validated on PGlite (PostgreSQL 19 WASM) with a Supabase auth stub
-- via supabase/tests/smoke.test.mjs; not yet applied to a live Supabase project.
-- ============================================================================

-- 0. ENABLE RLS ON EVERY TABLE ------------------------------------------------

alter table public.profiles enable row level security;
alter table public.privacy_settings enable row level security;
alter table public.consents enable row level security;
alter table public.consent_events enable row level security;
alter table public.device_sessions enable row level security;
alter table public.layers enable row level security;
alter table public.layer_follows enable row level security;
alter table public.layer_blocks enable row level security;
alter table public.layer_mutes enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.interests enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_saves enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.alias_pool enable row level security;
alter table public.threads enable row level security;
alter table public.thread_authors enable row level security;
alter table public.thread_replies enable row level security;
alter table public.thread_reply_authors enable row level security;
alter table public.thread_votes enable row level security;
alter table public.thread_reply_votes enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- 1. ACCOUNT TABLES -----------------------------------------------------------

drop policy if exists profiles_select_all on public.profiles;
create policy profiles_select_all on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists privacy_settings_select_own on public.privacy_settings;
create policy privacy_settings_select_own on public.privacy_settings
  for select to authenticated using (user_id = auth.uid());

drop policy if exists privacy_settings_insert_own on public.privacy_settings;
create policy privacy_settings_insert_own on public.privacy_settings
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists privacy_settings_update_own on public.privacy_settings;
create policy privacy_settings_update_own on public.privacy_settings
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists consents_select_own on public.consents;
create policy consents_select_own on public.consents
  for select to authenticated using (user_id = auth.uid());

drop policy if exists consents_insert_own on public.consents;
create policy consents_insert_own on public.consents
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists consents_update_own on public.consents;
create policy consents_update_own on public.consents
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists consent_events_select_own on public.consent_events;
create policy consent_events_select_own on public.consent_events
  for select to authenticated using (user_id = auth.uid());

drop policy if exists device_sessions_select_own on public.device_sessions;
create policy device_sessions_select_own on public.device_sessions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists device_sessions_insert_own on public.device_sessions;
create policy device_sessions_insert_own on public.device_sessions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists device_sessions_update_own on public.device_sessions;
create policy device_sessions_update_own on public.device_sessions
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists device_sessions_delete_own on public.device_sessions;
create policy device_sessions_delete_own on public.device_sessions
  for delete to authenticated using (user_id = auth.uid());

-- 2. LAYERS + FOLLOWS / BLOCKS / MUTES ---------------------------------------

drop policy if exists layers_select_visible on public.layers;
create policy layers_select_visible on public.layers
  for select to authenticated
  using (
    user_id = auth.uid()
    or not public.is_blocked(public.active_layer_for(auth.uid()), id)
  );

drop policy if exists layers_update_own on public.layers;
create policy layers_update_own on public.layers
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists layer_follows_select_involved on public.layer_follows;
create policy layer_follows_select_involved on public.layer_follows
  for select to authenticated
  using (public.owns_layer(follower_layer_id) or public.owns_layer(followed_layer_id));

drop policy if exists layer_blocks_select_own on public.layer_blocks;
create policy layer_blocks_select_own on public.layer_blocks
  for select to authenticated using (public.owns_layer(blocker_layer_id));

drop policy if exists layer_blocks_insert_own on public.layer_blocks;
create policy layer_blocks_insert_own on public.layer_blocks
  for insert to authenticated
  with check (public.owns_layer(blocker_layer_id) and not public.owns_layer(blocked_layer_id));

drop policy if exists layer_blocks_delete_own on public.layer_blocks;
create policy layer_blocks_delete_own on public.layer_blocks
  for delete to authenticated using (public.owns_layer(blocker_layer_id));

drop policy if exists layer_mutes_select_own on public.layer_mutes;
create policy layer_mutes_select_own on public.layer_mutes
  for select to authenticated using (public.owns_layer(muter_layer_id));

drop policy if exists layer_mutes_insert_own on public.layer_mutes;
create policy layer_mutes_insert_own on public.layer_mutes
  for insert to authenticated
  with check (public.owns_layer(muter_layer_id) and not public.owns_layer(muted_layer_id));

drop policy if exists layer_mutes_delete_own on public.layer_mutes;
create policy layer_mutes_delete_own on public.layer_mutes
  for delete to authenticated using (public.owns_layer(muter_layer_id));

-- 3. CIRCLES + INTERESTS ------------------------------------------------------

drop policy if exists circles_select_member on public.circles;
create policy circles_select_member on public.circles
  for select to authenticated using (public.can_view_circle(id));

drop policy if exists circles_update_owner on public.circles;
create policy circles_update_owner on public.circles
  for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists circles_delete_owner on public.circles;
create policy circles_delete_owner on public.circles
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists circle_members_select_member on public.circle_members;
create policy circle_members_select_member on public.circle_members
  for select to authenticated using (public.can_view_circle(circle_id));

drop policy if exists interests_select_all on public.interests;
create policy interests_select_all on public.interests
  for select to authenticated using (true);

-- 4. POSTS / STORIES ----------------------------------------------------------

drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts
  for select to authenticated
  using (public.can_view_post(id, public.active_layer_for(auth.uid())));

drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (
    public.owns_layer(layer_id)
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts
  for update to authenticated
  using (public.owns_layer(layer_id))
  with check (
    public.owns_layer(layer_id)
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

drop policy if exists posts_delete_own on public.posts;
create policy posts_delete_own on public.posts
  for delete to authenticated using (public.owns_layer(layer_id));

drop policy if exists post_likes_select_visible on public.post_likes;
create policy post_likes_select_visible on public.post_likes
  for select to authenticated
  using (public.can_view_post(post_id, public.active_layer_for(auth.uid())));

drop policy if exists post_comments_select_visible on public.post_comments;
create policy post_comments_select_visible on public.post_comments
  for select to authenticated
  using (public.can_view_post(post_id, public.active_layer_for(auth.uid())));

drop policy if exists post_comments_insert_allowed on public.post_comments;
create policy post_comments_insert_allowed on public.post_comments
  for insert to authenticated
  with check (public.can_comment_on_post(post_id, layer_id));

drop policy if exists post_comments_delete_allowed on public.post_comments;
create policy post_comments_delete_allowed on public.post_comments
  for delete to authenticated
  using (
    public.owns_layer(layer_id)
    or exists (
      select 1 from public.posts p
      join public.layers l on l.id = p.layer_id
      where p.id = post_comments.post_id and l.user_id = auth.uid()
    )
  );

drop policy if exists post_saves_select_own on public.post_saves;
create policy post_saves_select_own on public.post_saves
  for select to authenticated using (public.owns_layer(layer_id));

drop policy if exists stories_select_visible on public.stories;
create policy stories_select_visible on public.stories
  for select to authenticated
  using (public.can_view_story(id, public.active_layer_for(auth.uid())));

drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories
  for insert to authenticated
  with check (
    public.owns_layer(layer_id)
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

drop policy if exists stories_delete_own on public.stories;
create policy stories_delete_own on public.stories
  for delete to authenticated using (public.owns_layer(layer_id));

drop policy if exists story_views_select_receipts on public.story_views;
create policy story_views_select_receipts on public.story_views
  for select to authenticated
  using (
    public.owns_layer(viewer_layer_id)
    or exists (
      select 1 from public.stories s
      join public.layers l on l.id = s.layer_id
      where s.id = story_views.story_id and l.user_id = auth.uid()
    )
  );

-- 5. CHAT / MESSAGES ----------------------------------------------------------

drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant on public.conversations
  for select to authenticated using (public.is_conversation_participant(id));

drop policy if exists conversations_update_participant on public.conversations;
create policy conversations_update_participant on public.conversations
  for update to authenticated
  using (
    exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = conversations.id
        and public.owns_layer(cm.layer_id)
        and cm.request_status = 'accepted'
    )
  )
  with check (
    exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = conversations.id
        and public.owns_layer(cm.layer_id)
        and cm.request_status = 'accepted'
    )
  );

drop policy if exists conversation_members_select_participant on public.conversation_members;
create policy conversation_members_select_participant on public.conversation_members
  for select to authenticated using (public.is_conversation_participant(conversation_id));

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant on public.messages
  for select to authenticated using (public.can_read_conversation(conversation_id));

-- 6. ANONYMOUS DISCUSSIONS ----------------------------------------------------

drop policy if exists alias_pool_select_all on public.alias_pool;
create policy alias_pool_select_all on public.alias_pool
  for select to authenticated using (true);

drop policy if exists threads_select_authenticated on public.threads;
create policy threads_select_authenticated on public.threads
  for select to authenticated using (true);

drop policy if exists thread_authors_select_own on public.thread_authors;
create policy thread_authors_select_own on public.thread_authors
  for select to authenticated using (public.owns_layer(layer_id));

drop policy if exists thread_replies_select_authenticated on public.thread_replies;
create policy thread_replies_select_authenticated on public.thread_replies
  for select to authenticated using (true);

drop policy if exists thread_reply_authors_select_own on public.thread_reply_authors;
create policy thread_reply_authors_select_own on public.thread_reply_authors
  for select to authenticated using (public.owns_layer(layer_id));

drop policy if exists thread_votes_select_own on public.thread_votes;
create policy thread_votes_select_own on public.thread_votes
  for select to authenticated using (public.owns_layer(layer_id));

drop policy if exists thread_reply_votes_select_own on public.thread_reply_votes;
create policy thread_reply_votes_select_own on public.thread_reply_votes
  for select to authenticated using (public.owns_layer(layer_id));

-- 7. NOTIFICATIONS + REPORTS --------------------------------------------------

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists reports_select_own on public.reports;
create policy reports_select_own on public.reports
  for select to authenticated using (public.owns_layer(reporter_layer_id));

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated with check (public.owns_layer(reporter_layer_id));

-- 8. GRANTS: LEAST PRIVILEGE --------------------------------------------------

grant usage on schema public to authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Reference / public-read tables
grant select on public.interests, public.alias_pool to authenticated;

-- Profiles: public columns only. Email stays private and is read via my_account().
grant select (id, name, college, campus_verified, active_layer_id, onboarded, created_at, updated_at)
  on public.profiles to authenticated;
grant update (name, college, updated_at) on public.profiles to authenticated;

grant select, insert, update on public.privacy_settings to authenticated;
grant select, insert, update on public.consents to authenticated;
grant select on public.consent_events to authenticated;
grant select, insert, update, delete on public.device_sessions to authenticated;

-- Layers (the single Profile per Account): created/updated via onboarding RPC;
-- safe columns only are directly updatable.
grant select on public.layers to authenticated;
grant update (name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
              privacy, join_policy, discoverable, interests, tagline, updated_at)
  on public.layers to authenticated;

grant select on public.layer_follows to authenticated;
grant select, insert, delete on public.layer_blocks to authenticated;
grant select, insert, delete on public.layer_mutes to authenticated;

grant select on public.circles to authenticated;
grant update (name, description, emoji, gradient, updated_at), delete on public.circles to authenticated;
grant select on public.circle_members to authenticated;

grant select on public.posts to authenticated;
grant insert (layer_id, caption, image_url, video_url, image_alt, gradient, audience,
              circle_id, location, interests)
  on public.posts to authenticated;
grant update (caption, image_url, video_url, image_alt, gradient, audience,
              circle_id, location, interests, updated_at)
  on public.posts to authenticated;
grant delete on public.posts to authenticated;

grant select on public.post_likes to authenticated;
grant select, delete on public.post_comments to authenticated;
grant insert (post_id, layer_id, text) on public.post_comments to authenticated;
grant select on public.post_saves to authenticated;

grant select, delete on public.stories to authenticated;
-- expires_at is NOT insertable: the 24h TTL always comes from the column default.
grant insert (layer_id, caption, audience, circle_id, image_url, video_url, gradient)
  on public.stories to authenticated;
grant select on public.story_views to authenticated;

grant select on public.conversations to authenticated;
grant update (title, emoji, avatar_gradient, updated_at) on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant select on public.messages to authenticated;

grant select on public.threads, public.thread_authors, public.thread_replies,
  public.thread_reply_authors, public.thread_votes, public.thread_reply_votes to authenticated;

grant select on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

grant select on public.reports to authenticated;
grant insert (reporter_layer_id, target_type, target_id, reason, note)
  on public.reports to authenticated;

-- Functions: only signed-in users (and service_role) may execute helpers + RPCs.
grant execute on all functions in schema public to authenticated, service_role;

-- service_role (server-side / dashboard jobs) keeps full access.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
