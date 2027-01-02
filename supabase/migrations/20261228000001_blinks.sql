-- ============================================================================
-- NOVA - 20261228000001_blinks.sql
-- Blinks: Friends-mode-only view-once photo/video messages.
--
--  * Only the active Friends mode layer can send or open a Blink.
--  * Recipients receive Blinks in Friends mode even when the Blink was
--    addressed to another Profile of their Account (e.g. a public profile).
--  * Media URLs are never exposed to the recipient until open_blink() marks the
--    Blink opened. Afterwards the Blink disappears for the recipient; the
--    sender keeps a short-lived "Opened" receipt until the 24h expiry.
--  * blinks_view is the only read surface for clients; direct table access is
--    revoked. Writes go through send_blink() and open_blink().
--
-- Idempotent: safe to run more than once.
-- ============================================================================

-- 1. TABLE --------------------------------------------------------------------

create table if not exists public.blinks (
  id uuid primary key default gen_random_uuid(),
  sender_layer_id uuid not null references public.layers(id) on delete cascade,
  recipient_layer_id uuid not null references public.layers(id) on delete cascade,
  image_url text,
  video_url text,
  caption text not null default '' check (char_length(caption) <= 150),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  opened_at timestamptz,
  constraint blinks_not_self check (sender_layer_id <> recipient_layer_id),
  constraint blinks_has_media check (image_url is not null or video_url is not null),
  constraint blinks_one_media check (num_nonnulls(image_url, video_url) = 1),
  constraint blinks_ttl check (expires_at > created_at and expires_at <= created_at + interval '24 hours')
);
create index if not exists blinks_sender_idx on public.blinks (sender_layer_id, created_at desc);
create index if not exists blinks_recipient_idx on public.blinks (recipient_layer_id, opened_at, expires_at);
create index if not exists blinks_expiry_idx on public.blinks (expires_at);

-- 2. HELPERS ------------------------------------------------------------------

create or replace function public.active_mode_is_friends()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.active_layer_for(auth.uid()) is not null
    and public.layer_mode_kind(public.active_layer_for(auth.uid())) = 'friends';
$$;

-- 3. VIEW (client read surface) ----------------------------------------------

drop view if exists public.blinks_view;
create view public.blinks_view as
select
  b.id,
  b.sender_layer_id,
  b.recipient_layer_id,
  case when public.owns_layer(b.sender_layer_id) then b.caption else '' end as caption,
  case
    when b.image_url is not null then 'image'
    when b.video_url is not null then 'video'
  end as media_kind,
  case when public.owns_layer(b.sender_layer_id) then b.image_url else null end as image_url,
  case when public.owns_layer(b.sender_layer_id) then b.video_url else null end as video_url,
  b.created_at,
  b.expires_at,
  b.opened_at
from public.blinks b
where b.expires_at > now()
  and public.active_mode_is_friends()
  and (
    public.owns_layer(b.sender_layer_id)
    or (public.owns_layer(b.recipient_layer_id) and b.opened_at is null)
  );

-- 3b. NOTIFICATION TYPE -------------------------------------------------------

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'story', 'discussion', 'privacy', 'blink'));

-- 4. RPCS ---------------------------------------------------------------------

