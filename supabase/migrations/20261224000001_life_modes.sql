-- ============================================================================
-- NOVA - 20261224000001_life_modes.sql
-- LIFE MODES: one account, many independent social identities.
--
-- Design
--  * Each mode is a first-class row in public.life_modes that points at its
--    own public.layers row (the mode-specific profile/identity).
--  * Existing layers are adopted (public campus/creator -> campus/creator,
--    everything else -> friends) and every existing account receives the
--    four default modes if they are missing.
--  * All content stays keyed by layer_id, so RLS can isolate each mode.
--  * SECRET mode never exposes a named profile or named posts. Its public
--    surface is the existing anonymous threads module.
--  * Writes that publish or send as a mode require the active mode layer.
--  * Notifications are scoped to the recipient mode layer.
--  * Cross-mode sharing is explicit (p_confirmed = true), opt-in and never
--    applies to circle-only content.
--
-- Idempotent: safe to run more than once. Nothing here deletes user content.
-- ============================================================================

-- 1. SCHEMA TWEAKS -----------------------------------------------------------

-- 1a. One account -> many mode profiles.
drop index if exists public.layers_user_id_key;
create index if not exists layers_user_idx on public.layers (user_id);

-- 1b. Private profiles may opt in to being discoverable (so friends can send
--     follow requests). Content stays follower-gated by the helpers below.
alter table public.layers drop constraint if exists layers_private_policy;

-- 1c. Mode records.
create table if not exists public.life_modes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  layer_id uuid not null unique references public.layers(id) on delete cascade,
  kind text not null check (kind in ('friends', 'campus', 'creator', 'secret', 'custom')),
  name text not null check (char_length(name) between 1 and 32),
  icon text not null default '✨' check (char_length(icon) <= 8),
  accent text not null default 'violet' check (char_length(accent) <= 20),
  description text not null default '' check (char_length(description) <= 160),
  deactivated boolean not null default false,
  preferences jsonb not null default
    '{"feedSort":"foryou","discovery":true,"showFollowerCount":true,"discoveryInterests":[]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists life_modes_user_idx on public.life_modes (user_id, created_at);
create index if not exists life_modes_layer_idx on public.life_modes (layer_id);
create index if not exists life_modes_kind_idx on public.life_modes (user_id, kind);

drop trigger if exists on_life_mode_updated on public.life_modes;
create trigger on_life_mode_updated
  before update on public.life_modes
  for each row execute function public.set_updated_at();

-- 1d. Notifications belong to one recipient mode layer.
alter table public.notifications
  add column if not exists recipient_layer_id uuid references public.layers(id) on delete cascade;
create index if not exists notifications_recipient_layer_idx
  on public.notifications (recipient_layer_id, created_at desc);

-- 1e. Explicit cross-mode share provenance.
alter table public.posts
  add column if not exists shared_from_post_id uuid references public.posts(id) on delete set null;
create unique index if not exists posts_shared_once_idx
  on public.posts (layer_id, shared_from_post_id)
  where shared_from_post_id is not null;

-- 2. MODE HELPERS ------------------------------------------------------------

create or replace function public.layer_mode_kind(p_layer_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select lm.kind from public.life_modes lm where lm.layer_id = p_layer_id),
    (select case
              when l.privacy = 'public' and l.discoverable then
                case when l.verified_campus then 'campus' else 'creator' end
              else 'friends'
            end
       from public.layers l where l.id = p_layer_id),
    'friends'
  );
$$;

create or replace function public.layer_mode_deactivated(p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.life_modes lm
    where lm.layer_id = p_layer_id and lm.deactivated = true
  );
$$;

create or replace function public.mode_public_identity(p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.layers l
    where l.id = p_layer_id
      and l.privacy = 'public'
      and l.discoverable = true
      and public.layer_mode_kind(p_layer_id) in ('campus', 'creator', 'custom')
      and not public.layer_mode_deactivated(p_layer_id)
  );
$$;

create or replace function public.owns_active_layer(p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_layer_id is not null
    and p_layer_id = public.active_layer_for(auth.uid())
    and public.owns_layer(p_layer_id);
$$;

create or replace function public.active_layer_for(p_user_id uuid default auth.uid())
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select l.id
       from public.profiles p
       join public.layers l on l.id = p.active_layer_id and l.user_id = p.id
       left join public.life_modes lm on lm.layer_id = l.id
      where p.id = p_user_id and not coalesce(lm.deactivated, false)
      limit 1),
    (select l.id
       from public.layers l
       join public.life_modes lm on lm.layer_id = l.id
      where l.user_id = p_user_id and not lm.deactivated
      order by (lm.kind = 'friends') desc, l.is_default desc, l.created_at asc
      limit 1),
    (select l.id
       from public.layers l
      where l.user_id = p_user_id
      order by l.is_default desc, l.created_at asc
      limit 1)
  );
$$;

-- 3. MODE-AWARE VISIBILITY HELPERS -------------------------------------------

create or replace function public.can_view_layer_profile(p_viewer_layer_id uuid, p_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.layers target
    where target.id = p_layer_id
      and (
        target.user_id = auth.uid()
        or (
          p_viewer_layer_id is not null
          and public.owns_layer(p_viewer_layer_id)
          and public.layer_mode_kind(p_viewer_layer_id) <> 'secret'
          and public.layer_mode_kind(p_layer_id) <> 'secret'
          and not public.layer_mode_deactivated(p_layer_id)
          and not public.is_blocked(p_viewer_layer_id, p_layer_id)
          and (
            (target.discoverable = true and public.layer_mode_kind(p_layer_id) in ('campus', 'creator', 'custom'))
            or public.is_accepted_follower(p_viewer_layer_id, p_layer_id)
          )
        )
      )
  );
$$;

-- Can the viewer layer see posts/stories addressed to followers by author?
create or replace function public.can_view_author_content(p_viewer_layer_id uuid, p_author_layer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.layers author
    where author.id = p_author_layer_id
      and (
        (author.user_id = auth.uid() and p_viewer_layer_id = author.id)
        or (
          p_viewer_layer_id is not null
          and public.owns_layer(p_viewer_layer_id)
          and public.layer_mode_kind(p_viewer_layer_id) <> 'secret'
          and public.layer_mode_kind(p_author_layer_id) <> 'secret'
          and not public.layer_mode_deactivated(p_author_layer_id)
          and not public.is_blocked(p_viewer_layer_id, p_author_layer_id)
          and public.can_view_layer_profile(p_viewer_layer_id, p_author_layer_id)
          and (
            public.is_accepted_follower(p_viewer_layer_id, p_author_layer_id)
            or public.mode_public_identity(p_author_layer_id)
          )
        )
      )
  );
