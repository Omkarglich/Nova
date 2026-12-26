-- ============================================================================
-- NOVA - 20261226000002_moderation_media_push.sql
--
-- Second safety bundle:
--   * Moderator role + report review queue (`profiles.is_moderator`,
--     `report_target_snapshot`, `review_report` RPC, moderator RLS).
--   * Media Storage bucket `nova-media` + own-folder upload policies.
--     Images are re-encoded on the device (EXIF/GPS stripped) before upload.
--   * `push_subscriptions` for PWA Web Push (see supabase/functions/push-notify).
--
-- Idempotent: safe to run more than once.
-- Apply in Supabase SQL Editor (editing this file does not apply it remotely).
--
-- Make an existing Account a moderator (run once, replace the email):
--   update public.profiles set is_moderator = true
--    where email = 'you@example.com';
-- ============================================================================

-- 1. MODERATOR ROLE -----------------------------------------------------------

alter table public.profiles
  add column if not exists is_moderator boolean not null default false;

-- Self-only check used by RLS policies and the client UI. It takes no
-- arguments, so signed-in users cannot probe another Account's moderator flag.
drop policy if exists reports_select_moderator on public.reports;
drop function if exists public.review_report(uuid, text, text);
drop function if exists public.is_moderator(uuid);
create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_moderator from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated, service_role;

-- `my_account()` now exposes is_moderator for the signed-in Account only.
drop function if exists public.my_account();
create function public.my_account()
returns table (
  id uuid, name text, email text, college text, campus_verified boolean,
  active_layer_id uuid, onboarded boolean, created_at timestamptz,
  is_moderator boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.name, p.email, p.college, p.campus_verified, p.active_layer_id,
         p.onboarded, p.created_at, p.is_moderator
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.my_account() from public, anon;
grant execute on function public.my_account() to authenticated, service_role;

-- 2. REPORT SNAPSHOTS ---------------------------------------------------------

alter table public.reports
  add column if not exists target_snapshot jsonb not null default '{}'::jsonb;
alter table public.reports
  add column if not exists resolution_note text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'reports_resolution_note_len'
  ) then
    alter table public.reports
      add constraint reports_resolution_note_len
      check (char_length(resolution_note) <= 500);
  end if;
end $$;

