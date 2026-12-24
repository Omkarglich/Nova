# NOVA — Working Rules

## Standing rule: push every change to GitHub

- After **every** change in this repo, commit and push to `origin main` (`git push origin main`).
- Never finish a task leaving uncommitted work in this folder.
- Commit messages should be short and clear (e.g. `Fix: comment composer keeps text on failure`).

## Secrets

- **Never commit `.env.local`**, access tokens (PAT), or service-role keys.
- `.env.local` holds only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key) and is gitignored.
- `.env.example` is safe to commit.

## Stack & commands

- React 19 + Vite 8 + TypeScript + Tailwind v4 + React Router 7 + `@supabase/supabase-js`.
- Dev server: `npm run dev -- --port 3000 --strictPort` → http://localhost:3000
- Checks after code changes: `npx tsc --noEmit` and `npm run build`

## Supabase

- Remote project: `mwzwdxeuqpbicpulwlek` (NOVA). Schema/functions/RLS live in `supabase/migrations/*.sql`.
- Editing SQL files does **not** auto-apply them to the remote project; apply via Supabase SQL Editor / Management API / CLI.
- Demo data is seeded remotely (6 demo Profiles, 8 Posts, 5 Stories, 5 Anonymous threads, seed chat).
- `supabase/seed.sql` seeds only Interests + `alias_pool`.

## Repo layout notes

- One Profile per Account: `layers` state array holds one own entry (internal `layers` naming kept intentionally).
- `C:\Users\Omkar\OneDrive\Documents\GitHub\Nova` is another clone of the same GitHub repo; push updates from here, and pull there if needed.
- Local demo mode ("Demo dekho") uses browser localStorage only; real signup/login writes to Supabase.