create or replace function public.send_blink(
  p_layer_id uuid,
  p_recipient_layer_id uuid,
  p_image_url text default null,
  p_video_url text default null,
  p_caption text default ''
)
returns public.blinks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caption text := trim(coalesce(p_caption, ''));
  v_blink public.blinks%rowtype;
  v_recipient_user uuid;
  v_sender_name text;
  v_friends_layer uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first.' using errcode = '28000'; end if;
  if not public.owns_active_layer(p_layer_id) then
    raise exception 'Send Blinks from your active Profile.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(p_layer_id) <> 'friends' then
    raise exception 'Blinks work only in Friends mode.' using errcode = '42501';
  end if;
  if p_recipient_layer_id is null
     or not exists (select 1 from public.layers l where l.id = p_recipient_layer_id) then
    raise exception 'Recipient not found.' using errcode = 'P0002';
  end if;
  if public.owns_layer(p_recipient_layer_id) then
    raise exception 'Send a Blink to someone else.' using errcode = '22023';
  end if;
  if public.layer_mode_kind(p_recipient_layer_id) = 'secret'
     or public.layer_mode_deactivated(p_recipient_layer_id) then
    raise exception 'This Profile cannot receive Blinks.' using errcode = '42501';
  end if;
  if public.is_blocked(p_layer_id, p_recipient_layer_id) then
    raise exception 'This Profile is not available.' using errcode = '42501';
  end if;
  if num_nonnulls(p_image_url, p_video_url) <> 1 then
    raise exception 'Add one photo or video to send a Blink.' using errcode = '22023';
  end if;
  if char_length(v_caption) > 150 then
    raise exception 'Blink caption must be under 150 characters.' using errcode = '22023';
  end if;

  select l.name into v_sender_name
  from public.layers l where l.id = p_layer_id;
  select l.user_id into v_recipient_user
  from public.layers l where l.id = p_recipient_layer_id;

  insert into public.blinks (sender_layer_id, recipient_layer_id, image_url, video_url, caption)
  values (p_layer_id, p_recipient_layer_id, p_image_url, p_video_url, v_caption)
  returning * into v_blink;

  select lm.layer_id into v_friends_layer
  from public.life_modes lm
  where lm.user_id = v_recipient_user
    and lm.kind = 'friends'
    and lm.deactivated = false
  limit 1;

  insert into public.notifications (user_id, actor_layer_id, recipient_layer_id, type, title, body)
  values (
    v_recipient_user,
    p_layer_id,
    coalesce(v_friends_layer, p_recipient_layer_id),
    'blink',
    format('%s sent you a Blink', coalesce(v_sender_name, 'Someone')),
    'Open it in Friends mode — it disappears after one open.'
  );

  return v_blink;
end;
$$;

create or replace function public.open_blink(p_blink_id uuid, p_layer_id uuid)
returns public.blinks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_blink public.blinks%rowtype;
begin
  if auth.uid() is null then raise exception 'Please log in first.' using errcode = '28000'; end if;
  if not public.owns_active_layer(p_layer_id) then
    raise exception 'Open Blinks from your active Profile.' using errcode = '42501';
  end if;
  if public.layer_mode_kind(p_layer_id) <> 'friends' then
    raise exception 'Blinks work only in Friends mode.' using errcode = '42501';
  end if;

  select * into v_blink from public.blinks b where b.id = p_blink_id for update;
  if v_blink.id is null then
    raise exception 'This Blink is no longer available.' using errcode = 'P0002';
  end if;
  if not public.owns_layer(v_blink.recipient_layer_id) then
    raise exception 'This Blink is not for you.' using errcode = '42501';
  end if;
  if v_blink.opened_at is not null then
    raise exception 'This Blink has already been opened.' using errcode = 'P0002';
  end if;
  if v_blink.expires_at <= now() then
    raise exception 'This Blink has expired.' using errcode = 'P0002';
  end if;

  update public.blinks
     set opened_at = now()
   where id = p_blink_id
  returning * into v_blink;

  return v_blink;
end;
$$;

-- 5. RLS + GRANTS -------------------------------------------------------------

alter table public.blinks enable row level security;

drop policy if exists blinks_select_scoped on public.blinks;
create policy blinks_select_scoped on public.blinks
  for select to authenticated
  using (
    expires_at > now()
    and public.active_mode_is_friends()
    and (
      public.owns_layer(sender_layer_id)
      or (public.owns_layer(recipient_layer_id) and opened_at is null)
    )
  );

revoke all on public.blinks from public, anon, authenticated;
grant select, insert, update, delete on public.blinks to service_role;

revoke all on public.blinks_view from public, anon;
grant select on public.blinks_view to authenticated, service_role;

revoke all on function public.active_mode_is_friends() from public, anon, authenticated;
grant execute on function public.active_mode_is_friends() to authenticated, service_role;

revoke all on function public.send_blink(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.send_blink(uuid, uuid, text, text, text) to authenticated, service_role;

revoke all on function public.open_blink(uuid, uuid) from public, anon;
grant execute on function public.open_blink(uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
