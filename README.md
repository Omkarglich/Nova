# NOVA

A privacy-first social platform for Gen Z, built with
**React 19 + Vite 8 + TypeScript 7 + Tailwind v4 + React Router 7**, with a
production PostgreSQL/Supabase schema under `supabase/`.

NOVA is built around three ideas:

1. **One Account, many Life Modes** - your Account (private login) holds
   independent identities for Friends, Creator, Secret and custom modes.
   Each mode has its own profile, posts, stories, chats and
   notifications, and nothing leaks between modes unless you explicitly cross-post.
2. **Privacy is the default** - a private Profile is hidden from Discover,
   Circles are invite-only, and Message Requests, off-by-default receipts and
   Active Status, a Privacy Score and a Consent History keep you in control.
3. **Anonymous discussions + Circles** - standalone anonymous threads with a new
   Anonymous Name per thread (no Community needed), plus private Circles for
   your trusted people.

## Run it

```bash
npm install
npm run dev -- --port 3000 --strictPort   # http://localhost:3000
npm run build    # typecheck + production build
```

**Demo mode:** without Supabase credentials the app runs entirely in your
browser. With `.env.local` present, new signups go through Supabase Auth
(email + password + email verification). All demo state is stored
in `localStorage` under `nova-store-v1` and starts from seeded demo data
(Profile, Posts, Stories, Circles, Chats, anonymous threads, notifications).
To reset, clear the `nova-store-v1` key in DevTools (or run
`localStorage.removeItem('nova-store-v1')`) and reload.

## Features

| Area | What you get |
| --- | --- |
| Account + Profile | One Account with many Life Modes, email verification before Profile creation, public/private Profile, follow requests, Profile editor |
| Life Modes | Friends, Creator, Secret and up to 8 custom identities; per-mode profiles, feeds, chats and notifications; explicit cross-posting; Secret-mode anonymous threads; server-side isolation |
| Home / Feed | Text, image and video Posts, Stories with 24h TTL, Like, Comment, Share, Save, audience picker (Followers / Circle) |
| Blinks | Friends-mode-only view-once photo/video messages with live camera capture (photo/video, flip camera) or upload, multiple recipients, caption, Chat reply, Opened receipts, 24h expiry; server-side RLS + RPC enforcement |
| Discover | Search, Interests, Trending, suggested Profiles |
| Circles | Private groups with their own Posts, Stories and group Chat |
| Anonymous | Standalone anonymous feed: threads with a new Anonymous Name per thread, replies, upvotes, locked threads, no Community needed |
| Chat | Private Messages, Message Request flow, Circle chats, read receipts that respect privacy settings |
| Privacy Center | Privacy Score, policy controls (DM / Comment / Discoverable), Active Status, Read Receipts, Story Receipts, Consent History, Blocked & Muted, device sessions, Download Data, Delete Account |
| Notifications | Likes, Comments, Follows, Stories, Blinks, Discussions, Privacy alerts, mark all as read |
| Feature Guide | In-app guide explaining every feature in simple English |

Feature names are common social-media names; see [`NAMING.md`](./NAMING.md) for
the full mapping and the internal names that were intentionally kept.

## Project structure

```
src/
  components/   Layout, cards, modals, Feature Guide, UI primitives
  pages/        Landing, Onboarding, Feed, Discover, Profile, Circles,
                Anonymous, Chat, Notifications, Privacy
  store/        AppContext (state + actions, persisted to localStorage)
  data/         seed.ts (demo data)
  lib/          brand.ts (Feature Guide copy, interests, gradients), utils
  types.ts      shared TypeScript types
supabase/
  migrations/   000001 tables, 000002 functions/RPCs/triggers, 000003 RLS + grants
  seed.sql      Interests and the Anonymous Name pool
  tests/        smoke.test.mjs (PGlite)
  README.md     backend design, apply instructions, caveats
```

## Backend status (honest note)

- The Supabase SQL in `supabase/` is validated on **PGlite (PostgreSQL 19 WASM)**
  with a Supabase auth stub. The React app connects to Supabase when
  `.env.local` has `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, and falls
  back to local demo mode otherwise.
- **Required migrations:** apply the `supabase/migrations/*.sql` files in order
  through `20261228000001_blinks.sql` (Life Modes, moderation/media/push,
  campus removal and Blinks) to the remote project via the Supabase SQL Editor /
  CLI; editing the files does not apply them.
- **Email verification setup:** enable *Confirm email* and configure SMTP +
  Redirect URLs in Supabase Auth for real inbox delivery and strict server-side
  enforcement. See [`supabase/README.md`](./supabase/README.md#signup-email-verification).

To apply the backend, follow [`supabase/README.md`](./supabase/README.md).

## Tech stack

React 19, Vite 8, TypeScript 7, Tailwind CSS v4, React Router 7,
lucide-react, self-hosted Inter + Plus Jakarta Sans via Fontsource, and
Supabase/PostgreSQL SQL.
