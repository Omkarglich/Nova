# NOVA

A privacy-first social platform for Gen Z and college students, built with
**React 19 + Vite 8 + TypeScript 7 + Tailwind v4 + React Router 7**, with a
production PostgreSQL/Supabase schema under `supabase/`.

NOVA is built around three ideas:

1. **One Account, one Profile** - your Account (private login) has exactly one
   Profile: name, handle, bio, interests and privacy. Posts, Stories, Comments
   and Chats all belong to that one Profile, so there is nothing to switch.
2. **Privacy is the default** - a private Profile is hidden from Discover,
   Circles are invite-only, and Message Requests, off-by-default receipts and
   Active Status, a Privacy Score and a Consent History keep you in control.
3. **Anonymous discussions + Circles** - standalone anonymous threads with a new
   Anonymous Name per thread (no Community needed), plus private Circles for
   your trusted people.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
```

**Demo mode:** there are no Supabase credentials in this build, so the app runs
entirely in your browser. All state is stored in `localStorage` under
`nova-store-v1` and starts from seeded demo data (Profile, Posts, Stories,
Circles, Chats, anonymous threads, notifications). Use **"Try demo
account"** on the landing page to jump straight in. To reset, clear the
`nova-store-v1` key in DevTools (or run `localStorage.removeItem('nova-store-v1')`)
and reload.

## Features

| Area | What you get |
| --- | --- |
| Account + Profile | Onboarding, one Profile per Account, public/private Profile, follow requests, Campus Verified badge, Profile editor |
| Home / Feed | Text, image and video Posts, Stories with 24h TTL, Like, Comment, Share, Save, audience picker (Followers / Circle) |
| Discover | Search, Interests, Trending, suggested Profiles |
| Circles | Private groups with their own Posts, Stories and group Chat |
| Anonymous | Standalone anonymous feed: threads with a new Anonymous Name per thread, replies, upvotes, locked threads, no Community needed |
| Chat | Private Messages, Message Request flow, Circle chats, read receipts that respect privacy settings |
| Privacy Center | Privacy Score, policy controls (DM / Comment / Discoverable), Active Status, Read Receipts, Story Receipts, Consent History, Blocked & Muted, device sessions, Download Data, Delete Account |
| Notifications | Likes, Comments, Follows, Stories, Discussions, Privacy alerts, mark all as read |
| Feature Guide | In-app guide explaining every feature in simple Hinglish |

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

- The Supabase SQL in `supabase/` was **authored for this project** and
  validated on **PGlite (PostgreSQL 19 WASM)** with a Supabase auth stub -
  179 checks covering onboarding, one Profile per Account, follows, Posts,
  Circles, Stories, Chat, Message Requests, receipts, standalone Anonymous
  threads, notifications, Reports, consents, Blocks/Mutes, account deletion and
  RLS.
- It has **not been run against a live Supabase/Postgres project** (no
  credentials or CLI were available here).
- The frontend currently runs in **localStorage demo mode** and is not wired to
  Supabase yet. `.env.example` lists the variables to set when you connect it.

To apply the backend, follow [`supabase/README.md`](./supabase/README.md).

## Tech stack

React 19, Vite 8, TypeScript 7, Tailwind CSS v4, React Router 7,
lucide-react, self-hosted Inter + Plus Jakarta Sans via Fontsource, and
Supabase/PostgreSQL SQL.
