-- ============================================================================
-- NOVA - seed.sql
-- Reference data for a fresh NOVA database: Interests and the Anonymous Name
-- pool (mirrors src/data/seed.ts). Safe to re-run.
--
-- Run AFTER the three migrations (Supabase SQL Editor, psql, or `supabase db
-- reset`, which applies supabase/migrations + supabase/seed.sql in order).
--
-- NOTE: validated on PGlite (PostgreSQL 19 WASM) with a Supabase auth stub
-- via supabase/tests/smoke.test.mjs; not yet applied to a live Supabase project.
-- ============================================================================

-- 1. INTERESTS ----------------------------------------------------------------

insert into public.interests (name, emoji, sort_order) values
  ('Chai', '☕', 1),
  ('Coding', '💻', 2),
  ('Music', '🎧', 3),
  ('Photography', '📷', 4),
  ('Travel', '🧳', 5),
  ('Books', '📚', 6),
  ('Cricket', '🏏', 7),
  ('Fashion', '👗', 8),
  ('Startups', '🚀', 9),
  ('Art', '🎨', 10),
  ('Poetry', '✍️', 11),
  ('Fitness', '🏃', 12),
  ('Films', '🎬', 13),
  ('Food', '🍜', 14),
  ('Gaming', '🎮', 15),
  ('Debate', '🎙️', 16)
on conflict (name) do update
  set emoji = excluded.emoji,
      sort_order = excluded.sort_order;

-- 2. ANONYMOUS NAME POOL ------------------------------------------------------
-- A new alias is picked at random from this pool for every thread/reply.

delete from public.alias_pool
where alias in (
  'Neela Pankh', 'Sunehra Tara', 'Hara Patra', 'Gulabi Baadal', 'Chandi Sitara',
  'Peele Pankh', 'Neeli Lehar', 'Lal Dhaga', 'Safed Kagaz', 'Kaali Raat'
);

insert into public.alias_pool (alias, alias_color) values
  ('Blue Feather', '#38BDF8'),
  ('Golden Star', '#FBBF24'),
  ('Green Leaf', '#34D399'),
  ('Pink Cloud', '#F472B6'),
  ('Silver Star', '#CBD5E1'),
  ('Yellow Feather', '#FACC15'),
  ('Blue Wave', '#60A5FA'),
  ('Red Thread', '#FB7185'),
  ('White Paper', '#E2E8F0'),
  ('Dark Night', '#A78BFA')
on conflict (alias) do update
  set alias_color = excluded.alias_color;
