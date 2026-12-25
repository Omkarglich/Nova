# NOVA Supabase Backend

Production SQL for NOVA: PostgreSQL schema, `security definer` RPCs, Row Level
Security policies and least-privilege grants.

> **Status:** all four migrations (`20261222000001`-`000003` and
> `20261224000001_life_modes.sql`) and `seed.sql` are validated on **PGlite**
> (PostgreSQL 19 compiled to WASM) with a small Supabase `auth` stub. The
> Life Modes migration must be applied to an existing Supabase project before
> the Life Modes frontend can talk to it.

## Files

| File | What it does |
| --- | --- |
| `migrations/20261222000001_nova_tables.sql` | 30 tables, constraints, indexes, deferred FK |
| `migrations/20261222000002_nova_functions.sql` | 53 helper / trigger / RPC functions |
| `migrations/20261222000003_nova_rls.sql` | RLS enabled on every table, policies, column grants |
| `migrations/20261224000001_life_modes.sql` | Life Modes identities, isolation helpers, mode RPCs, `cross_post`, verified-email check in `complete_onboarding` |
| `seed.sql` | 18 Interests and 10 Anonymous Names (idempotent) |
| `tests/smoke.test.mjs` | PGlite smoke test: schema + RPCs + RLS + privacy behaviour |

## How to apply

**Supabase SQL Editor (quickest):** paste and run in this order (skip the first
three if the project was already provisioned from them):

1. `migrations/20261222000001_nova_tables.sql`
2. `migrations/20261222000002_nova_functions.sql`
3. `migrations/20261222000003_nova_rls.sql`
4. `migrations/20261224000001_life_modes.sql`
5. `seed.sql`

`20261224000001_life_modes.sql` is idempotent and safe to re-run. It is
required for `life_modes`, `layers_view`, the mode RPCs and the latest
`complete_onboarding`. **Editing the SQL file does not apply it remotely.**

**Supabase CLI / `supabase db reset`:** migrations + `seed.sql` are picked up
automatically. `000001` creates `profiles` without the `active_layer_id` FK and
adds it at the end of the file (because `layers` references `profiles` too).

**psql:**

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f migrations/20261222000001_nova_tables.sql \
  -f migrations/20261222000002_nova_functions.sql \
  -f migrations/20261222000003_nova_rls.sql \
  -f migrations/20261224000001_life_modes.sql \
  -f seed.sql
```

## Signup email verification

**Current development status:** email verification is paused while the rest of
NOVA is being built. `EMAIL_VERIFICATION_ENABLED` in
`src/lib/signupVerification.ts` is `false`, so signup skips the email step and
creates the NOVA Profile immediately. Keep **Confirm email** OFF in Supabase
(Authentication -> Sign In / Providers -> Email) while it is paused;
otherwise signup shows a clear error asking you to turn it off.

The full flow is kept in the code and turns back on by setting
`EMAIL_VERIFICATION_ENABLED = true`. When enabled, the signup UI sends an email
verification link before creating the NOVA Profile (`complete_onboarding` only
runs after verification). For production delivery and strict server-side
enforcement:

1. **Authentication -> Sign In / Providers -> Email -> Confirm email** ON.
2. **Authentication -> URL Configuration:** Site URL = app origin, and add the
   app origin (for example `http://localhost:3000/**` locally) to Redirect URLs.
3. Configure **custom SMTP** so verification emails reach real inboxes.

When "Confirm email" is OFF, Supabase signs the user up immediately; the app
still sends a one-time magic-link email and gates the Profile behind it, and
`complete_onboarding` checks `auth.users.email_confirmed_at`. With
"Confirm email" ON, that check enforces verification on the server as well.
If a user opens the link on another device, the verified screen asks for their
password once so the original tab can resume the session.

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
- **One Account, many Life Modes** (internal identity table name `layers`).
  `life_modes` maps every mode to its own `layers` row, so each identity has
  separate content, chats, notifications, discovery settings and visibility.
  `owns_active_layer(layer_id)` is the building block of every write policy;
  `active_layer_for(user_id)` resolves the caller's currently selected mode.
  `complete_onboarding()` creates the Friends mode Profile and seeds the other
  default modes. SECRET mode exposes anonymous threads only; named posts,
  stories and chats require a non-secret active mode. Cross-mode sharing goes
  through `cross_post(..., p_confirmed => true)` and is never automatic.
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
  and account lifecycle are RPC-only; `layers` rows are direct-select revoked and
  exposed through `layers_view` (without `user_id`), created/updated by the
  onboarding and Life Mode RPCs.
- `service_role`: full access for server-side jobs and moderation.

## Not included yet

- **Storage buckets** (post images/videos, story media, avatars). The schema
  stores media as URL/gradient text columns; create public/private buckets and
  storage policies before enabling uploads.
- **Realtime** subscriptions (chat, notifications) and **Edge Functions**
  (media cleanup).
- **Campus email-domain verification**: the signup form verifies that the user
  controls their email address, but does not yet check a college email domain
  before granting the Campus Verified badge.

See `../NAMING.md` for the UI-to-database naming map and the list of RPCs.