$$;

create or replace function public.can_view_thread(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.layer_mode_kind(public.active_layer_for(auth.uid())) = 'secret'
    or exists (
      select 1 from public.thread_authors ta
      where ta.thread_id = p_thread_id
        and public.owns_layer(ta.layer_id)
    );
$$;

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
    where p.id = p_post_id
      and (
        case p.audience
          when 'circle' then
            (
              exists (
                select 1 from public.layers l
                where l.id = p.layer_id and l.user_id = auth.uid() and p.layer_id = p_viewer_layer_id
              )
              or (
                p.circle_id is not null
                and p_viewer_layer_id is not null
                and public.owns_layer(p_viewer_layer_id)
                and public.layer_mode_kind(p_viewer_layer_id) <> 'secret'
                and not public.is_blocked(p_viewer_layer_id, p.layer_id)
                and public.is_circle_member(p.circle_id, p_viewer_layer_id)
              )
            )
          else
            public.can_view_author_content(p_viewer_layer_id, p.layer_id)
        end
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
      and public.owns_active_layer(p_commenter_layer_id)
      and public.layer_mode_kind(p_commenter_layer_id) <> 'secret'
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
    where s.id = p_story_id
      and s.expires_at > now()
      and (
        case s.audience
          when 'circle' then
            (
              exists (
                select 1 from public.layers l
                where l.id = s.layer_id and l.user_id = auth.uid() and s.layer_id = p_viewer_layer_id
              )
              or (
                s.circle_id is not null
                and p_viewer_layer_id is not null
                and public.owns_layer(p_viewer_layer_id)
                and public.layer_mode_kind(p_viewer_layer_id) <> 'secret'
                and not public.is_blocked(p_viewer_layer_id, s.layer_id)
                and public.is_circle_member(s.circle_id, p_viewer_layer_id)
              )
            )
          else
            public.can_view_author_content(p_viewer_layer_id, s.layer_id)
        end
      )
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
    select 1
    from public.circles c
    where c.id = p_circle_id
      and exists (
        select 1 from public.circle_members cm
        where cm.circle_id = c.id
          and cm.layer_id = public.active_layer_for(auth.uid())
      )
  );
$$;

-- Conversations and read receipts are scoped to the active mode layer.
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
      and cm.layer_id = public.active_layer_for(auth.uid())
      and cm.request_status in ('pending', 'accepted')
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
      and cm.layer_id = public.active_layer_for(auth.uid())
      and cm.request_status in ('pending', 'accepted')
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
  if not public.owns_active_layer(p_layer_id) then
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

-- 4. MODE HANDLE GENERATION + DEFAULT MODES ---------------------------------

create or replace function public.unique_mode_handle(p_base text, p_suffix text default null)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_base text;
  v_suffix text := '';
  v_try text;
  v_i integer := 0;
begin
  v_base := lower(regexp_replace(coalesce(p_base, ''), '[^a-zA-Z0-9]+', '.', 'g'));
  v_base := trim(both '.' from trim(both '@' from v_base));
  if length(v_base) < 2 then
    v_base := 'nova';
  end if;
  if p_suffix is not null and length(trim(p_suffix)) > 0 then
    v_suffix := '.' || lower(regexp_replace(p_suffix, '[^a-zA-Z0-9]+', '', 'g'));
  end if;
  v_base := left(v_base, greatest(2, 30 - length(v_suffix)));
  v_try := '@' || v_base || v_suffix;
  while exists (select 1 from public.layers l where lower(l.handle) = v_try) loop
    v_i := v_i + 1;
    v_try := '@' || left(v_base, greatest(2, 28 - length(v_suffix))) || v_suffix || v_i::text;
  end loop;
  return v_try;
end;
$$;

create or replace function public.ensure_default_modes(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_existing public.layers%rowtype;
  v_kind text;
  v_layer_id uuid;
  v_base text;
  v_name text;
  v_handle text;
  v_bio text;
  v_emoji text;
  v_grad text;
  v_privacy text;
  v_join text;
  v_disc boolean;
  v_tagline text;
  v_mode_name text;
  v_mode_icon text;
  v_mode_accent text;
  v_mode_desc text;
  v_pseudonym text;
  v_initials text;
  v_interests text[];
begin
  select * into v_profile from public.profiles where id = p_user;
  if v_profile.id is null then
    return;
  end if;
  if not v_profile.onboarded and not exists (select 1 from public.layers l where l.user_id = p_user) then
    return;
  end if;

  select l.* into v_existing
  from public.layers l
  join public.life_modes lm on lm.layer_id = l.id
  where l.user_id = p_user and lm.kind = 'friends'
  order by l.created_at
  limit 1;

  if v_existing.id is null then
    select l.* into v_existing
    from public.layers l
    where l.user_id = p_user
    order by l.is_default desc, l.created_at
    limit 1;
  end if;

  v_base := coalesce(nullif(trim(both '@' from coalesce(v_existing.handle, '')), ''), '');
  if length(v_base) < 2 then
    v_base := coalesce(nullif(trim(both '.' from regexp_replace(lower(split_part(coalesce(v_profile.name, ''), ' ', 1)), '[^a-z0-9]+', '.', 'g')), ''), 'nova');
  end if;
  if length(v_base) < 2 then
    v_base := 'nova';
  end if;
  v_interests := coalesce(v_existing.interests, '{}');

  foreach v_kind in array array['friends', 'campus', 'creator', 'secret'] loop
    if exists (select 1 from public.life_modes lm where lm.user_id = p_user and lm.kind = v_kind) then
      continue;
    end if;

    if v_kind = 'friends' then
      v_mode_name := 'Friends'; v_mode_icon := '🌙'; v_mode_accent := 'violet';
      v_mode_desc := 'Personal life, approved friends aur close-circle moments.';
      v_name := coalesce(nullif(v_existing.name, ''), nullif(split_part(coalesce(v_profile.name, ''), ' ', 1), ''), 'Friends');
      v_handle := public.unique_mode_handle(v_base, 'friends');
      v_bio := 'Personal profile - apne logon ke liye. 🌙';
      v_emoji := '🌙'; v_grad := 'from-violet-500 via-fuchsia-500 to-pink-500';
      v_privacy := 'private'; v_join := 'approval'; v_disc := false; v_tagline := 'Personal - Private Profile';
    elsif v_kind = 'campus' then
      v_mode_name := 'Campus'; v_mode_icon := '🎓'; v_mode_accent := 'sky';
      v_mode_desc := 'College, classmates, campus events aur student networking.';
      v_name := coalesce(nullif(v_existing.name, ''), nullif(split_part(coalesce(v_profile.name, ''), ' ', 1), ''), 'Campus');
      v_handle := public.unique_mode_handle(v_base, 'campus');
      v_bio := 'Campus life, classes aur events. 🎓';
      v_emoji := '🎓'; v_grad := 'from-sky-400 via-blue-500 to-indigo-600';
      v_privacy := 'public'; v_join := 'open'; v_disc := true; v_tagline := 'Campus Profile';
    elsif v_kind = 'creator' then
      v_mode_name := 'Creator'; v_mode_icon := '✨'; v_mode_accent := 'pink';
      v_mode_desc := 'Public creator profile - kaam, projects, photos aur videos.';
      v_name := coalesce(nullif(v_existing.name, ''), nullif(split_part(coalesce(v_profile.name, ''), ' ', 1), ''), 'Creator');
      v_handle := public.unique_mode_handle(v_base, 'creator');
      v_bio := 'Kaam, projects aur ideas - public creator profile. ✨';
      v_emoji := '✨'; v_grad := 'from-fuchsia-500 via-pink-500 to-rose-500';
      v_privacy := 'public'; v_join := 'open'; v_disc := true; v_tagline := 'Creator · Discover mein dikhta hai';
    else
      v_mode_name := 'Secret'; v_mode_icon := '🎭'; v_mode_accent := 'slate';
      v_mode_desc := 'Gumnaam pehchaan - anonymous discussions, questions aur polls.';
      select a.alias into v_pseudonym from public.alias_pool a order by random() limit 1;
      v_name := coalesce(nullif(v_pseudonym, ''), 'Gumnaam');
      v_handle := public.unique_mode_handle('gumnaam.' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6), null);
      v_bio := 'Gumnaam pehchaan - sirf anonymous discussions ke liye.';
      v_emoji := '🎭'; v_grad := 'from-slate-500 via-slate-600 to-slate-800';
      v_privacy := 'private'; v_join := 'invite'; v_disc := false; v_tagline := 'Secret · Anonymous';
    end if;

    select coalesce(string_agg(upper(left(w, 1)), ''), 'N') into v_initials
    from (
      select unnest(regexp_split_to_array(v_name, '[^A-Za-z0-9]+')) as w
      limit 2
    ) s
    where length(w) > 0;

    insert into public.layers (
      user_id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
      privacy, join_policy, discoverable, interests, verified_campus, is_default, tagline
    ) values (
      p_user, left(v_name, 60), v_handle, v_bio, v_emoji, coalesce(nullif(v_initials, ''), 'N'),
      v_grad, v_grad, v_privacy, v_join, v_disc, v_interests, false, false, v_tagline
    )
    returning id into v_layer_id;

    insert into public.life_modes (
      user_id, layer_id, kind, name, icon, accent, description, preferences
    ) values (
      p_user, v_layer_id, v_kind, v_mode_name, v_mode_icon, v_mode_accent, v_mode_desc,
      jsonb_build_object(
        'feedSort', 'foryou',
        'discovery', v_disc,
        'showFollowerCount', true,
        'discoveryInterests', to_jsonb(v_interests)
      )
    )
    on conflict (layer_id) do nothing;
  end loop;
end;
$$;

-- 5. EXISTING DATA ADOPTION --------------------------------------------------

-- 5a. Adopt every existing layer into a mode.
insert into public.life_modes (user_id, layer_id, kind, name, icon, accent, description, preferences)
select
  l.user_id,
  l.id,
  case
    when l.privacy = 'public' and l.discoverable = true and l.verified_campus = true then 'campus'
    when l.privacy = 'public' and l.discoverable = true then 'creator'
    else 'friends'
  end as kind,
  case
    when l.privacy = 'public' and l.discoverable = true and l.verified_campus = true then 'Campus'
    when l.privacy = 'public' and l.discoverable = true then 'Creator'
    else 'Friends'
  end as name,
  case
    when l.privacy = 'public' and l.discoverable = true and l.verified_campus = true then '🎓'
    when l.privacy = 'public' and l.discoverable = true then '✨'
    else '🌙'
  end as icon,
  case
    when l.privacy = 'public' and l.discoverable = true and l.verified_campus = true then 'sky'
    when l.privacy = 'public' and l.discoverable = true then 'pink'
    else 'violet'
  end as accent,
  case
    when l.privacy = 'public' and l.discoverable = true and l.verified_campus = true then 'College, classmates, campus events aur student networking.'
    when l.privacy = 'public' and l.discoverable = true then 'Public creator profile - kaam, projects, photos aur videos.'
    else 'Personal life, approved friends aur close-circle moments.'
  end as description,
  jsonb_build_object(
    'feedSort', 'foryou',
    'discovery', l.discoverable,
    'showFollowerCount', true,
    'discoveryInterests', to_jsonb(coalesce(l.interests, '{}'::text[]))
  )
from public.layers l
on conflict (layer_id) do nothing;

-- 5b. Every onboarded account gets all four default modes.
do $$
declare
  r record;
begin
  for r in select id from public.profiles loop
    perform public.ensure_default_modes(r.id);
  end loop;
end;
$$;

-- 5c. Backfill notification ownership to the Friends mode (or first mode).
update public.notifications n
   set recipient_layer_id = coalesce(
     (select lm.layer_id from public.life_modes lm
       where lm.user_id = n.user_id and lm.kind = 'friends'
       order by lm.created_at limit 1),
     (select lm.layer_id from public.life_modes lm
       where lm.user_id = n.user_id order by lm.created_at limit 1)
   )
 where n.recipient_layer_id is null;

-- 6. MODE-AWARE TRIGGERS -----------------------------------------------------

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
        insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body)
        values (
          v_target_user, new.follower_layer_id, new.followed_layer_id, 'follow', 'Naya follow request',
          format('%s (%s) aapke "%s" Profile ko follow karna chahte hain.',
                 coalesce(v_actor_name, 'Koi Profile'), coalesce(v_actor_handle, ''), v_target_name)
        );
      else
        insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body)
        values (
          v_target_user, new.follower_layer_id, new.followed_layer_id, 'follow', 'Naya follower',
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
        insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body)
        values (
          v_actor_user, new.followed_layer_id, new.follower_layer_id, 'follow', 'Follow request accepted',
          format('"%s" (%s) ne aapki follow request accept kar li.', v_target_name, coalesce(v_target_handle, ''))
        );
      end if;
    end if;
  end if;

  return null;
