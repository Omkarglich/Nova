-- ============================================================================
-- NOVA - 20261222000002_nova_functions.sql
-- Helper functions, triggers and RPCs for the NOVA MVP backend.
-- Every function is security definer with a fixed search_path so RLS checks
-- cannot recurse and search_path tricks cannot bypass them.
--
-- NOTE: validated on PGlite (PostgreSQL 19 WASM) with a Supabase auth stub
-- via supabase/tests/smoke.test.mjs; not yet applied to a live Supabase project.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. ACCESS HELPERS (used by RLS policies and RPCs)
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.owns_layer(p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.layers l
    where l.id = p_layer_id and l.user_id = auth.uid()
  );
$$;

create or replace function public.active_layer_for(p_user_id uuid default auth.uid())
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select l.id from public.layers l where l.id = p.active_layer_id and l.user_id = p.id),
    (select l.id from public.layers l where l.user_id = p.id order by l.is_default desc, l.created_at asc limit 1)
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

create or replace function public.is_blocked(p_layer_a uuid, p_layer_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.layer_blocks b
    where (b.blocker_layer_id = p_layer_a and b.blocked_layer_id = p_layer_b)
       or (b.blocker_layer_id = p_layer_b and b.blocked_layer_id = p_layer_a)
  );
$$;

create or replace function public.is_accepted_follower(p_follower_layer_id uuid, p_followed_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.layer_follows f
    where f.follower_layer_id = p_follower_layer_id
      and f.followed_layer_id = p_followed_layer_id
      and f.status = 'accepted'
  );
$$;

create or replace function public.is_circle_member(p_circle_id uuid, p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.circle_members cm
    where cm.circle_id = p_circle_id and cm.layer_id = p_layer_id
  );
$$;

create or replace function public.can_view_circle(p_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.circles c
    where c.id = p_circle_id
      and (
        c.owner_id = auth.uid()
        or exists (
          select 1 from public.circle_members cm
          join public.layers l on l.id = cm.layer_id
          where cm.circle_id = c.id and l.user_id = auth.uid()
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- A2. CONTENT VISIBILITY HELPERS
-- ---------------------------------------------------------------------------

create or replace function public.can_view_post(p_post_id uuid, p_viewer_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.posts p
    join public.layers author on author.id = p.layer_id
    where p.id = p_post_id
      and (
        author.user_id = auth.uid()
        or (
          not public.is_blocked(p_viewer_layer_id, p.layer_id)
          and (
            case p.audience
              when 'circle' then
                p.circle_id is not null
                and p_viewer_layer_id is not null
                and public.owns_layer(p_viewer_layer_id)
                and public.is_circle_member(p.circle_id, p_viewer_layer_id)
              else
                author.privacy = 'public'
                or (
                  p_viewer_layer_id is not null
                  and public.owns_layer(p_viewer_layer_id)
                  and public.is_accepted_follower(p_viewer_layer_id, p.layer_id)
                )
            end
          )
        )
      )
  );
$$;

create or replace function public.can_comment_on_post(p_post_id uuid, p_commenter_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.posts p
    join public.layers author on author.id = p.layer_id
    join public.profiles owner_profile on owner_profile.id = author.user_id
    left join public.privacy_settings ps on ps.user_id = owner_profile.id
    where p.id = p_post_id
      and public.owns_layer(p_commenter_layer_id)
      and public.can_view_post(p_post_id, p_commenter_layer_id)
      and not public.is_blocked(p_commenter_layer_id, p.layer_id)
      and (
        author.user_id = auth.uid()
        or coalesce(ps.comment_policy, 'followers') = 'everyone'
        or (
          coalesce(ps.comment_policy, 'followers') = 'followers'
          and public.is_accepted_follower(p_commenter_layer_id, p.layer_id)
        )
      )
  );
$$;

create or replace function public.can_view_story(p_story_id uuid, p_viewer_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stories s
    join public.layers author on author.id = s.layer_id
    where s.id = p_story_id
      and s.expires_at > now()
      and (
        author.user_id = auth.uid()
        or (
          not public.is_blocked(p_viewer_layer_id, s.layer_id)
          and case s.audience
            when 'circle' then
              s.circle_id is not null
              and p_viewer_layer_id is not null
              and public.owns_layer(p_viewer_layer_id)
              and public.is_circle_member(s.circle_id, p_viewer_layer_id)
            else
              author.privacy = 'public'
              or (
                p_viewer_layer_id is not null
                and public.owns_layer(p_viewer_layer_id)
                and public.is_accepted_follower(p_viewer_layer_id, s.layer_id)
              )
          end
        )
      )
  );
$$;

create or replace function public.can_read_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.request_status in ('pending', 'accepted')
      and public.owns_layer(cm.layer_id)
  );
$$;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and public.owns_layer(cm.layer_id)
  );
$$;

create or replace function public.can_send_message(p_conversation_id uuid, p_layer_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_kind text;
  v_my_status text;
  v_other_status text;
  v_my_messages integer;
begin
  if not public.owns_layer(p_layer_id) then
    return false;
  end if;

  select c.kind into v_kind from public.conversations c where c.id = p_conversation_id;
  if v_kind is null then
    return false;
  end if;

  select cm.request_status into v_my_status
  from public.conversation_members cm
  where cm.conversation_id = p_conversation_id and cm.layer_id = p_layer_id;

  if v_my_status is null or v_my_status <> 'accepted' then
    return false;
  end if;

  if v_kind = 'dm' then
    select cm.request_status into v_other_status
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id and cm.layer_id <> p_layer_id
    limit 1;

    if v_other_status is null or v_other_status = 'declined' then
      return false;
    end if;

    if v_other_status = 'pending' then
      -- Pending Message Request mein sirf ek introductory message allowed hai.
      select count(*) into v_my_messages
      from public.messages m
      where m.conversation_id = p_conversation_id and m.sender_layer_id = p_layer_id;
      if v_my_messages >= 1 then
        return false;
      end if;
    end if;
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- B. SIGNUP, CONSENT AUDIT AND updated_at TRIGGERS
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, ''), '@', 1), 'NOVA User'), 80),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;

  insert into public.privacy_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.consents (user_id, purpose, detail, granted)
  values
    (new.id, 'campus_verified', 'College email verify karke Campus badge dikhana.', false),
    (new.id, 'personalized_recommendations', 'Aapki Interests ke hisaab se Discover better karna. Kabhi bhi off kar sakte ho.', false),
    (new.id, 'product_analytics', 'Anonymous usage stats se app improve karna. Koi Post, Chat ya pehchaan include nahi hoti.', false),
    (new.id, 'contact_sync', 'Phonebook se logon ko dhoondhna. Default mein band.', false)
  on conflict (user_id, purpose) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.audit_consent_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.consent_events (user_id, purpose, granted)
    values (new.user_id, new.purpose, new.granted);
  elsif new.granted is distinct from old.granted then
    insert into public.consent_events (user_id, purpose, granted)
    values (new.user_id, new.purpose, new.granted);
  end if;
  return new;
