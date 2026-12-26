-- ============================================================================
-- Realtime chat/notifications + active-mode report isolation
--
--  * Adds the chat + notifications tables to the supabase_realtime publication
--    so the client can receive live message / notification / request events.
--  * Realtime still enforces each table's RLS policies per subscriber.
--  * Reports are written and read only from the currently active Life Mode.
--
-- Idempotent: safe to run more than once.
-- ============================================================================

-- 1. Realtime publication ------------------------------------------------------

do $$
declare
  tbl text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach tbl in array array['messages', 'conversations', 'conversation_members', 'notifications'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- 2. Reports belong to the active mode's layer --------------------------------

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated
  with check (public.owns_active_layer(reporter_layer_id));

drop policy if exists reports_select_own on public.reports;
create policy reports_select_own on public.reports
  for select to authenticated
  using (reporter_layer_id = public.active_layer_for(auth.uid()));