end;
$$;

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
      insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body, post_id)
      values (
        v_author_user, new.layer_id, v_post.layer_id, 'like',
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
      insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body, post_id)
      values (
        v_author_user, new.layer_id, v_post.layer_id, 'comment',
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

create or replace function public.notify_thread_reply_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thread public.threads%rowtype;
  v_author_user uuid;
  v_author_layer uuid;
  v_reply_user uuid;
begin
  select t.* into v_thread
  from public.thread_replies r
  join public.threads t on t.id = r.thread_id
  where r.id = new.reply_id;

  select l.user_id, l.id into v_author_user, v_author_layer
  from public.thread_authors ta
  join public.layers l on l.id = ta.layer_id
  where ta.thread_id = v_thread.id
  limit 1;

  select l.user_id into v_reply_user from public.layers l where l.id = new.layer_id;

  if v_thread.id is not null and v_author_user is not null and v_author_user is distinct from v_reply_user then
    insert into public.notifications (user_id, recipient_layer_id, type, title, body, thread_id)
    values (
      v_author_user, v_author_layer, 'discussion',
      'Aapke Anonymous thread par naya reply aaya',
      format('"%s" - ab %s replies hain.', left(v_thread.title, 80), v_thread.replies_count),
      v_thread.id
    );
  end if;

  return null;
end;
$$;

-- 7. RPCs: ONBOARDING + MODE MANAGEMENT --------------------------------------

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
  p_emoji text default '🌙',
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
  v_existing public.layers%rowtype;
  v_layer public.layers%rowtype;
begin
  if v_user is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = v_user
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Pehle apna email verify karo, phir Profile complete karo.' using errcode = '28000';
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

  -- Re-running onboarding updates the Friends mode profile when it exists.
  select l.* into v_existing
  from public.layers l
  join public.life_modes lm on lm.layer_id = l.id
  where l.user_id = v_user and lm.kind = 'friends'
  order by l.created_at
  limit 1;

  if exists (
    select 1 from public.layers l
    where lower(l.handle) = v_handle
      and l.user_id <> v_user
      and (v_existing.id is null or l.id <> v_existing.id)
  ) then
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

  select coalesce(string_agg(upper(left(w, 1)), ''), 'N') into v_initials
  from (select unnest(regexp_split_to_array(v_layer_name, '[^A-Za-z0-9]+')) as w limit 2) s
  where length(w) > 0;

  if v_existing.id is not null then
    update public.layers l
       set name = v_layer_name,
           handle = v_handle,
           bio = v_bio,
           emoji = coalesce(nullif(p_emoji, ''), '🌙'),
           initials = coalesce(nullif(v_initials, ''), 'N'),
           avatar_gradient = coalesce(nullif(p_avatar_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
           cover_gradient = coalesce(nullif(p_cover_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
           privacy = v_privacy,
           join_policy = v_join_policy,
           discoverable = v_discoverable,
           interests = v_interests,
           tagline = case when v_privacy = 'private' then 'Personal - Private Profile' else 'Public Profile' end,
           updated_at = now()
     where l.id = v_existing.id
    returning * into v_layer;
  else
    insert into public.layers (
      user_id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
      privacy, join_policy, discoverable, interests, verified_campus, is_default, tagline
    ) values (
      v_user, v_layer_name, v_handle, v_bio, coalesce(nullif(p_emoji, ''), '🌙'), coalesce(nullif(v_initials, ''), 'N'),
      coalesce(nullif(p_avatar_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
      coalesce(nullif(p_cover_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
      v_privacy, v_join_policy, v_discoverable, v_interests, false, true,
      case when v_privacy = 'private' then 'Personal - Private Profile' else 'Public Profile' end
    )
    returning * into v_layer;

    insert into public.life_modes (
      user_id, layer_id, kind, name, icon, accent, description, preferences
    ) values (
      v_user, v_layer.id, 'friends', 'Friends', '🌙', 'violet',
      'Personal life, approved friends aur close-circle moments.',
      jsonb_build_object(
        'feedSort', 'foryou',
        'discovery', v_discoverable,
        'showFollowerCount', true,
        'discoveryInterests', to_jsonb(v_interests)
      )
    )
    on conflict (layer_id) do nothing;
  end if;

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

  perform public.ensure_default_modes(v_user);

  return v_layer;
end;
$$;

create or replace function public.switch_life_mode(p_mode_id uuid)
returns public.life_modes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode public.life_modes%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  select * into v_mode from public.life_modes lm
   where lm.id = p_mode_id and lm.user_id = auth.uid();
  if v_mode.id is null then
    raise exception 'Ye mode aapka nahi hai.' using errcode = '42501';
  end if;
  if v_mode.deactivated then
    raise exception 'Ye mode deactivate ho chuka hai.' using errcode = '42501';
  end if;
  update public.profiles p
     set active_layer_id = v_mode.layer_id, updated_at = now()
   where p.id = auth.uid();
  return v_mode;
end;
$$;

create or replace function public.create_life_mode(
  p_name text,
  p_icon text default '✨',
  p_accent text default 'violet',
  p_description text default '',
  p_layer_name text default null,
  p_handle text default null,
  p_bio text default '',
  p_privacy text default 'private'
)
returns public.life_modes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := trim(coalesce(p_name, ''));
  v_layer_name text;
  v_handle text;
  v_bio text := trim(coalesce(p_bio, ''));
  v_privacy text := coalesce(nullif(p_privacy, ''), 'private');
  v_profile public.profiles%rowtype;
  v_layer public.layers%rowtype;
  v_mode public.life_modes%rowtype;
  v_count integer;
  v_base text;
  v_initials text;
  v_disc boolean;
begin
  if v_user is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  if char_length(v_name) not between 1 and 32 then
    raise exception 'Mode ka naam 1-32 characters ka rakho.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_description, '')) > 160 then
    raise exception 'Mode description 160 characters se chhota rakho.' using errcode = '22023';
  end if;
  if v_privacy not in ('private', 'public') then
    raise exception 'Profile privacy private ya public honi chahiye.' using errcode = '22023';
  end if;
  if char_length(v_bio) > 240 then
    raise exception 'Bio 240 characters se chhota rakho.' using errcode = '22023';
  end if;

  select count(*) into v_count from public.life_modes lm
   where lm.user_id = v_user and lm.kind = 'custom';
  if v_count >= 8 then
    raise exception 'Maximum 8 custom modes bana sakte ho.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = v_user;
  if v_profile.id is null then
    raise exception 'Pehle onboarding complete karo.' using errcode = '42501';
  end if;

  v_layer_name := left(trim(coalesce(p_layer_name, '')), 60);
  if v_layer_name = '' then
    v_layer_name := v_name;
  end if;

  v_handle := lower(trim(coalesce(p_handle, '')));
  if v_handle <> '' then
    if left(v_handle, 1) <> '@' then
      v_handle := '@' || v_handle;
    end if;
    if v_handle !~ '^@[a-z0-9._]{2,30}$' then
      raise exception 'Handle sirf letters, numbers, dot aur underscore se banta hai (2-30 characters).' using errcode = '22023';
    end if;
    if exists (select 1 from public.layers l where lower(l.handle) = v_handle) then
      raise exception 'Ye handle already liya hua hai. Koi dusra handle try karo.' using errcode = '23505';
    end if;
  else
    select l.handle into v_base from public.layers l
     where l.user_id = v_user
     order by l.is_default desc, l.created_at
     limit 1;
    v_base := coalesce(nullif(trim(both '@' from coalesce(v_base, '')), ''), 'nova');
    v_handle := public.unique_mode_handle(v_base, 'mode');
  end if;

  v_disc := (v_privacy = 'public');

  select coalesce(string_agg(upper(left(w, 1)), ''), 'N') into v_initials
  from (select unnest(regexp_split_to_array(v_layer_name, '[^A-Za-z0-9]+')) as w limit 2) s
  where length(w) > 0;

  insert into public.layers (
    user_id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
    privacy, join_policy, discoverable, interests, verified_campus, is_default, tagline
  ) values (
    v_user, v_layer_name, v_handle,
    coalesce(nullif(v_bio, ''), v_name || ' mode profile'),
    coalesce(nullif(trim(p_icon), ''), '✨'),
    coalesce(nullif(v_initials, ''), 'N'),
    'from-violet-500 via-fuchsia-500 to-pink-500',
    'from-violet-500 via-fuchsia-500 to-pink-500',
    v_privacy,
    case when v_privacy = 'private' then 'approval' else 'open' end,
    v_disc,
    '{}',
    false,
    false,
    case when v_privacy = 'private' then 'Custom mode - Private Profile' else 'Custom mode - Public Profile' end
  )
  returning * into v_layer;

  insert into public.life_modes (
    user_id, layer_id, kind, name, icon, accent, description, preferences
  ) values (
    v_user, v_layer.id, 'custom', left(v_name, 32),
    coalesce(nullif(trim(p_icon), ''), '✨'),
    coalesce(nullif(trim(p_accent), ''), 'violet'),
    left(trim(coalesce(p_description, '')), 160),
    jsonb_build_object(
      'feedSort', 'foryou',
      'discovery', v_disc,
      'showFollowerCount', true,
      'discoveryInterests', '[]'::jsonb
    )
  )
  returning * into v_mode;

  return v_mode;
end;
$$;

create or replace function public.update_life_mode(
  p_mode_id uuid,
  p_name text default null,
  p_icon text default null,
  p_accent text default null,
  p_description text default null,
  p_preferences jsonb default null
)
returns public.life_modes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode public.life_modes%rowtype;
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  select * into v_mode from public.life_modes lm
   where lm.id = p_mode_id and lm.user_id = auth.uid()
   for update;
  if v_mode.id is null then
    raise exception 'Ye mode aapka nahi hai.' using errcode = '42501';
  end if;

  v_name := case when p_name is null then v_mode.name else trim(p_name) end;
  if char_length(v_name) not between 1 and 32 then
    raise exception 'Mode ka naam 1-32 characters ka rakho.' using errcode = '22023';
  end if;
  if p_description is not null and char_length(p_description) > 160 then
    raise exception 'Mode description 160 characters se chhota rakho.' using errcode = '22023';
  end if;
  if p_preferences is not null and jsonb_typeof(p_preferences) <> 'object' then
    raise exception 'Mode preferences object honi chahiye.' using errcode = '22023';
  end if;

  -- Only names/icons/accents/description/preferences are editable here;
  -- profile fields live on public.layers and are edited via normal updates.
  update public.life_modes lm
     set name = v_name,
         icon = coalesce(nullif(trim(coalesce(p_icon, '')), ''), lm.icon),
         accent = coalesce(nullif(trim(coalesce(p_accent, '')), ''), lm.accent),
         description = case when p_description is null then lm.description else trim(p_description) end,
         preferences = case when p_preferences is null then lm.preferences else (lm.preferences || p_preferences) end,
         updated_at = now()
   where lm.id = v_mode.id
  returning * into v_mode;

  return v_mode;
end;
$$;

create or replace function public.deactivate_life_mode(p_mode_id uuid, p_deactivated boolean default true)
returns public.life_modes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode public.life_modes%rowtype;
  v_fallback uuid;
begin
  if auth.uid() is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  select * into v_mode from public.life_modes lm
   where lm.id = p_mode_id and lm.user_id = auth.uid()
   for update;
  if v_mode.id is null then
    raise exception 'Ye mode aapka nahi hai.' using errcode = '42501';
  end if;
  if v_mode.kind <> 'custom' then
    raise exception 'Default modes ko deactivate nahi kar sakte.' using errcode = '42501';
  end if;

  if coalesce(p_deactivated, true) then
    select p.active_layer_id into v_fallback from public.profiles p where p.id = auth.uid();
    if v_fallback = v_mode.layer_id then
      select l.id into v_fallback
      from public.layers l
      join public.life_modes lm on lm.layer_id = l.id
      where l.user_id = auth.uid() and not lm.deactivated and lm.id <> v_mode.id and lm.kind = 'friends'
      order by l.created_at limit 1;
      if v_fallback is null then
        select l.id into v_fallback
        from public.layers l
        join public.life_modes lm on lm.layer_id = l.id
        where l.user_id = auth.uid() and not lm.deactivated and lm.id <> v_mode.id and lm.kind <> 'secret'
        order by l.created_at limit 1;
      end if;
      if v_fallback is not null then
        update public.profiles p set active_layer_id = v_fallback, updated_at = now() where p.id = auth.uid();
      end if;
    end if;
  end if;

  update public.life_modes lm
     set deactivated = coalesce(p_deactivated, true), updated_at = now()
   where lm.id = v_mode.id
  returning * into v_mode;

  return v_mode;
end;
$$;

create or replace function public.delete_life_mode(p_mode_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode public.life_modes%rowtype;
  v_fallback uuid;
begin
  if auth.uid() is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  select * into v_mode from public.life_modes lm
   where lm.id = p_mode_id and lm.user_id = auth.uid()
   for update;
  if v_mode.id is null then
    raise exception 'Ye mode aapka nahi hai.' using errcode = '42501';
  end if;
  if v_mode.kind <> 'custom' then
    raise exception 'Default modes delete nahi kar sakte.' using errcode = '42501';
  end if;

  select l.id into v_fallback
  from public.layers l
  join public.life_modes lm on lm.layer_id = l.id
  where l.user_id = auth.uid() and lm.id <> v_mode.id and not lm.deactivated and lm.kind = 'friends'
  order by l.created_at limit 1;
  if v_fallback is null then
    select l.id into v_fallback
    from public.layers l
    join public.life_modes lm on lm.layer_id = l.id
    where l.user_id = auth.uid() and lm.id <> v_mode.id and not lm.deactivated and lm.kind <> 'secret'
    order by l.created_at limit 1;
  end if;
  if v_fallback is not null then
    update public.profiles p set active_layer_id = v_fallback, updated_at = now() where p.id = auth.uid();
  end if;

  -- Deleting the layer cascades to its mode row and all mode-owned content.
  delete from public.layers l where l.id = v_mode.layer_id;
end;
$$;

-- Explicit, confirmed cross-mode sharing. Never applies to circle-only posts
-- and never targets SECRET mode.
create or replace function public.cross_post(
  p_post_id uuid,
  p_target_layer_id uuid,
  p_confirmed boolean default false
)
returns public.posts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source public.posts%rowtype;
  v_new public.posts%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Login zaroori hai.' using errcode = '28000';
  end if;
  if p_confirmed is not true then
    raise exception 'Cross-mode share ke liye confirmation zaroori hai.' using errcode = '22023';
  end if;

  select * into v_source from public.posts p where p.id = p_post_id;
  if v_source.id is null then
    raise exception 'Ye Post mili nahi.' using errcode = 'P0002';
  end if;
  if not public.owns_layer(v_source.layer_id) then
    raise exception 'Sirf apni Post share kar sakte ho.' using errcode = '42501';
  end if;
  if v_source.audience = 'circle' then
    raise exception 'Circle-only Post doosre mode par share nahi ho sakti.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(v_source.layer_id) = 'secret' then
    raise exception 'Secret mode ki content share nahi ho sakti.' using errcode = '42501';
  end if;
  if p_target_layer_id = v_source.layer_id then
    raise exception 'Source aur target mode alag hone chahiye.' using errcode = '22023';
  end if;
  if not public.owns_layer(p_target_layer_id) then
    raise exception 'Target mode aapka nahi hai.' using errcode = '42501';
  end if;
  if public.layer_mode_deactivated(p_target_layer_id) then
    raise exception 'Target mode deactivate ho chuka hai.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(p_target_layer_id) = 'secret' then
    raise exception 'Secret mode par named Post share nahi ho sakti.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.posts p
    where p.layer_id = p_target_layer_id and p.shared_from_post_id = v_source.id
  ) then
    raise exception 'Ye Post is mode par pehle se shared hai.' using errcode = '23505';
  end if;

  insert into public.posts (
    layer_id, caption, image_url, video_url, image_alt, gradient, audience,
    circle_id, location, interests, shared_from_post_id
  ) values (
    p_target_layer_id, v_source.caption, v_source.image_url, v_source.video_url,
    v_source.image_alt, v_source.gradient, 'followers', null,
    v_source.location, v_source.interests, v_source.id
  )
  returning * into v_new;

  return v_new;
end;
$$;

-- 8. MODE-AWARE EXISTING RPCs ------------------------------------------------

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
  v_follower := public.active_layer_for(v_user);
  if v_follower is null then
    raise exception 'Pehle apna Profile banao.' using errcode = '42501';
  end if;
  if p_follower_layer_id is not null and p_follower_layer_id <> v_follower then
    raise exception 'Follow apne active mode se hi kar sakte ho.' using errcode = '42501';
  end if;

  select * into v_target from public.layers l where l.id = p_layer_id;
  if v_target.id is null then raise exception 'Ye Profile mili nahi.' using errcode = 'P0002'; end if;
  if v_target.user_id = v_user then raise exception 'Apni hi Profile ko follow nahi kar sakte.' using errcode = '22023'; end if;
  if not public.can_view_layer_profile(v_follower, p_layer_id) then
    raise exception 'Ye Profile available nahi hai.' using errcode = '42501';
  end if;
  if public.is_blocked(v_follower, p_layer_id) then raise exception 'Ye Profile available nahi hai.' using errcode = '42501'; end if;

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
  v_follower := public.active_layer_for(v_user);
  if v_follower is null then
    raise exception 'Pehle apna Profile banao.' using errcode = '42501';
  end if;
  if p_follower_layer_id is not null and p_follower_layer_id <> v_follower then
    raise exception 'Unfollow apne active mode se hi kar sakte ho.' using errcode = '42501';
  end if;
  delete from public.layer_follows f
  where f.follower_layer_id = v_follower and f.followed_layer_id = p_layer_id;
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
  if public.layer_mode_kind(v_owner_layer) <> 'friends' then
    raise exception 'Circles sirf Friends mode mein banaye ja sakte hain.' using errcode = '42501';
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
         and not public.is_blocked(v_owner_layer, v_member)
         and public.can_view_layer_profile(v_owner_layer, v_member) then
        insert into public.circle_members (circle_id, layer_id, role)
        values (v_circle.id, v_member, 'member')
        on conflict (circle_id, layer_id) do nothing;
      end if;
    end loop;
  end if;

  return v_circle;
end;
$$;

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
  if not public.owns_active_layer(p_layer_id) then
    raise exception 'Post apne active mode se hi publish karo.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(p_layer_id) = 'secret' then
    raise exception 'Secret mode mein named Post nahi banti - Anonymous thread use karo.' using errcode = '42501';
  end if;
  if v_audience not in ('followers', 'circle') then
    raise exception 'Post ki audience followers ya circle honi chahiye.' using errcode = '22023';
  end if;
  if char_length(v_caption) > 2200 then raise exception 'Caption 2200 characters se chhota rakho.' using errcode = '22023'; end if;
  if cardinality(v_interests) > 10 then raise exception '10 se zyada Interests add nahi kar sakte.' using errcode = '22023'; end if;
  if v_caption = '' and p_image_url is null and p_video_url is null and p_gradient is null then
    raise exception 'Post mein kuch content toh daalo.' using errcode = '22023';
  end if;

  if v_audience = 'circle' then
    if public.layer_mode_kind(p_layer_id) <> 'friends' then
      raise exception 'Circle audience sirf Friends mode mein available hai.' using errcode = '42501';
    end if;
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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Like apne active mode se hi karo.' using errcode = '42501'; end if;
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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Save apne active mode se hi karo.' using errcode = '42501'; end if;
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
  if not public.owns_active_layer(p_layer_id) then
    raise exception 'Story apne active mode se hi publish karo.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(p_layer_id) = 'secret' then
    raise exception 'Secret mode mein named Story nahi banti.' using errcode = '42501';
  end if;
  if v_audience not in ('followers', 'circle') then
    raise exception 'Story ki audience followers ya circle honi chahiye.' using errcode = '22023';
  end if;
  if char_length(v_caption) > 500 then raise exception 'Story caption 500 characters se chhota rakho.' using errcode = '22023'; end if;
  if v_caption = '' and p_image_url is null and p_video_url is null and p_gradient is null then
    raise exception 'Story mein kuch content toh daalo.' using errcode = '22023';
  end if;

  if v_audience = 'circle' then
    if public.layer_mode_kind(p_layer_id) <> 'friends' then
      raise exception 'Circle audience sirf Friends mode mein available hai.' using errcode = '42501';
    end if;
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
  if not public.owns_active_layer(p_viewer_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if not public.can_view_story(p_story_id, p_viewer_layer_id) then
    raise exception 'Ye Story aapke liye available nahi hai.' using errcode = '42501';
  end if;

  select l.user_id into v_owner_user
  from public.stories s join public.layers l on l.id = s.layer_id
  where s.id = p_story_id;
  if v_owner_user = auth.uid() then return; end if;

  select coalesce(ps.story_receipts, false) into v_receipts
  from public.privacy_settings ps where ps.user_id = auth.uid();
  if not coalesce(v_receipts, false) then return; end if;

  insert into public.story_views (story_id, viewer_layer_id, seen_at)
  values (p_story_id, p_viewer_layer_id, now())
  on conflict (story_id, viewer_layer_id) do update set seen_at = now();
end;
$$;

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
  if not public.owns_active_layer(p_from_layer_id) then
    raise exception 'Chat apne active mode se hi shuru karo.' using errcode = '42501';
  end if;
  select * into v_target from public.layers l where l.id = p_to_layer_id;
  if v_target.id is null then raise exception 'Ye Profile mili nahi.' using errcode = 'P0002'; end if;
  if v_target.user_id = v_user then raise exception 'Khud ko message nahi bhej sakte.' using errcode = '22023'; end if;
  if not public.can_view_layer_profile(p_from_layer_id, p_to_layer_id) then
    raise exception 'Is Profile ko message nahi bhej sakte.' using errcode = '42501';
  end if;
  if public.is_blocked(p_from_layer_id, p_to_layer_id) then
    raise exception 'Is Profile ko message nahi bhej sakte.' using errcode = '42501';
  end if;
  if v_text is not null and char_length(v_text) > 4000 then
    raise exception 'Message 4000 characters se chhota rakho.' using errcode = '22023';
  end if;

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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Ye Message Request aapke active mode ki nahi hai.' using errcode = '42501'; end if;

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
  if not public.owns_active_layer(p_layer_id) then
    raise exception 'Message apne active mode se hi bhejo.' using errcode = '42501';
  end if;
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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  update public.conversation_members cm
     set last_read_at = now()
   where cm.conversation_id = p_conversation_id and cm.layer_id = p_layer_id and cm.request_status = 'accepted';
end;
$$;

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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Pehle apna Profile banao.' using errcode = '42501'; end if;
  if public.layer_mode_kind(p_layer_id) <> 'secret' then
    raise exception 'Anonymous thread Secret mode mein hi banta hai.' using errcode = '42501';
  end if;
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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Reply apne active mode se hi karo.' using errcode = '42501'; end if;
  if public.layer_mode_kind(p_layer_id) <> 'secret' then
    raise exception 'Anonymous reply Secret mode mein hi hota hai.' using errcode = '42501';
  end if;

  select * into v_thread from public.threads t where t.id = p_thread_id;
  if v_thread.id is null then raise exception 'Ye thread mila nahi.' using errcode = 'P0002'; end if;
  if v_thread.locked then
    raise exception 'Ye thread lock ho chuka hai. Ab naye replies nahi aa sakte.' using errcode = '55000';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'Reply 1-2000 characters ka hona chahiye.' using errcode = '22023';
  end if;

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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Vote apne active mode se hi karo.' using errcode = '42501'; end if;
  if public.layer_mode_kind(p_layer_id) <> 'secret' then
    raise exception 'Anonymous vote Secret mode mein hi hota hai.' using errcode = '42501';
  end if;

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
  if not public.owns_active_layer(p_layer_id) then raise exception 'Vote apne active mode se hi karo.' using errcode = '42501'; end if;
  if public.layer_mode_kind(p_layer_id) <> 'secret' then
    raise exception 'Anonymous vote Secret mode mein hi hota hai.' using errcode = '42501';
  end if;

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

-- 9. RLS POLICIES ------------------------------------------------------------

alter table public.life_modes enable row level security;

drop policy if exists life_modes_select_own on public.life_modes;
create policy life_modes_select_own on public.life_modes
  for select to authenticated using (user_id = auth.uid());

-- Layers: own layers always visible (for the mode switcher); other layers only
-- through mode-aware visibility.
drop policy if exists layers_select_visible on public.layers;
create policy layers_select_visible on public.layers
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.can_view_layer_profile(public.active_layer_for(auth.uid()), id)
  );

drop policy if exists circles_select_member on public.circles;
create policy circles_select_member on public.circles
  for select to authenticated using (public.can_view_circle(id));

drop policy if exists circle_members_select_member on public.circle_members;
create policy circle_members_select_member on public.circle_members
  for select to authenticated using (public.can_view_circle(circle_id));

drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts
  for select to authenticated
  using (public.can_view_post(id, public.active_layer_for(auth.uid())));

drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (
    public.owns_active_layer(layer_id)
    and public.layer_mode_kind(layer_id) <> 'secret'
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts
  for update to authenticated
  using (public.owns_active_layer(layer_id))
  with check (
    public.owns_active_layer(layer_id)
    and public.layer_mode_kind(layer_id) <> 'secret'
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories
  for insert to authenticated
  with check (
    public.owns_active_layer(layer_id)
    and public.layer_mode_kind(layer_id) <> 'secret'
    and (
      audience = 'followers'
      or (audience = 'circle' and public.is_circle_member(circle_id, layer_id))
    )
  );

-- Anonymous discussions are visible in Secret mode; authored threads stay
-- visible to their author from any mode.
drop policy if exists threads_select_authenticated on public.threads;
create policy threads_select_authenticated on public.threads
  for select to authenticated using (public.can_view_thread(id));

drop policy if exists thread_replies_select_authenticated on public.thread_replies;
create policy thread_replies_select_authenticated on public.thread_replies
  for select to authenticated using (public.can_view_thread(thread_id));

-- Notifications never cross modes.
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (
    user_id = auth.uid()
    and (
      recipient_layer_id is null
      or recipient_layer_id = public.active_layer_for(auth.uid())
    )
  );

-- Delete/read-receipt checks must not join public.layers directly: clients only
-- hold column-level SELECT on layers (never user_id), so such a policy would
-- fail with "permission denied for table layers". owns_layer() is SECURITY
-- DEFINER and gives the same answer safely.
drop policy if exists post_comments_delete_allowed on public.post_comments;
create policy post_comments_delete_allowed on public.post_comments
  for delete to authenticated
  using (
    public.owns_layer(layer_id)
    or exists (
      select 1 from public.posts p
      where p.id = post_comments.post_id and public.owns_layer(p.layer_id)
    )
  );

drop policy if exists story_views_select_receipts on public.story_views;
create policy story_views_select_receipts on public.story_views
  for select to authenticated
  using (
    public.owns_layer(viewer_layer_id)
    or exists (
      select 1 from public.stories s
      where s.id = story_views.story_id and public.owns_layer(s.layer_id)
    )
  );

-- 10. EXPOSED VIEW WITHOUT ACCOUNT IDS --------------------------------------

create or replace view public.layers_view
with (security_invoker = true) as
select
  l.id,
  l.name,
  l.handle,
  l.bio,
  l.emoji,
  l.initials,
  l.avatar_gradient,
  l.cover_gradient,
  l.privacy,
  l.join_policy,
  l.discoverable,
  l.interests,
  l.verified_campus,
  l.is_default,
  l.tagline,
  l.followers_count,
  l.following_count,
  l.posts_count,
  l.created_at,
  l.updated_at,
  public.owns_layer(l.id) as is_own
from public.layers l;

-- 11. GRANTS -----------------------------------------------------------------

grant select on public.life_modes to authenticated;
grant select on public.layers_view to authenticated;

-- Layers: never expose user_id (so modes of the same account cannot be linked
-- by other users). The layers_view above is the only client read surface.
revoke select on public.layers from authenticated;
grant select (
  id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
  privacy, join_policy, discoverable, interests, verified_campus, is_default,
  tagline, followers_count, following_count, posts_count, created_at, updated_at
) on public.layers to authenticated;

-- Profiles: keep active_layer_id private (available via my_account()).
revoke select on public.profiles from authenticated;
grant select (id, name, college, campus_verified, onboarded, created_at, updated_at)
  on public.profiles to authenticated;

-- New helper functions: revoke default PUBLIC execute, grant only what is
-- needed. Internal creation helpers are not callable by clients.
revoke all on function public.layer_mode_kind(uuid) from public, anon, authenticated;
revoke all on function public.layer_mode_deactivated(uuid) from public, anon, authenticated;
revoke all on function public.mode_public_identity(uuid) from public, anon, authenticated;
revoke all on function public.owns_active_layer(uuid) from public, anon, authenticated;
revoke all on function public.can_view_layer_profile(uuid, uuid) from public, anon, authenticated;
revoke all on function public.can_view_author_content(uuid, uuid) from public, anon, authenticated;
revoke all on function public.can_view_thread(uuid) from public, anon, authenticated;
revoke all on function public.unique_mode_handle(text, text) from public, anon, authenticated;
revoke all on function public.ensure_default_modes(uuid) from public, anon, authenticated;
revoke all on function public.switch_life_mode(uuid) from public, anon, authenticated;
revoke all on function public.create_life_mode(text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.update_life_mode(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.deactivate_life_mode(uuid, boolean) from public, anon, authenticated;
revoke all on function public.delete_life_mode(uuid) from public, anon, authenticated;
revoke all on function public.cross_post(uuid, uuid, boolean) from public, anon, authenticated;

grant execute on function public.layer_mode_kind(uuid) to authenticated, service_role;
grant execute on function public.layer_mode_deactivated(uuid) to authenticated, service_role;
grant execute on function public.mode_public_identity(uuid) to authenticated, service_role;
grant execute on function public.owns_active_layer(uuid) to authenticated, service_role;
grant execute on function public.can_view_layer_profile(uuid, uuid) to authenticated, service_role;
grant execute on function public.can_view_author_content(uuid, uuid) to authenticated, service_role;
grant execute on function public.can_view_thread(uuid) to authenticated, service_role;

grant execute on function public.switch_life_mode(uuid) to authenticated, service_role;
grant execute on function public.create_life_mode(text, text, text, text, text, text, text, text) to authenticated, service_role;
grant execute on function public.update_life_mode(uuid, text, text, text, text, jsonb) to authenticated, service_role;
grant execute on function public.deactivate_life_mode(uuid, boolean) to authenticated, service_role;
grant execute on function public.delete_life_mode(uuid) to authenticated, service_role;
grant execute on function public.cross_post(uuid, uuid, boolean) to authenticated, service_role;
