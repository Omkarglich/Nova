# NOVA Supabase Backend

Production SQL for NOVA: PostgreSQL schema, `security definer` RPCs, Row Level
Security policies and least-privilege grants.

> **Status:** the three migrations and seed file have been validated on
> **PGlite** (PostgreSQL 19 compiled to WASM) with a small Supabase `auth` stub
> using `tests/smoke.test.mjs` (179 checks passing). They have **not** been
> applied to a live Supabase project yet, and the React app does **not** call
> Supabase yet - the frontend still runs in localStorage demo mode.

## Files

| File | What it does |
| --- | --- |
| `migrations/20261222000001_nova_tables.sql` | 30 tables, constraints, indexes, deferred FK |
| `migrations/20261222000002_nova_functions.sql` | 53 helper / trigger / RPC functions |
| `migrations/20261222000003_nova_rls.sql` | RLS enabled on every table, policies, column grants |
| `seed.sql` | 18 Interests and 10 Anonymous Names (idempotent) |
| `tests/smoke.test.mjs` | PGlite smoke test: schema + RPCs + RLS + privacy behaviour |

## How to apply

**Supabase SQL Editor (quickest):** paste and run in this order:

1. `migrations/20261222000001_nova_tables.sql`
2. `migrations/20261222000002_nova_functions.sql`
3. `migrations/20261222000003_nova_rls.sql`
4. `seed.sql`

**Supabase CLI / `supabase db reset`:** migrations + `seed.sql` are picked up
automatically. `000001` creates `profiles` without the `active_layer_id` FK and
adds it at the end of the file (because `layers` references `profiles` too).

**psql:**

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f migrations/20261222000001_nova_tables.sql \
  -f migrations/20261222000002_nova_functions.sql \
  -f migrations/20261222000003_nova_rls.sql \
  -f seed.sql
```

If you change the SQL, re-run the smoke test (from the project root):

```bash
npm install --no-save --package-lock=false @electric-sql/pglite
node supabase/tests/smoke.test.mjs
```

## Design summary

- **Account = `profiles` (1:1 `auth.users`) + `privacy_settings` + `consents`.**
  Signing up triggers `handle_new_user()`, which creates the profile, default
  privacy settings (receipts / active status / analytics OFF, `dm_policy` and
  `comment_policy` = `followers`) and four consents. Consent changes are
  append-audited into `consent_events` by trigger; `set_consent()` also keeps
  `privacy_settings.personalized_recs` / `contact_sync` in sync.
- **One Account, one Profile** (internal table name `layers`, unique `user_id`).**
  Every action is performed by the Profile the Account owns; there is no Layer
  switching, and a unique index enforces exactly one Profile per Account.
  `owns_layer(layer_id)` is the building block of every policy and RPC.
  `active_layer_for(user_id)` resolves the caller's Profile. `complete_onboarding()`
  is an upsert, and `create_layer` / `delete_layer` / `set_active_layer` are gone.
- **Follows** are `accepted` immediately only when the target Profile is
  `public` + `open`; otherwise they become `pending` requests the owner answers
  with `respond_follow_request()`. `invite` Profiles cannot be requested.
- **Posts / Stories** carry an `audience` of `followers` or `circle` (the old
  `community` audience is removed). `can_view_post()` / `can_view_story()` are the single source of
  truth and also enforce Blocks both ways. `expires_at` on Stories is not
  insertable by clients, so the 24h TTL cannot be extended.
- **Circles** are private: only members (via `can_view_circle`) can read the
  Circle, its members, its Posts/Stories and its group Chat. Adding a member
  also adds their Profile to the Circle Chat (`sync_circle_chat_members`).
- **Chat.** A DM auto-accepts when the recipient's `dm_policy` allows the
  sender (`everyone`, or `followers` when the sender is an accepted follower);
  otherwise the recipient gets a pending **Message Request** and the sender may
  send only one introductory message until it is accepted. Declined requests
  cannot be re-sent. `chat_receipts()` hides `last_read_at` unless the reader
  has `read_receipts` ON.
- **Story view receipts** are only recorded when the *viewer* has
  `story_receipts` ON; otherwise `mark_story_seen()` is a no-op.
- **Anonymous discussions are standalone.** Threads and replies store only a
  per-thread alias from `alias_pool` (replies avoid aliases already used in that
  thread). The real author mapping lives in `thread_authors` /
  `thread_reply_authors`, which are RLS owner-only and written only by the
  `security definer` RPCs - other users cannot read them. Any signed-in user can
  read threads and replies, create a thread, reply and vote (no Community
  membership); `locked` threads reject new replies.
- **Counters** (`followers_count`, `posts_count`, `likes_count`,
  `comments_count`, `replies_count`, `upvotes_count`) are maintained by
  triggers on the underlying tables and are not client-writable.
- **Reports** are write-only from the client (insert as your own Profile, read
  your own); moderation happens with the `service_role` / dashboard.
- **Delete Account** (`delete_my_account()`) deletes the profile row, which
  cascades the Account's Profile and all app data, then removes the
  `auth.users` row when permitted.

## Grants at a glance

- `anon`: nothing (NOVA requires login).
- `authenticated`: `select` on most tables, column-limited `insert`/`update`
  (no counter columns, no `email` on profiles, no `expires_at` on stories), and
  `execute` on RPCs. Likes, saves, follows, messages, threads, votes, Circles
  and account lifecycle are RPC-only; `layers` rows are created/updated by
  `complete_onboarding()` so clients cannot insert a second Profile.
- `service_role`: full access for server-side jobs and moderation.

## Not included yet

- **Storage buckets** (post images/videos, story media, avatars). The schema
  stores media as URL/gradient text columns; create public/private buckets and
  storage policies before enabling uploads.
- **Realtime** subscriptions (chat, notifications) and **Edge Functions**
  (campus email verification, media cleanup).
- **Frontend data adapter**: `src/store/AppContext.tsx` currently uses
  `localStorage` (`nova-store-v1`); swap its actions for these RPCs when
  credentials are available. `.env.example` lists the two Vite variables.

See `../NAMING.md` for the UI-to-database naming map and the list of RPCs.