-- Snapshot the reported content at report time. Moderators can review even
-- after the author edits/deletes the target. Anonymous threads/replies never
-- store an author layer in the snapshot.
create or replace function public.report_target_snapshot(p_target_type text, p_target_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_snapshot jsonb;
begin
  if p_target_type = 'post' then
    select jsonb_build_object(
      'existing', true,
      'authorLayerId', p.layer_id,
      'authorHandle', l.handle,
      'authorName', l.name,
      'text', left(coalesce(p.caption, ''), 280),
      'imageUrl', p.image_url,
      'videoUrl', p.video_url
    )
      into v_snapshot
      from public.posts p
      join public.layers l on l.id = p.layer_id
     where p.id = p_target_id;
  elsif p_target_type = 'comment' then
    select jsonb_build_object(
      'existing', true,
      'authorLayerId', c.layer_id,
      'authorHandle', l.handle,
      'authorName', l.name,
      'text', left(coalesce(c.text, ''), 280),
      'postId', c.post_id
    )
      into v_snapshot
      from public.post_comments c
      join public.layers l on l.id = c.layer_id
     where c.id = p_target_id;
  elsif p_target_type = 'story' then
    select jsonb_build_object(
      'existing', true,
      'authorLayerId', s.layer_id,
      'authorHandle', l.handle,
      'authorName', l.name,
      'text', left(coalesce(s.caption, ''), 280),
      'imageUrl', s.image_url,
      'videoUrl', s.video_url
    )
      into v_snapshot
      from public.stories s
      join public.layers l on l.id = s.layer_id
     where s.id = p_target_id;
  elsif p_target_type = 'layer' then
    select jsonb_build_object(
      'existing', true,
      'authorLayerId', l.id,
      'authorHandle', l.handle,
      'authorName', l.name,
      'text', left(coalesce(l.bio, ''), 280),
      'tagline', l.tagline
    )
      into v_snapshot
      from public.layers l
     where l.id = p_target_id;
  elsif p_target_type = 'thread' then
    select jsonb_build_object(
      'existing', true,
      'title', t.title,
      'text', left(coalesce(t.body, ''), 280),
      'tag', t.tag,
      'authorAlias', t.author_alias
    )
      into v_snapshot
      from public.threads t
     where t.id = p_target_id;
  elsif p_target_type = 'reply' then
    select jsonb_build_object(
      'existing', true,
      'text', left(coalesce(r.body, ''), 280),
      'threadId', r.thread_id,
      'authorAlias', r.author_alias
    )
      into v_snapshot
      from public.thread_replies r
     where r.id = p_target_id;
  elsif p_target_type = 'message' then
    select jsonb_build_object(
      'existing', true,
      'authorLayerId', m.sender_layer_id,
      'authorHandle', l.handle,
      'authorName', l.name,
      'text', left(coalesce(m.text, ''), 280),
      'conversationId', m.conversation_id
    )
      into v_snapshot
      from public.messages m
      join public.layers l on l.id = m.sender_layer_id
     where m.id = p_target_id;
  end if;

  return coalesce(v_snapshot, jsonb_build_object('existing', false));
end;
$$;

revoke all on function public.report_target_snapshot(text, uuid) from public, anon, authenticated;
grant execute on function public.report_target_snapshot(text, uuid) to service_role;

create or replace function public.capture_report_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.target_snapshot is null or new.target_snapshot = '{}'::jsonb then
    new.target_snapshot := public.report_target_snapshot(new.target_type, new.target_id);
  end if;
  return new;
end;
$$;

revoke all on function public.capture_report_snapshot() from public, anon, authenticated;

drop trigger if exists on_report_created on public.reports;
create trigger on_report_created
  before insert on public.reports
  for each row execute function public.capture_report_snapshot();

-- 3. MODERATOR RLS + REVIEW RPC ------------------------------------------------

create policy reports_select_moderator on public.reports
  for select to authenticated
  using (public.is_moderator());

create or replace function public.review_report(
  p_report_id uuid,
  p_action text,
  p_note text default ''
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports%rowtype;
  v_note text := left(trim(coalesce(p_note, '')), 500);
  v_user uuid := auth.uid();
begin
  if v_user is null or not exists (
    select 1 from public.profiles p where p.id = v_user and p.is_moderator
  ) then
    raise exception 'Sirf moderator reports review kar sakte hain.' using errcode = '42501';
  end if;
  if p_action not in ('reviewing', 'resolve', 'dismiss', 'remove') then
    raise exception 'Moderation action sahi nahi hai.' using errcode = '22023';
  end if;

  select * into v_report
    from public.reports r
   where r.id = p_report_id
   for update;
  if v_report.id is null then
    raise exception 'Report mili nahi.' using errcode = 'P0002';
  end if;

  if p_action = 'remove' then
    if v_report.target_type = 'layer' then
      raise exception 'Profile ko queue se remove nahi kar sakte - resolve ya dismiss karo.' using errcode = '22023';
    elsif v_report.target_type = 'post' then
      delete from public.posts where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      delete from public.post_comments where id = v_report.target_id;
    elsif v_report.target_type = 'story' then
      delete from public.stories where id = v_report.target_id;
    elsif v_report.target_type = 'thread' then
      delete from public.threads where id = v_report.target_id;
    elsif v_report.target_type = 'reply' then
      delete from public.thread_replies where id = v_report.target_id;
    elsif v_report.target_type = 'message' then
      delete from public.messages where id = v_report.target_id;
    end if;

    -- The same content was probably reported more than once: resolve the rest.
    update public.reports r
       set status = 'resolved',
           reviewed_by = v_user,
           reviewed_at = now(),
           resolution_note = case when v_note = '' then r.resolution_note else v_note end
     where r.target_type = v_report.target_type
       and r.target_id = v_report.target_id
       and r.status in ('open', 'reviewing')
       and r.id <> v_report.id;
  end if;

  update public.reports r
     set status = case p_action
                    when 'reviewing' then 'reviewing'
                    when 'dismiss' then 'dismissed'
                    else 'resolved'
                  end,
         reviewed_by = v_user,
         reviewed_at = now(),
         resolution_note = case when v_note = '' then r.resolution_note else v_note end
   where r.id = p_report_id
  returning * into v_report;

  return v_report;
end;
$$;

revoke all on function public.review_report(uuid, text, text) from public, anon;
grant execute on function public.review_report(uuid, text, text) to authenticated, service_role;

-- Also surface report status changes in realtime (RLS still applies per user).
do $$
declare
  tbl text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach tbl in array array['reports'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- 4. MEDIA STORAGE BUCKET ------------------------------------------------------

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'nova-media', 'nova-media', true, 15728640,
      array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
    )
    on conflict (id) do update
      set public = excluded.public,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    execute $sql$drop policy if exists "nova_media_insert_own" on storage.objects$sql$;
    execute $sql$
      create policy "nova_media_insert_own" on storage.objects
        for insert to authenticated
        with check (
          bucket_id = 'nova-media'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        )
    $sql$;

    execute $sql$drop policy if exists "nova_media_update_own" on storage.objects$sql$;
    execute $sql$
      create policy "nova_media_update_own" on storage.objects
        for update to authenticated
        using (
          bucket_id = 'nova-media'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        )
        with check (
          bucket_id = 'nova-media'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        )
    $sql$;

    execute $sql$drop policy if exists "nova_media_delete_own" on storage.objects$sql$;
    execute $sql$
      create policy "nova_media_delete_own" on storage.objects
        for delete to authenticated
        using (
          bucket_id = 'nova-media'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        )
    $sql$;
  end if;
end $$;

-- 5. WEB PUSH SUBSCRIPTIONS ----------------------------------------------------

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  layer_id uuid references public.layers(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) <= 256),
  auth text not null check (char_length(auth) <= 256),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
create index if not exists push_subscriptions_layer_idx on public.push_subscriptions (layer_id);

drop trigger if exists set_push_subscriptions_updated_at on public.push_subscriptions;
create trigger set_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (layer_id is null or public.owns_layer(layer_id))
  );

drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (layer_id is null or public.owns_layer(layer_id))
  );

drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- 6. NOTIFY POSTGREST ----------------------------------------------------------

notify pgrst, 'reload schema';
