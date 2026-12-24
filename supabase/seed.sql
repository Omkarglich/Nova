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
  ('Campus', '🎓', 1),
  ('Chai', '☕', 2),
  ('Coding', '💻', 3),
  ('Music', '🎧', 4),
  ('Photography', '📷', 5),
  ('Travel', '🧳', 6),
  ('Books', '📚', 7),
  ('Cricket', '🏏', 8),
  ('Fashion', '👗', 9),
  ('Startups', '🚀', 10),
  ('Art', '🎨', 11),
  ('Poetry', '✍️', 12),
  ('Fitness', '🏃', 13),
  ('Study Together', '📖', 14),
  ('Films', '🎬', 15),
  ('Food', '🍜', 16),
  ('Gaming', '🎮', 17),
  ('Debate', '🎙️', 18)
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
