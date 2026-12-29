-- ============================================================================
-- NOVA - 20261227000001_remove_campus.sql
-- Remove the Campus Life Mode and every college/campus-specific field:
--   * life_modes.kind no longer allows 'campus' (existing rows become custom)
--   * layers.verified_campus is dropped
--   * profiles.college / profiles.campus_verified are dropped
--   * campus_verified consent + Campus / Study Together Interests are removed
--   * affected functions, view and grants are recreated without campus fields
--
-- Additive and idempotent: safe to re-run. Existing layers/posts/stories/chats
-- are preserved; only the campus metadata and columns are removed.
-- Apply AFTER 20261226000002_moderation_media_push.sql.
-- ============================================================================

-- 1. LIFE MODES: convert existing Campus modes to custom, then tighten the check.

do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.life_modes'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%campus%'
  loop
    execute format('alter table public.life_modes drop constraint %I', c.conname);
  end loop;
end $$;

update public.layers l
   set tagline = case
                   when l.tagline ~* 'campus|college' then
                     case when l.privacy = 'private' then 'Private Profile' else 'Public Profile' end
                   else l.tagline
                 end,
       emoji = case when l.emoji = '🎓' and l.tagline ~* 'campus|college' then '✨' else l.emoji end
 where l.tagline ~* 'campus|college'
    or l.id in (select lm.layer_id from public.life_modes lm where lm.kind = 'campus');

update public.life_modes
   set kind = case when kind = 'campus' then 'custom' else kind end,
       name = case when name ~* 'campus|college' then 'Personal' else name end,
       icon = case when icon = '🎓' then '✨' else icon end,
       accent = case when accent = 'sky' then 'violet' else accent end,
       description = case
                       when description = 'College, classmates, campus events aur student networking.'
                         or description ~* 'campus|college'
                         then 'Apni pasand ki cheezein, apne log aur apni preferences.'
                       else description
                     end
 where kind = 'campus'
    or name ~* 'campus|college'
    or description ~* 'campus|college'
    or description = 'College, classmates, campus events aur student networking.';

alter table public.life_modes
  drop constraint if exists life_modes_kind_check;
alter table public.life_modes
  add constraint life_modes_kind_check check (kind in ('friends', 'creator', 'secret', 'custom'));

-- 2. CAMPUS CONSENTS + INTERESTS ---------------------------------------------

delete from public.consents where purpose = 'campus_verified';
delete from public.consent_events where purpose = 'campus_verified';

delete from public.interests where name in ('Campus', 'Study Together');

update public.layers
   set interests = array_remove(array_remove(interests, 'Campus'), 'Study Together')
 where interests && array['Campus', 'Study Together'];

update public.posts
   set interests = array_remove(array_remove(interests, 'Campus'), 'Study Together')
 where interests && array['Campus', 'Study Together'];

update public.threads
   set tag = case when tag = 'Campus Life' then 'Life' else 'General' end
 where tag ~* 'campus|college';

update public.life_modes
   set preferences = jsonb_set(
         preferences,
         '{discoveryInterests}',
         coalesce((
           select jsonb_agg(value)
           from jsonb_array_elements_text(preferences->'discoveryInterests') as t(value)
           where value not in ('Campus', 'Study Together')
         ), '[]'::jsonb)
       )
 where jsonb_typeof(preferences->'discoveryInterests') = 'array'
   and (
     preferences->'discoveryInterests' ? 'Campus'
     or preferences->'discoveryInterests' ? 'Study Together'
   );

-- 3. MODE HELPERS ------------------------------------------------------------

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
              when l.privacy = 'public' and l.discoverable then 'creator'
              else 'friends'
            end
       from public.layers l where l.id = p_layer_id),
    'friends'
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
      and public.layer_mode_kind(p_layer_id) in ('creator', 'custom')
      and not public.layer_mode_deactivated(p_layer_id)
  );
$$;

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
            (target.discoverable = true and public.layer_mode_kind(p_layer_id) in ('creator', 'custom'))
            or public.is_accepted_follower(p_viewer_layer_id, p_layer_id)
          )
        )
      )
  );
$$;

