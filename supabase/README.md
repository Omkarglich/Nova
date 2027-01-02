# NOVA Supabase Backend

Production SQL for NOVA: PostgreSQL schema, `security definer` RPCs, Row Level
Security policies and least-privilege grants.

> **Status:** the core migrations (`20261222000001`-`000003`), Life Modes
> (`20261224000001`) and `seed.sql` are validated on **PGlite** (PostgreSQL 19
> compiled to WASM) with a small Supabase `auth` stub. The newer additive
> migrations (`20261226000001_live_realtime_and_report_isolation.sql`,
> `20261226000002_moderation_media_push.sql`,
> `20261227000001_remove_campus.sql` and `20261228000001_blinks.sql`) are
> idempotent and must be applied to the existing Supabase project for realtime,
> moderation, media uploads, push subscriptions, campus-feature removal and
> Blinks to work.

## Files

| File | What it does |
| --- | --- |
| `migrations/20261222000001_nova_tables.sql` | 30 tables, constraints, indexes, deferred FK |
| `migrations/20261222000002_nova_functions.sql` | 53 helper / trigger / RPC functions |
| `migrations/20261222000003_nova_rls.sql` | RLS enabled on every table, policies, column grants |
| `migrations/20261224000001_life_modes.sql` | Life Modes identities, isolation helpers, mode RPCs, `cross_post`, verified-email check in `complete_onboarding` |
| `migrations/20261226000001_live_realtime_and_report_isolation.sql` | Realtime publication for chat/notifications + report reads/writes scoped to the active mode |
| `migrations/20261226000002_moderation_media_push.sql` | `profiles.is_moderator`, report snapshots + `review_report` RPC, `nova-media` Storage bucket/policies, `push_subscriptions` + RLS, realtime `reports` |
| `migrations/20261227000001_remove_campus.sql` | Removes Campus Life Mode + `verified_campus` / college columns, campus consent and Campus / Study Together Interests; converts existing Campus modes to custom |
| `migrations/20261228000001_blinks.sql` | Blinks: Friends-only view-once photo/video table, recipient-safe `blinks_view`, `send_blink` / `open_blink` RPCs, notification type, RLS + grants |
| `functions/push-notify/index.ts` | Edge Function: sends Web Push for new `notifications` rows (optional VAPID setup) |
| `seed.sql` | 16 Interests and 10 Anonymous Names (idempotent) |
| `tests/smoke.test.mjs` | PGlite smoke test: schema + RPCs + RLS + privacy behaviour |

## How to apply

**Supabase SQL Editor (quickest):** paste and run in this order (skip the first
three if the project was already provisioned from them):

1. `migrations/20261222000001_nova_tables.sql`
2. `migrations/20261222000002_nova_functions.sql`
3. `migrations/20261222000003_nova_rls.sql`
4. `migrations/20261224000001_life_modes.sql`
5. `migrations/20261226000001_live_realtime_and_report_isolation.sql`
6. `migrations/20261226000002_moderation_media_push.sql`
7. `migrations/20261227000001_remove_campus.sql`
8. `migrations/20261228000001_blinks.sql`
9. `seed.sql`

All later migrations are idempotent and safe to re-run. **Editing the SQL file
does not apply it remotely.** The latest migrations require:
`20261226000001` for live chat/notifications and active-mode report isolation,
`20261226000002` for the moderation queue, media bucket and push subscriptions,
`20261227000001` to remove Campus/college features from an existing project,
and `20261228000001` for Friends-mode-only Blinks (view-once live-camera or
uploaded photo/video messages that disappear after one open or 24 hours, with a
Chat reply option).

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
  -f migrations/20261226000001_live_realtime_and_report_isolation.sql \
  -f migrations/20261226000002_moderation_media_push.sql \
  -f migrations/20261227000001_remove_campus.sql \
  -f migrations/20261228000001_blinks.sql \
  -f seed.sql
```

## Moderation, media and push setup

Run these after applying the two `20261226` migrations.

### 1. Make an Account a moderator

`profiles.is_moderator` defaults to `false` and is not client-writable. In the
SQL Editor:

```sql
update public.profiles
   set is_moderator = true
 where email = 'you@example.com';
