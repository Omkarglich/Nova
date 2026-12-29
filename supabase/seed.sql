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
-- Har thread/reply par ek naya alias is pool se random pick hota hai.

insert into public.alias_pool (alias, alias_color) values
  ('Neela Pankh', '#38BDF8'),
  ('Sunehra Tara', '#FBBF24'),
  ('Hara Patra', '#34D399'),
  ('Gulabi Baadal', '#F472B6'),
  ('Chandi Sitara', '#CBD5E1'),
  ('Peele Pankh', '#FACC15'),
  ('Neeli Lehar', '#60A5FA'),
  ('Lal Dhaga', '#FB7185'),
  ('Safed Kagaz', '#E2E8F0'),
  ('Kaali Raat', '#A78BFA')
on conflict (alias) do update
  set alias_color = excluded.alias_color;