-- 4. DEFAULT MODES: Friends / Creator / Secret only --------------------------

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

  foreach v_kind in array array['friends', 'creator', 'secret'] loop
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
      privacy, join_policy, discoverable, interests, is_default, tagline
    ) values (
      p_user, left(v_name, 60), v_handle, v_bio, v_emoji, coalesce(nullif(v_initials, ''), 'N'),
      v_grad, v_grad, v_privacy, v_join, v_disc, v_interests, false, v_tagline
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

-- 5. ONBOARDING: no p_college, no campus fields ------------------------------

drop function if exists public.complete_onboarding(
  text, text, text, text, text, text, text[], text, boolean, text, text, text, text
);

create or replace function public.complete_onboarding(
  p_name text,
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
      privacy, join_policy, discoverable, interests, is_default, tagline
    ) values (
      v_user, v_layer_name, v_handle, v_bio, coalesce(nullif(p_emoji, ''), '🌙'), coalesce(nullif(v_initials, ''), 'N'),
      coalesce(nullif(p_avatar_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
      coalesce(nullif(p_cover_gradient, ''), 'from-violet-500 via-fuchsia-500 to-pink-500'),
      v_privacy, v_join_policy, v_discoverable, v_interests, true,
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

  insert into public.profiles (id, name, email, active_layer_id, onboarded)
  values (v_user, v_name, v_email, v_layer.id, true)
  on conflict (id) do update
    set name = excluded.name,
        email = case when excluded.email <> '' then excluded.email else public.profiles.email end,
        active_layer_id = excluded.active_layer_id,
        onboarded = true,
        updated_at = now();

  insert into public.privacy_settings (user_id) values (v_user) on conflict (user_id) do nothing;

  insert into public.consents (user_id, purpose, detail, granted) values
    (v_user, 'personalized_recommendations', 'Aapki Interests ke hisaab se Discover better karna. Kabhi bhi off kar sakte ho.', false),
    (v_user, 'product_analytics', 'Anonymous usage stats se app improve karna. Koi Post, Chat ya pehchaan include nahi hoti.', false),
    (v_user, 'contact_sync', 'Phonebook se logon ko dhoondhna. Default mein band.', false)
  on conflict (user_id, purpose) do nothing;

  perform public.ensure_default_modes(v_user);

  return v_layer;
end;
$$;

-- 6. CREATE LIFE MODE: no verified_campus column -----------------------------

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
    privacy, join_policy, discoverable, interests, is_default, tagline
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

-- 7. SIGNUP TRIGGER: 3 consents (no campus_verified) -------------------------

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
    (new.id, 'personalized_recommendations', 'Aapki Interests ke hisaab se Discover better karna. Kabhi bhi off kar sakte ho.', false),
    (new.id, 'product_analytics', 'Anonymous usage stats se app improve karna. Koi Post, Chat ya pehchaan include nahi hoti.', false),
    (new.id, 'contact_sync', 'Phonebook se logon ko dhoondhna. Default mein band.', false)
  on conflict (user_id, purpose) do nothing;

  return new;
end;
$$;

-- 8. ACCOUNT RPCs: drop college / campus_verified ---------------------------

drop function if exists public.my_account();
create function public.my_account()
returns table (
  id uuid, name text, email text, active_layer_id uuid, onboarded boolean,
  created_at timestamptz, is_moderator boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.name, p.email, p.active_layer_id, p.onboarded, p.created_at, p.is_moderator
  from public.profiles p
  where p.id = auth.uid();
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
        select p.id, p.name, p.email, p.active_layer_id, p.onboarded, p.created_at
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

-- 9. EXPOSED VIEW WITHOUT verified_campus ------------------------------------

drop view if exists public.layers_view;
create view public.layers_view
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
  l.is_default,
  l.tagline,
  l.followers_count,
  l.following_count,
  l.posts_count,
  l.created_at,
  l.updated_at,
  public.owns_layer(l.id) as is_own
from public.layers l;

-- 10. DROP CAMPUS COLUMNS ----------------------------------------------------

alter table public.layers drop column if exists verified_campus;
alter table public.profiles drop column if exists college;
alter table public.profiles drop column if exists campus_verified;

-- 11. GRANTS -----------------------------------------------------------------

grant select on public.layers_view to authenticated;

grant select (
  id, name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
  privacy, join_policy, discoverable, interests, is_default, tagline,
  followers_count, following_count, posts_count, created_at, updated_at
) on public.layers to authenticated;
grant update (
  name, handle, bio, emoji, initials, avatar_gradient, cover_gradient,
  privacy, join_policy, discoverable, interests, tagline, updated_at
) on public.layers to authenticated;

grant select (id, name, onboarded, created_at, updated_at) on public.profiles to authenticated;
grant update (name, updated_at) on public.profiles to authenticated;

revoke all on function public.complete_onboarding(
  text, text, text, text, text, text[], text, boolean, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.complete_onboarding(
  text, text, text, text, text, text[], text, boolean, text, text, text, text
) to authenticated, service_role;

revoke all on function public.my_account() from public, anon, authenticated;
grant execute on function public.my_account() to authenticated, service_role;

revoke all on function public.download_my_data() from public, anon, authenticated;
grant execute on function public.download_my_data() to authenticated, service_role;

revoke all on function public.layer_mode_kind(uuid) from public, anon;
revoke all on function public.mode_public_identity(uuid) from public, anon;
revoke all on function public.can_view_layer_profile(uuid, uuid) from public, anon;
grant execute on function public.layer_mode_kind(uuid) to authenticated, service_role;
grant execute on function public.mode_public_identity(uuid) to authenticated, service_role;
grant execute on function public.can_view_layer_profile(uuid, uuid) to authenticated, service_role;

revoke all on function public.ensure_default_modes(uuid) from public, anon, authenticated;
revoke all on function public.create_life_mode(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_life_mode(text, text, text, text, text, text, text, text) to authenticated, service_role;