end;
$$;

drop trigger if exists on_consent_changed on public.consents;
create trigger on_consent_changed
  after insert or update of granted on public.consents
  for each row execute function public.audit_consent_change();

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'privacy_settings', 'layers', 'circles', 'posts', 'conversations', 'threads']
  loop
    execute format('drop trigger if exists set_%1$s_updated_at on public.%1$s', t);
    execute format('create trigger set_%1$s_updated_at before update on public.%1$s for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- C. FOLLOW / BLOCK TRIGGERS
-- ---------------------------------------------------------------------------

create or replace function public.sync_layer_follow_counts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_follower uuid;
  v_followed uuid;
begin
  if tg_op = 'INSERT' then
    v_follower := new.follower_layer_id;
    v_followed := new.followed_layer_id;
  elsif tg_op = 'DELETE' then
    v_follower := old.follower_layer_id;
    v_followed := old.followed_layer_id;
  else
    v_follower := new.follower_layer_id;
    v_followed := new.followed_layer_id;
  end if;

  update public.layers l
     set followers_count = (
           select count(*)::integer from public.layer_follows f
           where f.followed_layer_id = l.id and f.status = 'accepted'
         ),
         following_count = (
           select count(*)::integer from public.layer_follows f
           where f.follower_layer_id = l.id and f.status = 'accepted'
         )
   where l.id in (v_follower, v_followed);

  return null;
end;
$$;

drop trigger if exists on_layer_follow_changed on public.layer_follows;
create trigger on_layer_follow_changed
  after insert or update or delete on public.layer_follows
  for each row execute function public.sync_layer_follow_counts();

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_actor_handle text;
  v_actor_user uuid;
  v_target_user uuid;
  v_target_name text;
  v_target_handle text;
begin
  if tg_op = 'INSERT' then
    select l.name, l.handle, l.user_id into v_actor_name, v_actor_handle, v_actor_user
    from public.layers l where l.id = new.follower_layer_id;
    select l.user_id, l.name, l.handle into v_target_user, v_target_name, v_target_handle
    from public.layers l where l.id = new.followed_layer_id;

    if v_target_user is not null and v_target_user <> v_actor_user then
      if new.status = 'pending' then
        insert into public.notifications (user_id, actor_layer_id, type, title, body)
        values (
          v_target_user, new.follower_layer_id, 'follow', 'Naya follow request',
          format('%s (%s) aapke "%s" Profile ko follow karna chahte hain.',
                 coalesce(v_actor_name, 'Koi Profile'), coalesce(v_actor_handle, ''), v_target_name)
        );
      else
        insert into public.notifications (user_id, actor_layer_id, type, title, body)
        values (
          v_target_user, new.follower_layer_id, 'follow', 'Naya follower',
          format('%s ne aapke "%s" Profile ko follow kiya.', coalesce(v_actor_name, 'Koi Profile'), v_target_name)
        );
      end if;
    end if;

  elsif tg_op = 'UPDATE' then
    if old.status = 'pending' and new.status = 'accepted' then
      select l.user_id, l.name into v_actor_user, v_actor_name
      from public.layers l where l.id = new.follower_layer_id;
      select l.name, l.handle into v_target_name, v_target_handle
      from public.layers l where l.id = new.followed_layer_id;
      if v_actor_user is not null then
        insert into public.notifications (user_id, actor_layer_id, type, title, body)
        values (
          v_actor_user, new.followed_layer_id, 'follow', 'Follow request accepted',
          format('"%s" (%s) ne aapki follow request accept kar li.', v_target_name, coalesce(v_target_handle, ''))
        );
      end if;
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists on_follow_notify on public.layer_follows;
create trigger on_follow_notify
  after insert or update of status on public.layer_follows
  for each row execute function public.notify_on_follow();

create or replace function public.cleanup_after_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.layer_follows f
  where (f.follower_layer_id = new.blocker_layer_id and f.followed_layer_id = new.blocked_layer_id)
     or (f.follower_layer_id = new.blocked_layer_id and f.followed_layer_id = new.blocker_layer_id);
  return null;
end;
$$;

drop trigger if exists on_layer_block_created on public.layer_blocks;
create trigger on_layer_block_created
  after insert on public.layer_blocks
  for each row execute function public.cleanup_after_block();

create or replace function public.sync_circle_chat_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.conversation_members (conversation_id, layer_id, request_status)
    select c.id, new.layer_id, 'accepted'
    from public.conversations c
    where c.circle_id = new.circle_id and c.kind = 'circle'
    on conflict (conversation_id, layer_id) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists on_circle_member_chat_sync on public.circle_members;
create trigger on_circle_member_chat_sync
  after insert on public.circle_members
  for each row execute function public.sync_circle_chat_members();

-- ---------------------------------------------------------------------------
-- D. POST / COMMENT / THREAD COUNTERS + NOTIFICATION TRIGGERS
-- ---------------------------------------------------------------------------

create or replace function public.sync_layer_post_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_layer uuid;
begin
  v_layer := case when tg_op = 'INSERT' then new.layer_id else old.layer_id end;
  update public.layers l
     set posts_count = (select count(*)::integer from public.posts p where p.layer_id = l.id)
   where l.id = v_layer;
  return null;
end;
$$;

drop trigger if exists on_post_count_changed on public.posts;
create trigger on_post_count_changed
  after insert or delete on public.posts
  for each row execute function public.sync_layer_post_count();

create or replace function public.on_post_like_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post public.posts%rowtype;
  v_author_user uuid;
  v_actor_name text;
  v_actor_user uuid;
  v_excerpt text;
begin
  if tg_op = 'INSERT' then
    select * into v_post from public.posts p where p.id = new.post_id;
    if v_post.id is null then return null; end if;

    update public.posts p set likes_count = p.likes_count + 1 where p.id = new.post_id;

    select l.user_id into v_author_user from public.layers l where l.id = v_post.layer_id;
    select l.name, l.user_id into v_actor_name, v_actor_user from public.layers l where l.id = new.layer_id;

    if v_author_user is not null and v_author_user <> v_actor_user then
      v_excerpt := coalesce(nullif(left(v_post.caption, 60), ''), 'aapki Post');
      insert into public.notifications (user_id, actor_layer_id, type, title, body, post_id)
      values (
        v_author_user, new.layer_id, 'like',
        format('%s ne aapke Post ko Like kiya', coalesce(v_actor_name, 'Koi Profile')),
        format('"%s" - ab %s Likes hain.', v_excerpt, v_post.likes_count + 1),
        new.post_id
      );
    end if;

  elsif tg_op = 'DELETE' then
    update public.posts p set likes_count = greatest(0, p.likes_count - 1) where p.id = old.post_id;
  end if;

  return null;
end;
$$;

drop trigger if exists on_post_like_changed on public.post_likes;
create trigger on_post_like_changed
  after insert or delete on public.post_likes
  for each row execute function public.on_post_like_changed();

create or replace function public.on_post_comment_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post public.posts%rowtype;
  v_author_user uuid;
  v_actor_name text;
  v_actor_user uuid;
begin
  if tg_op = 'INSERT' then
    select * into v_post from public.posts p where p.id = new.post_id;
    if v_post.id is null then return null; end if;

    update public.posts p set comments_count = p.comments_count + 1 where p.id = new.post_id;

    select l.user_id into v_author_user from public.layers l where l.id = v_post.layer_id;
    select l.name, l.user_id into v_actor_name, v_actor_user from public.layers l where l.id = new.layer_id;

    if v_author_user is not null and v_author_user <> v_actor_user then
      insert into public.notifications (user_id, actor_layer_id, type, title, body, post_id)
      values (
        v_author_user, new.layer_id, 'comment',
        format('%s ne aapke Post par Comment kiya', coalesce(v_actor_name, 'Koi Profile')),
        format('"%s" - %s', left(new.text, 120), coalesce(nullif(left(v_post.caption, 50), ''), 'aapki Post')),
        new.post_id
      );
    end if;

  elsif tg_op = 'DELETE' then
    update public.posts p set comments_count = greatest(0, p.comments_count - 1) where p.id = old.post_id;
  end if;

  return null;
end;
$$;

drop trigger if exists on_post_comment_changed on public.post_comments;
create trigger on_post_comment_changed
  after insert or delete on public.post_comments
  for each row execute function public.on_post_comment_changed();

create or replace function public.on_thread_reply_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.threads t set replies_count = t.replies_count + 1 where t.id = new.thread_id;
  elsif tg_op = 'DELETE' then
    update public.threads t set replies_count = greatest(0, t.replies_count - 1) where t.id = old.thread_id;
  end if;
  return null;
end;
$$;

drop trigger if exists on_thread_reply_changed on public.thread_replies;
create trigger on_thread_reply_changed
  after insert or delete on public.thread_replies
  for each row execute function public.on_thread_reply_changed();

create or replace function public.notify_thread_reply_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thread public.threads%rowtype;
  v_author_user uuid;
  v_reply_user uuid;
begin
  select t.* into v_thread
  from public.thread_replies r
  join public.threads t on t.id = r.thread_id
  where r.id = new.reply_id;

  select l.user_id into v_author_user
  from public.thread_authors ta
  join public.layers l on l.id = ta.layer_id
  where ta.thread_id = v_thread.id;

  select l.user_id into v_reply_user from public.layers l where l.id = new.layer_id;

  if v_thread.id is not null and v_author_user is not null and v_author_user is distinct from v_reply_user then
    insert into public.notifications (user_id, type, title, body, thread_id)
    values (
      v_author_user, 'discussion',
      'Aapke Anonymous thread par naya reply aaya',
      format('"%s" - ab %s replies hain.', left(v_thread.title, 80), v_thread.replies_count),
      v_thread.id
    );
  end if;

  return null;
end;
$$;

drop trigger if exists on_thread_reply_author_added on public.thread_reply_authors;
create trigger on_thread_reply_author_added
  after insert on public.thread_reply_authors
  for each row execute function public.notify_thread_reply_author();

create or replace function public.on_thread_vote_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.threads t set upvotes_count = t.upvotes_count + 1 where t.id = new.thread_id;
  elsif tg_op = 'DELETE' then
    update public.threads t set upvotes_count = greatest(0, t.upvotes_count - 1) where t.id = old.thread_id;
  end if;
  return null;
end;
$$;

drop trigger if exists on_thread_vote_changed on public.thread_votes;
create trigger on_thread_vote_changed
  after insert or delete on public.thread_votes
  for each row execute function public.on_thread_vote_changed();

create or replace function public.on_thread_reply_vote_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.thread_replies r set upvotes_count = r.upvotes_count + 1 where r.id = new.reply_id;
  elsif tg_op = 'DELETE' then
    update public.thread_replies r set upvotes_count = greatest(0, r.upvotes_count - 1) where r.id = old.reply_id;
  end if;
  return null;
end;
$$;

drop trigger if exists on_thread_reply_vote_changed on public.thread_reply_votes;
create trigger on_thread_reply_vote_changed
  after insert or delete on public.thread_reply_votes
  for each row execute function public.on_thread_reply_vote_changed();

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- E. RPCs: ACCOUNT + PROFILE
-- ---------------------------------------------------------------------------

create or replace function public.my_account()
returns table (
  id uuid, name text, email text, college text, campus_verified boolean,
  active_layer_id uuid, onboarded boolean, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.name, p.email, p.college, p.campus_verified, p.active_layer_id, p.onboarded, p.created_at
  from public.profiles p
  where p.id = auth.uid();
$$;

create or replace function public.set_consent(p_purpose text, p_granted boolean, p_detail text default null)
returns public.consents
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.consents%rowtype;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  if p_purpose is null or char_length(trim(p_purpose)) not between 1 and 80 then
    raise exception 'Consent ka purpose sahi nahi hai.' using errcode = '22023';
  end if;

  insert into public.consents (user_id, purpose, detail, granted, updated_at)
  values (v_user, trim(p_purpose), coalesce(left(p_detail, 400), ''), coalesce(p_granted, false), now())
  on conflict (user_id, purpose) do update
    set granted = excluded.granted,
        detail = case when p_detail is null then public.consents.detail else excluded.detail end,
        updated_at = now()
  returning * into v_row;

  if v_row.purpose = 'personalized_recommendations' then
    update public.privacy_settings set personalized_recs = v_row.granted where user_id = v_user;
  elsif v_row.purpose = 'contact_sync' then
    update public.privacy_settings set contact_sync = v_row.granted where user_id = v_user;
  end if;

  return v_row;
end;
$$;

create or replace function public.complete_onboarding(
  p_name text,
  p_college text,
  p_layer_name text,
  p_handle text,
  p_bio text,
  p_privacy text,
  p_interests text[] default '{}',
  p_join_policy text default null,
  p_discoverable boolean default null,
  p_emoji text default '✨',
  p_avatar_gradient text default 'from-violet-500 via-fuchsia-500 to-pink-500',
  p_cover_gradient text default 'from-violet-500 via-fuchsia-500 to-pink-500',
  p_email text default null
)
returns public.layers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_name text := trim(coalesce(p_name, ''));
  v_layer_name text := trim(coalesce(p_layer_name, ''));
  v_handle text;
  v_bio text := trim(coalesce(p_bio, ''));
  v_privacy text := coalesce(nullif(p_privacy, ''), 'private');
  v_join_policy text;
  v_discoverable boolean;
  v_interests text[];
  v_initials text;
  v_layer public.layers%rowtype;
begin
  if v_user is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Apna naam likho (1-80 characters).' using errcode = '22023';
  end if;
  if char_length(v_layer_name) not between 1 and 60 then
    raise exception 'Profile ka naam likho (1-60 characters).' using errcode = '22023';
  end if;
  if v_privacy not in ('private', 'public') then
    raise exception 'Profile privacy private ya public honi chahiye.' using errcode = '22023';
  end if;

  v_handle := lower(trim(coalesce(p_handle, '')));
  if v_handle = '' then
    v_handle := '@' || trim(both '.' from regexp_replace(lower(v_layer_name), '[^a-z0-9]+', '.', 'g'));
    if char_length(v_handle) < 3 then
      v_handle := '@nova.' || substr(replace(v_user::text, '-', ''), 1, 6);
    end if;
  elsif left(v_handle, 1) <> '@' then
    v_handle := '@' || v_handle;
  end if;
  if v_handle !~ '^@[a-z0-9._]{2,30}$' then
    raise exception 'Handle sirf letters, numbers, dot aur underscore se banta hai (2-30 characters).' using errcode = '22023';
  end if;
  if exists (select 1 from public.layers l where lower(l.handle) = v_handle and l.user_id <> v_user) then
    raise exception 'Ye handle already liya hua hai. Koi dusra handle try karo.' using errcode = '23505';
  end if;
  if char_length(v_bio) > 240 then
    raise exception 'Bio 240 characters se chhoti rakho.' using errcode = '22023';
  end if;

  v_interests := coalesce(p_interests, '{}');
  if cardinality(v_interests) > 12 then
    raise exception '12 se zyada Interests select nahi kar sakte.' using errcode = '22023';
  end if;

  v_join_policy := case when v_privacy = 'private' then 'approval' else coalesce(nullif(p_join_policy, ''), 'open') end;
  if v_join_policy not in ('open', 'approval', 'invite') then
    raise exception 'Join policy open, approval ya invite honi chahiye.' using errcode = '22023';
  end if;
  v_discoverable := case when v_privacy = 'private' then false else coalesce(p_discoverable, true) end;

  select coalesce(nullif(p_email, ''), u.email, '') into v_email from auth.users u where u.id = v_user;
  v_email := coalesce(v_email, '');

  select string_agg(upper(left(w, 1)), '') into v_initials
  from (select unnest(regexp_split_to_array(v_layer_name, '[^A-Za-z0-9]+')) as w limit 2) s;

  -- One Profile per Account: re-running onboarding updates the same row.
  insert into public.layers (
    user_id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
    privacy, join_policy, discoverable, interests, verified_campus, is_default, tagline
  ) values (
    v_user, v_layer_name, v_handle, v_bio, coalesce(nullif(p_emoji, ''), '✨'), coalesce(nullif(v_initials, ''), 'N'),
    coalesce(nullif(p_avatar_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
    coalesce(nullif(p_cover_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
    v_privacy, v_join_policy, v_discoverable, v_interests, false, true,
    case when v_privacy = 'private' then 'Personal - Private Profile' else 'Public Profile' end
  )
  on conflict (user_id) do update
    set name = excluded.name,
        handle = excluded.handle,
        bio = excluded.bio,
        emoji = excluded.emoji,
        initials = excluded.initials,
        avatar_gradient = excluded.avatar_gradient,
        cover_gradient = excluded.cover_gradient,
        privacy = excluded.privacy,
        join_policy = excluded.join_policy,
        discoverable = excluded.discoverable,
        interests = excluded.interests,
        tagline = excluded.tagline,
        updated_at = now()
  returning * into v_layer;

  insert into public.profiles (id, name, email, college, active_layer_id, onboarded)
  values (v_user, v_name, v_email, left(trim(coalesce(p_college, '')), 120), v_layer.id, true)
  on conflict (id) do update
    set name = excluded.name,
        email = case when excluded.email <> '' then excluded.email else public.profiles.email end,
        college = excluded.college,
        active_layer_id = excluded.active_layer_id,
        onboarded = true,
        updated_at = now();

  insert into public.privacy_settings (user_id) values (v_user) on conflict (user_id) do nothing;

  insert into public.consents (user_id, purpose, detail, granted) values
    (v_user, 'campus_verified', 'College email verify karke Campus badge dikhana.', false),
    (v_user, 'personalized_recommendations', 'Aapki Interests ke hisaab se Discover better karna. Kabhi bhi off kar sakte ho.', false),
    (v_user, 'product_analytics', 'Anonymous usage stats se app improve karna. Koi Post, Chat ya pehchaan include nahi hoti.', false),
    (v_user, 'contact_sync', 'Phonebook se logon ko dhoondhna. Default mein band.', false)
  on conflict (user_id, purpose) do nothing;

  return v_layer;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;

  -- App data pehle delete hota hai (cascade: Profile, Posts, Stories, Circles,
  -- Chats, Anonymous threads, Notifications...).
  delete from public.profiles where id = v_user;

  -- Auth user bhi hatao. Agar migration role ke paas auth schema par delete
  -- permission na ho, toh profile delete hi kaafi hai - auth cleanup service
  -- role ya scheduled job se hota hai.
  begin
    delete from auth.users where id = v_user;
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- F. RPCs: FOLLOWS + CIRCLES
-- ---------------------------------------------------------------------------

create or replace function public.follow_layer(p_layer_id uuid, p_follower_layer_id uuid default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_follower uuid;
  v_target public.layers%rowtype;
  v_status text;
begin
  if v_user is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  v_follower := coalesce(p_follower_layer_id, public.active_layer_for(v_user));
  if v_follower is null or not public.owns_layer(v_follower) then
    raise exception 'Pehle apna Profile banao.' using errcode = '42501';
  end if;

  select * into v_target from public.layers l where l.id = p_layer_id;
  if v_target.id is null then raise exception 'Ye Profile mili nahi.' using errcode = 'P0002'; end if;
  if v_target.user_id = v_user then raise exception 'Apni hi Profile ko follow nahi kar sakte.' using errcode = '22023'; end if;
  if public.is_blocked(v_follower, p_layer_id) then raise exception 'Ye Layer available nahi hai.' using errcode = '42501'; end if;

  select f.status into v_status from public.layer_follows f
  where f.follower_layer_id = v_follower and f.followed_layer_id = p_layer_id;
  if v_status is not null then
    return v_status;
  end if;

  if v_target.join_policy = 'invite' then
    raise exception 'Ye Profile sirf invite se follow hoti hai.' using errcode = '42501';
  end if;

  v_status := case when v_target.privacy = 'public' and v_target.join_policy = 'open' then 'accepted' else 'pending' end;

  insert into public.layer_follows (follower_layer_id, followed_layer_id, status, responded_at)
  values (v_follower, p_layer_id, v_status, case when v_status = 'accepted' then now() else null end)
  on conflict (follower_layer_id, followed_layer_id) do nothing;

  select f.status into v_status from public.layer_follows f
  where f.follower_layer_id = v_follower and f.followed_layer_id = p_layer_id;

  return coalesce(v_status, 'pending');
end;
$$;

create or replace function public.unfollow_layer(p_layer_id uuid, p_follower_layer_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_follower uuid;
begin
  if v_user is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  v_follower := coalesce(p_follower_layer_id, public.active_layer_for(v_user));
  if v_follower is null or not public.owns_layer(v_follower) then
    raise exception 'Pehle apna Profile banao.' using errcode = '42501';
  end if;
  delete from public.layer_follows f
  where f.follower_layer_id = v_follower and f.followed_layer_id = p_layer_id;
end;
$$;

create or replace function public.respond_follow_request(
  p_follower_layer_id uuid,
  p_followed_layer_id uuid,
  p_accept boolean
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_followed_layer_id) then
    raise exception 'Ye follow request aapke Profile ki nahi hai.' using errcode = '42501';
  end if;

  if coalesce(p_accept, false) then
    update public.layer_follows f
       set status = 'accepted', responded_at = now()
     where f.follower_layer_id = p_follower_layer_id
       and f.followed_layer_id = p_followed_layer_id
       and f.status = 'pending';
    get diagnostics v_updated = row_count;
    if v_updated = 0 then raise exception 'Follow request nahi mili.' using errcode = 'P0002'; end if;
    return 'accepted';
  else
    delete from public.layer_follows f
     where f.follower_layer_id = p_follower_layer_id
       and f.followed_layer_id = p_followed_layer_id
       and f.status = 'pending';
    get diagnostics v_updated = row_count;
    if v_updated = 0 then raise exception 'Follow request nahi mili.' using errcode = 'P0002'; end if;
    return 'declined';
  end if;
end;
$$;

create or replace function public.create_circle(
  p_name text,
  p_description text default '',
  p_emoji text default '💜',
  p_gradient text default 'from-violet-500 via-fuchsia-500 to-pink-500',
  p_member_layer_ids uuid[] default '{}'
)
returns public.circles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_owner_layer uuid;
  v_circle public.circles%rowtype;
  v_member uuid;
begin
  if v_user is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  v_owner_layer := public.active_layer_for(v_user);
  if v_owner_layer is null then
    raise exception 'Circle banane ke liye pehle apna Profile banao.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Circle ka naam likho (1-60 characters).' using errcode = '22023';
  end if;
  if char_length(coalesce(p_description, '')) > 240 then
    raise exception 'Circle description 240 characters se chhoti rakho.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_member_layer_ids), 0) > 50 then
    raise exception 'Ek Circle mein maximum 50 members ho sakte hain.' using errcode = '22023';
  end if;

  insert into public.circles (owner_id, name, description, emoji, gradient)
  values (
    v_user, trim(p_name), trim(coalesce(p_description, '')),
    coalesce(nullif(p_emoji, ''), '💜'),
    coalesce(nullif(p_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500')
  )
  returning * into v_circle;

  insert into public.circle_members (circle_id, layer_id, role)
  values (v_circle.id, v_owner_layer, 'owner')
  on conflict (circle_id, layer_id) do nothing;

  if p_member_layer_ids is not null then
    foreach v_member in array p_member_layer_ids loop
      if v_member <> v_owner_layer
         and exists (select 1 from public.layers l where l.id = v_member)
         and not public.is_blocked(v_owner_layer, v_member) then
        insert into public.circle_members (circle_id, layer_id, role)
        values (v_circle.id, v_member, 'member')
        on conflict (circle_id, layer_id) do nothing;
      end if;
    end loop;
  end if;

  return v_circle;
end;
$$;

create or replace function public.add_circle_member(p_circle_id uuid, p_layer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_active uuid;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  select c.owner_id into v_owner from public.circles c where c.id = p_circle_id;
  if v_owner is null then raise exception 'Ye Circle mili nahi.' using errcode = 'P0002'; end if;
  if v_owner <> auth.uid() then raise exception 'Sirf Circle ka owner naye members add kar sakta hai.' using errcode = '42501'; end if;
  if not exists (select 1 from public.layers l where l.id = p_layer_id) then
    raise exception 'Ye Profile mili nahi.' using errcode = 'P0002';
  end if;
  v_active := public.active_layer_for(auth.uid());
  if public.is_blocked(v_active, p_layer_id) then
    raise exception 'Is Profile ko Circle mein add nahi kar sakte.' using errcode = '42501';
  end if;
  insert into public.circle_members (circle_id, layer_id, role)
  values (p_circle_id, p_layer_id, 'member')
  on conflict (circle_id, layer_id) do nothing;
end;
$$;

create or replace function public.remove_circle_member(p_circle_id uuid, p_layer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  select c.owner_id into v_owner from public.circles c where c.id = p_circle_id;
  if v_owner is null then raise exception 'Ye Circle mili nahi.' using errcode = 'P0002'; end if;
  if v_owner <> auth.uid() and not public.owns_layer(p_layer_id) then
    raise exception 'Sirf apne aap ko ya (owner ke roop mein) kisi member ko Circle se hata sakte ho.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.circle_members cm
    where cm.circle_id = p_circle_id and cm.layer_id = p_layer_id and cm.role = 'owner'
  ) then
    raise exception 'Circle owner ko remove nahi kar sakte.' using errcode = '23514';
  end if;
  delete from public.circle_members cm
  where cm.circle_id = p_circle_id and cm.layer_id = p_layer_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- G. RPCs: POSTS + STORIES
-- ---------------------------------------------------------------------------

create or replace function public.create_post(
  p_layer_id uuid,
  p_caption text default '',
  p_audience text default 'followers',
  p_circle_id uuid default null,
  p_interests text[] default '{}',
  p_image_url text default null,
  p_video_url text default null,
  p_image_alt text default null,
  p_gradient text default null,
  p_location text default null
)
returns public.posts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post public.posts%rowtype;
  v_caption text := trim(coalesce(p_caption, ''));
  v_audience text := coalesce(nullif(p_audience, ''), 'followers');
  v_interests text[] := coalesce(p_interests, '{}');
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if v_audience not in ('followers', 'circle') then
    raise exception 'Post ki audience followers ya circle honi chahiye.' using errcode = '22023';
  end if;
  if char_length(v_caption) > 2200 then raise exception 'Caption 2200 characters se chhota rakho.' using errcode = '22023'; end if;
  if cardinality(v_interests) > 10 then raise exception '10 se zyada Interests add nahi kar sakte.' using errcode = '22023'; end if;
  if v_caption = '' and p_image_url is null and p_video_url is null and p_gradient is null then
    raise exception 'Post mein kuch content toh daalo.' using errcode = '22023';
  end if;

  if v_audience = 'circle' then
    if p_circle_id is null or not public.is_circle_member(p_circle_id, p_layer_id) then
      raise exception 'Is Circle mein Post karne ke liye pehle us Circle ka member bano.' using errcode = '42501';
    end if;
  end if;

  insert into public.posts (layer_id, caption, image_url, video_url, image_alt, gradient, audience, circle_id, location, interests)
  values (
    p_layer_id, v_caption, p_image_url, p_video_url, left(p_image_alt, 300), p_gradient, v_audience,
    case when v_audience = 'circle' then p_circle_id else null end,
    left(p_location, 80), v_interests
  )
  returning * into v_post;

  return v_post;
end;
$$;

create or replace function public.toggle_post_like(p_post_id uuid, p_layer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if not public.can_view_post(p_post_id, p_layer_id) then
    raise exception 'Ye Post aapke liye available nahi hai.' using errcode = '42501';
  end if;

  if exists (select 1 from public.post_likes pl where pl.post_id = p_post_id and pl.layer_id = p_layer_id) then
    delete from public.post_likes pl where pl.post_id = p_post_id and pl.layer_id = p_layer_id;
    return false;
  end if;

  insert into public.post_likes (post_id, layer_id) values (p_post_id, p_layer_id)
  on conflict (post_id, layer_id) do nothing;
  return true;
end;
$$;

create or replace function public.toggle_post_save(p_post_id uuid, p_layer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if not public.can_view_post(p_post_id, p_layer_id) then
    raise exception 'Ye Post aapke liye available nahi hai.' using errcode = '42501';
  end if;

  if exists (select 1 from public.post_saves ps where ps.post_id = p_post_id and ps.layer_id = p_layer_id) then
    delete from public.post_saves ps where ps.post_id = p_post_id and ps.layer_id = p_layer_id;
    return false;
  end if;

  insert into public.post_saves (post_id, layer_id) values (p_post_id, p_layer_id)
  on conflict (post_id, layer_id) do nothing;
  return true;
end;
$$;

create or replace function public.create_story(
  p_layer_id uuid,
  p_caption text default '',
  p_audience text default 'followers',
  p_circle_id uuid default null,
  p_image_url text default null,
  p_video_url text default null,
  p_gradient text default null
)
returns public.stories
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story public.stories%rowtype;
  v_caption text := trim(coalesce(p_caption, ''));
  v_audience text := coalesce(nullif(p_audience, ''), 'followers');
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if v_audience not in ('followers', 'circle') then
    raise exception 'Story ki audience followers ya circle honi chahiye.' using errcode = '22023';
  end if;
  if char_length(v_caption) > 500 then raise exception 'Story caption 500 characters se chhota rakho.' using errcode = '22023'; end if;
  if v_caption = '' and p_image_url is null and p_video_url is null and p_gradient is null then
    raise exception 'Story mein kuch content toh daalo.' using errcode = '22023';
  end if;

  if v_audience = 'circle' then
    if p_circle_id is null or not public.is_circle_member(p_circle_id, p_layer_id) then
      raise exception 'Is Circle mein Story daalne ke liye pehle us Circle ka member bano.' using errcode = '42501';
    end if;
  end if;

  insert into public.stories (layer_id, caption, audience, circle_id, image_url, video_url, gradient)
  values (
    p_layer_id, v_caption, v_audience,
    case when v_audience = 'circle' then p_circle_id else null end,
    p_image_url, p_video_url, p_gradient
  )
  returning * into v_story;

  return v_story;
end;
$$;

create or replace function public.mark_story_seen(p_story_id uuid, p_viewer_layer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_user uuid;
  v_receipts boolean;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_viewer_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if not public.can_view_story(p_story_id, p_viewer_layer_id) then
    raise exception 'Ye Story aapke liye available nahi hai.' using errcode = '42501';
  end if;

  select l.user_id into v_owner_user
  from public.stories s join public.layers l on l.id = s.layer_id
  where s.id = p_story_id;
  if v_owner_user = auth.uid() then return; end if;

  -- Story view receipts: agar viewer ne privacy mein story_receipts OFF rakha hai,
  -- toh view record nahi hota (owner ko receipt nahi milti).
  select coalesce(ps.story_receipts, false) into v_receipts
  from public.privacy_settings ps where ps.user_id = auth.uid();
  if not coalesce(v_receipts, false) then return; end if;

  insert into public.story_views (story_id, viewer_layer_id, seen_at)
  values (p_story_id, p_viewer_layer_id, now())
  on conflict (story_id, viewer_layer_id) do update set seen_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- H. RPCs: CHAT + MESSAGE REQUESTS
-- ---------------------------------------------------------------------------

create or replace function public.start_chat(p_from_layer_id uuid, p_to_layer_id uuid, p_text text default null)
returns table (conversation_id uuid, request_status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_target public.layers%rowtype;
  v_conv uuid;
  v_my_status text;
  v_other_status text;
  v_auto boolean := false;
  v_policy text;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_count integer;
begin
  if v_user is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_from_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  select * into v_target from public.layers l where l.id = p_to_layer_id;
  if v_target.id is null then raise exception 'Ye Profile mili nahi.' using errcode = 'P0002'; end if;
  if v_target.user_id = v_user then raise exception 'Khud ko message nahi bhej sakte.' using errcode = '22023'; end if;
  if public.is_blocked(p_from_layer_id, p_to_layer_id) then
    raise exception 'Is Profile ko message nahi bhej sakte.' using errcode = '42501';
  end if;
  if v_text is not null and char_length(v_text) > 4000 then
    raise exception 'Message 4000 characters se chhota rakho.' using errcode = '22023';
  end if;

  -- Existing DM between these two Profiles?
  select c.id into v_conv
  from public.conversations c
  join public.conversation_members m1 on m1.conversation_id = c.id and m1.layer_id = p_from_layer_id
  join public.conversation_members m2 on m2.conversation_id = c.id and m2.layer_id = p_to_layer_id
  where c.kind = 'dm'
  limit 1;

  if v_conv is not null then
    select cm.request_status into v_my_status from public.conversation_members cm
    where cm.conversation_id = v_conv and cm.layer_id = p_from_layer_id;
    select cm.request_status into v_other_status from public.conversation_members cm
    where cm.conversation_id = v_conv and cm.layer_id = p_to_layer_id;

    if v_other_status = 'declined' then
      raise exception 'Is Profile ne Message Request accept nahi ki.' using errcode = '42501';
    end if;

    if v_other_status = 'accepted' and v_my_status = 'accepted' then
      if v_text is not null then
        insert into public.messages (conversation_id, sender_layer_id, text) values (v_conv, p_from_layer_id, v_text);
        update public.conversations c set updated_at = now() where c.id = v_conv;
      end if;
      return query select v_conv, 'accepted'::text;
      return;
    end if;

    if v_my_status = 'accepted' and v_other_status = 'pending' then
      select count(*) into v_count from public.messages m
      where m.conversation_id = v_conv and m.sender_layer_id = p_from_layer_id;
      if v_text is not null and v_count = 0 then
        insert into public.messages (conversation_id, sender_layer_id, text) values (v_conv, p_from_layer_id, v_text);
        update public.conversations c set updated_at = now() where c.id = v_conv;
      elsif v_text is not null then
        raise exception 'Message Request already bheji hui hai. Reply ka wait karo.' using errcode = '55000';
      end if;
      return query select v_conv, 'pending'::text;
      return;
    end if;

    raise exception 'Message Request pehle accept karo.' using errcode = '42501';
  end if;

  -- New conversation: target ki privacy policy check karo.
  select coalesce(ps.dm_policy, 'followers') into v_policy
  from public.privacy_settings ps where ps.user_id = v_target.user_id;
  v_policy := coalesce(v_policy, 'followers');

  if v_policy = 'nobody' then
    raise exception 'Is Profile ne messages band kar diye hain.' using errcode = '42501';
  elsif v_policy = 'everyone' then
    v_auto := true;
  elsif v_policy = 'followers' then
    v_auto := public.is_accepted_follower(p_from_layer_id, p_to_layer_id);
  end if;

  insert into public.conversations (kind, title, avatar_gradient, emoji)
  values ('dm', v_target.name, v_target.avatar_gradient, v_target.emoji)
  returning id into v_conv;

  insert into public.conversation_members (conversation_id, layer_id, request_status, last_read_at)
  values
    (v_conv, p_from_layer_id, 'accepted', now()),
    (v_conv, p_to_layer_id, case when v_auto then 'accepted' else 'pending' end, null);

  if v_text is not null then
    insert into public.messages (conversation_id, sender_layer_id, text) values (v_conv, p_from_layer_id, v_text);
    update public.conversations c set updated_at = now() where c.id = v_conv;
  end if;

  return query select v_conv, case when v_auto then 'accepted'::text else 'pending'::text end;
end;
$$;

create or replace function public.respond_message_request(p_conversation_id uuid, p_layer_id uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Ye Message Request aapki nahi hai.' using errcode = '42501'; end if;

  if coalesce(p_accept, false) then
    update public.conversation_members cm
       set request_status = 'accepted', last_read_at = now()
     where cm.conversation_id = p_conversation_id and cm.layer_id = p_layer_id and cm.request_status = 'pending';
    get diagnostics v_updated = row_count;
    if v_updated = 0 then raise exception 'Message Request nahi mili.' using errcode = 'P0002'; end if;
    return 'accepted';
  else
    update public.conversation_members cm
       set request_status = 'declined'
     where cm.conversation_id = p_conversation_id and cm.layer_id = p_layer_id and cm.request_status = 'pending';
    get diagnostics v_updated = row_count;
    if v_updated = 0 then raise exception 'Message Request nahi mili.' using errcode = 'P0002'; end if;
    return 'declined';
  end if;
end;
$$;

create or replace function public.send_message(p_conversation_id uuid, p_layer_id uuid, p_text text)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages%rowtype;
  v_text text := trim(coalesce(p_text, ''));
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if char_length(v_text) not between 1 and 4000 then
    raise exception 'Message 1-4000 characters ka hona chahiye.' using errcode = '22023';
  end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if not public.can_send_message(p_conversation_id, p_layer_id) then
    raise exception 'Is Chat mein message nahi bhej sakte. Message Request accept hone ka wait karo.' using errcode = '42501';
  end if;

  insert into public.messages (conversation_id, sender_layer_id, text)
  values (p_conversation_id, p_layer_id, v_text)
  returning * into v_msg;

  update public.conversations c set updated_at = now() where c.id = p_conversation_id;
  return v_msg;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid, p_layer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  update public.conversation_members cm
     set last_read_at = now()
   where cm.conversation_id = p_conversation_id and cm.layer_id = p_layer_id and cm.request_status = 'accepted';
end;
$$;

create or replace function public.chat_receipts(p_conversation_id uuid)
returns table (layer_id uuid, last_read_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select cm.layer_id,
         case
           when l.user_id = auth.uid() or coalesce(ps.read_receipts, false) then cm.last_read_at
           else null
         end as last_read_at
  from public.conversation_members cm
  join public.layers l on l.id = cm.layer_id
  left join public.privacy_settings ps on ps.user_id = l.user_id
  where cm.conversation_id = p_conversation_id
    and cm.request_status = 'accepted'
    and public.can_read_conversation(p_conversation_id);
$$;

create or replace function public.create_circle_chat(p_circle_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv uuid;
  v_name text;
  v_emoji text;
  v_gradient text;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.can_view_circle(p_circle_id) then raise exception 'Ye Circle aapki nahi hai.' using errcode = '42501'; end if;

  select c.id into v_conv from public.conversations c
  where c.circle_id = p_circle_id and c.kind = 'circle' limit 1;
  if v_conv is not null then return v_conv; end if;

  select c.name, c.emoji, c.gradient into v_name, v_emoji, v_gradient
  from public.circles c where c.id = p_circle_id;

  insert into public.conversations (kind, title, emoji, avatar_gradient, circle_id)
  values ('circle', v_name, v_emoji, v_gradient, p_circle_id)
  returning id into v_conv;

  insert into public.conversation_members (conversation_id, layer_id, request_status)
  select v_conv, cm.layer_id, 'accepted'
  from public.circle_members cm where cm.circle_id = p_circle_id
  on conflict (conversation_id, layer_id) do nothing;

  return v_conv;
end;
$$;

-- ---------------------------------------------------------------------------
-- I. RPCs: ANONYMOUS DISCUSSIONS + NOTIFICATIONS + DATA EXPORT
-- ---------------------------------------------------------------------------

create or replace function public.create_anonymous_thread(
  p_layer_id uuid,
  p_title text,
  p_body text default '',
  p_tag text default 'General'
)
returns public.threads
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thread public.threads%rowtype;
  v_alias text;
  v_color text;
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if char_length(v_title) not between 3 and 140 then
    raise exception 'Thread ka title 3-140 characters ka rakho.' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'Thread 4000 characters se chhota rakho.' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_tag, ''))) > 30 then
    raise exception 'Tag 30 characters se chhota rakho.' using errcode = '22023';
  end if;

  select a.alias, a.alias_color into v_alias, v_color from public.alias_pool a order by random() limit 1;
  if v_alias is null then
    v_alias := 'Anonymous';
    v_color := '#A78BFA';
  end if;

  insert into public.threads (author_alias, alias_color, title, body, tag)
  values (v_alias, v_color, v_title, v_body, coalesce(nullif(trim(coalesce(p_tag, '')), ''), 'General'))
  returning * into v_thread;

  -- Private author mapping (never returned to other users, protected by RLS).
  insert into public.thread_authors (thread_id, layer_id) values (v_thread.id, p_layer_id);

  return v_thread;
end;
$$;

create or replace function public.create_anonymous_reply(p_thread_id uuid, p_layer_id uuid, p_body text)
returns public.thread_replies
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thread public.threads%rowtype;
  v_reply public.thread_replies%rowtype;
  v_alias text;
  v_color text;
  v_body text := trim(coalesce(p_body, ''));
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;

  select * into v_thread from public.threads t where t.id = p_thread_id;
  if v_thread.id is null then raise exception 'Ye thread mila nahi.' using errcode = 'P0002'; end if;
  if v_thread.locked then
    raise exception 'Ye thread lock ho chuka hai. Ab naye replies nahi aa sakte.' using errcode = '55000';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'Reply 1-2000 characters ka hona chahiye.' using errcode = '22023';
  end if;

  -- Har thread/reply mein naya alias - is thread mein already use hua alias avoid karo.
  select a.alias, a.alias_color into v_alias, v_color
  from public.alias_pool a
  where not exists (select 1 from public.threads t where t.id = p_thread_id and t.author_alias = a.alias)
    and not exists (select 1 from public.thread_replies r where r.thread_id = p_thread_id and r.author_alias = a.alias)
  order by random()
  limit 1;
  if v_alias is null then
    select a.alias, a.alias_color into v_alias, v_color from public.alias_pool a order by random() limit 1;
  end if;
  if v_alias is null then
    v_alias := 'Anonymous';
    v_color := '#A78BFA';
  end if;

  insert into public.thread_replies (thread_id, author_alias, alias_color, body)
  values (p_thread_id, v_alias, v_color, v_body)
  returning * into v_reply;

  insert into public.thread_reply_authors (reply_id, layer_id) values (v_reply.id, p_layer_id);

  return v_reply;
end;
$$;

create or replace function public.toggle_thread_vote(p_thread_id uuid, p_layer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;

  if not exists (select 1 from public.threads t where t.id = p_thread_id) then
    raise exception 'Ye thread mila nahi.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.thread_votes tv where tv.thread_id = p_thread_id and tv.layer_id = p_layer_id) then
    delete from public.thread_votes tv where tv.thread_id = p_thread_id and tv.layer_id = p_layer_id;
    return false;
  end if;

  insert into public.thread_votes (thread_id, layer_id, value) values (p_thread_id, p_layer_id, 1)
  on conflict (thread_id, layer_id) do nothing;
  return true;
end;
$$;

create or replace function public.toggle_reply_vote(p_reply_id uuid, p_layer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  if not public.owns_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;

  if not exists (select 1 from public.thread_replies r where r.id = p_reply_id) then
    raise exception 'Ye reply mila nahi.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.thread_reply_votes rv where rv.reply_id = p_reply_id and rv.layer_id = p_layer_id) then
    delete from public.thread_reply_votes rv where rv.reply_id = p_reply_id and rv.layer_id = p_layer_id;
    return false;
  end if;

  insert into public.thread_reply_votes (reply_id, layer_id, value) values (p_reply_id, p_layer_id, 1)
  on conflict (reply_id, layer_id) do nothing;
  return true;
end;
$$;

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Login zaroori hai.' using errcode = '28000'; end if;
  update public.notifications n set read = true where n.user_id = auth.uid() and n.read = false;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.download_my_data()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'account', (
      select to_jsonb(a) from (
        select p.id, p.name, p.email, p.college, p.campus_verified, p.active_layer_id, p.onboarded, p.created_at
        from public.profiles p where p.id = auth.uid()
      ) a
    ),
    'privacy_settings', (select to_jsonb(ps) from public.privacy_settings ps where ps.user_id = auth.uid()),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.purpose)
      from public.consents c where c.user_id = auth.uid()
    ), '[]'::jsonb),
    'consent_history', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.changed_at)
      from public.consent_events e where e.user_id = auth.uid()
    ), '[]'::jsonb),
    'layers', coalesce((
      select jsonb_agg(to_jsonb(l) order by l.created_at)
      from public.layers l where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'posts', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.created_at)
      from public.posts p join public.layers l on l.id = p.layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'stories', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.created_at)
      from public.stories s join public.layers l on l.id = s.layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'circles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'circle', to_jsonb(c),
        'members', coalesce((
          select jsonb_agg(jsonb_build_object('layer_id', cm.layer_id, 'role', cm.role, 'joined_at', cm.joined_at))
          from public.circle_members cm where cm.circle_id = c.id
        ), '[]'::jsonb)
      ))
      from public.circles c where c.owner_id = auth.uid()
    ), '[]'::jsonb),
    'chats', coalesce((
      select jsonb_agg(jsonb_build_object(
        'conversation', to_jsonb(c),
        'my_layer_id', cm.layer_id,
        'request_status', cm.request_status,
        'messages', coalesce((
          select jsonb_agg(jsonb_build_object('sender_layer_id', m.sender_layer_id, 'text', m.text, 'created_at', m.created_at) order by m.created_at)
          from public.messages m where m.conversation_id = c.id
        ), '[]'::jsonb)
      ))
      from public.conversation_members cm
      join public.layers l on l.id = cm.layer_id and l.user_id = auth.uid()
      join public.conversations c on c.id = cm.conversation_id
    ), '[]'::jsonb),
    'saved_posts', coalesce((
      select jsonb_agg(ps.post_id)
      from public.post_saves ps join public.layers l on l.id = ps.layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'anonymous_threads', coalesce((
      select jsonb_agg(jsonb_build_object('thread', to_jsonb(t), 'alias', t.author_alias))
      from public.threads t
      join public.thread_authors ta on ta.thread_id = t.id
      join public.layers l on l.id = ta.layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'anonymous_replies', coalesce((
      select jsonb_agg(jsonb_build_object('reply', to_jsonb(r), 'alias', r.author_alias))
      from public.thread_replies r
      join public.thread_reply_authors ra on ra.reply_id = r.id
      join public.layers l on l.id = ra.layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at)
      from public.notifications n where n.user_id = auth.uid()
    ), '[]'::jsonb),
    'reports_submitted', coalesce((
      select jsonb_agg(to_jsonb(rp) order by rp.created_at)
      from public.reports rp join public.layers l on l.id = rp.reporter_layer_id
      where l.user_id = auth.uid()
    ), '[]'::jsonb),
    'device_sessions', coalesce((
      select jsonb_agg(to_jsonb(ds) order by ds.last_active_at)
      from public.device_sessions ds where ds.user_id = auth.uid()
    ), '[]'::jsonb)
  );
$$;