```

Sign out and back in (or refresh the session) so `my_account()` exposes the new
flag. Moderators then get a **Report queue** link (`/moderation`) and can mark
reports reviewing, resolve/dismiss them, or remove the reported post, comment,
story, thread, reply or chat message. Profile reports cannot be removed from the
queue. Removing content hard-deletes the target and auto-resolves sibling open
reports for the same target. Every report stores a content snapshot at insert
time (anonymous threads/replies store only the per-thread alias, never the real
author). Report changes arrive live on `/moderation` via Realtime.

### 2. Media bucket (`nova-media`)

The migration creates the public `nova-media` bucket with a 15 MB limit and
allows `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm` and
`video/quicktime`. Storage policies let signed-in users write only under
`<auth-user-id>/...`; reads are public so feed media URLs work.

- Images are decoded and re-encoded on the device (max 1600 px on the long
  edge, WebP with JPEG fallback) before upload. This removes EXIF/GPS metadata.
- Videos are uploaded as-is (max 15 MB); their embedded metadata is **not**
  stripped.

### 3. Optional Web Push (notifications when NOVA is closed)

Frontend in-tab / PWA notifications work without any secrets once the user
grants browser permission (Privacy -> Device Notifications). For real Web Push
when the app is closed, configure VAPID + the Edge Function:

1. Generate VAPID keys (`npx web-push generate-vapid-keys` or any compatible
   generator). Put the **public** key in `.env.local` as
   `VITE_VAPID_PUBLIC_KEY=...` and restart/redeploy the frontend. Never put the
   private key in a Vite variable.
2. Set Supabase Edge Function secrets:

   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY=... \
     VAPID_PRIVATE_KEY=... \
     VAPID_SUBJECT=mailto:you@example.com \
     PUSH_WEBHOOK_SECRET=some-long-random-string
   ```

3. Deploy the function:

   ```bash
   supabase functions deploy push-notify --no-verify-jwt
   ```

4. In Supabase Dashboard -> Database -> Webhooks, create a webhook on
   `public.notifications`, event `INSERT`, type `HTTP Request`, POST to
   `https://<project-ref>.supabase.co/functions/v1/push-notify` with header
   `x-push-secret: <same PUSH_WEBHOOK_SECRET>` (or
   `Authorization: Bearer <secret>`).

The function checks the shared secret, respects each recipient's
`privacy_settings.notification_preview` (when off it sends a generic body),
deletes dead 404/410 subscriptions, and sends to subscriptions saved for the
recipient's Account on each device (subscriptions are not locked to a single
Life Mode). Logging out removes the device's local + server push subscription.
Without these steps the app still works and shows notifications while NOVA is
open.

### 4. Realtime

`20261226000001` adds `messages`, `conversations`, `conversation_members` and
`notifications` to `supabase_realtime`; `20261226000002` adds `reports`. RLS
policies still apply to every subscriber, and the frontend keeps a periodic
refresh fallback if realtime is unavailable.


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
- **Reports** belong to the active mode's Profile, and reporters can only read
  their own active-mode reports. Each insert snapshots the reported content
  (anonymous threads/replies snapshot only the alias). Moderators
  (`profiles.is_moderator`, surfaced by `my_account()`) can read all reports
  through RLS and act on them with `review_report(...)`, which updates status /
  review note and optionally hard-deletes the reported content. Removing
  content auto-resolves sibling open reports for the same target.
- **Media uploads** go to the public `nova-media` Storage bucket under the
  signed-in user's own folder. Images are re-encoded on-device (stripping
  EXIF/GPS and resizing to 1600 px max); videos upload as-is and keep embedded
  metadata.
- **Web Push** subscriptions live in `push_subscriptions` (own-row RLS). The
  optional `push-notify` Edge Function sends pushes on new `notifications` rows
  when VAPID secrets and a database webhook are configured; otherwise in-tab /
  installed-PWA notifications still work via the service worker.
- **Delete Account** (`delete_my_account()`) deletes the profile row, which
  cascades the Account's Profile and all app data, then removes the
  `auth.users` row when permitted.

## Grants at a glance

- `anon`: nothing (NOVA requires login).
- `authenticated`: `select` on most tables, column-limited `insert`/`update`
  (no counter columns, no `email` or `is_moderator` on profiles, no
  `expires_at` on stories), and `execute` on RPCs. Likes, saves, follows,
  messages, threads, votes, Circles, moderation and account lifecycle are
  RPC-only; `layers` rows are direct-select revoked and exposed through
  `layers_view` (without `user_id`), created/updated by the onboarding and Life
  Mode RPCs. Storage writes are limited to the caller's own folder in
  `nova-media`.
- `service_role`: full access for server-side jobs and moderation.

## Not included yet

- **Automatic orphaned-media cleanup**: deleting a Post/Story/Message row does
  not yet remove its uploaded files from `nova-media` (the media is public, so
  revocation needs a server-side cleanup job using the Storage API).
- **Native mobile push** (APNs/FCM): the current PWA flow uses Web Push only.

See `../NAMING.md` for the UI-to-database naming map and the list of RPCs.
