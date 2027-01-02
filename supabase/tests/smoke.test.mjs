import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Smoke test for the NOVA Supabase schema + RLS + RPCs.
// Runs on PGlite (PostgreSQL compiled to WASM) with a tiny Supabase auth stub.
//
// Usage (from the project root):
//   npm install --no-save --package-lock=false @electric-sql/pglite
//   node supabase/tests/smoke.test.mjs
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite();

const setup = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb, email_confirmed_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
`;
await db.exec(setup);
const migrations = fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
for (const rel of [...migrations.map((f) => `migrations/${f}`), 'seed.sql']) {
  await db.exec(fs.readFileSync(path.join(root, rel), 'utf8'));
}

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const D = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
await db.query(
  `insert into auth.users (id, email, raw_user_meta_data) values
   ($1, 'aarav@example.com', '{"name":"Aarav"}'),
   ($2, 'bhavya@example.com', '{"name":"Bhavya"}'),
   ($3, 'chirag@example.com', '{"name":"Chirag"}'),
   ($4, 'diya@example.com', '{"name":"Diya"}')`,
  [A, B, C, D],
);

let pass = 0;
let fail = 0;
const fails = [];
function ok(cond, msg, extra) {
  if (cond) { pass++; return; }
  fail++;
  fails.push(msg + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  console.log('FAIL:', msg, extra !== undefined ? extra : '');
}
function eq(actual, expected, msg) {
  ok(JSON.stringify(actual) === JSON.stringify(expected), msg, { actual, expected });
}
async function as(userId) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? '']);
  await db.exec('set role authenticated');
}
async function pg() { await db.exec('reset role'); }
async function q(sql, params = []) { return (await db.query(sql, params)).rows; }
async function expectError(sql, params, pattern, msg) {
  try {
    await db.query(sql, params);
    ok(false, msg + ' (expected error, got success)');
  } catch (e) {
    ok(pattern.test(e.message), msg + ' (wrong error: ' + e.message + ')');
  }
}
async function expectPgError(sql, pattern, msg) {
  try { await db.exec(sql); ok(false, msg + ' (expected error, got success)'); }
  catch (e) { ok(pattern.test(e.message), msg + ' (wrong error: ' + e.message + ')'); }
}
async function activate(userId, kind) {
  await as(userId);
  const mode = (await q('select id, layer_id from public.life_modes where kind = $1', [kind]))[0];
  if (!mode) throw new Error(`No ${kind} mode for ${userId}`);
  await q('select public.switch_life_mode($1)', [mode.id]);
  return (await q('select * from public.layers_view where id = $1', [mode.layer_id]))[0];
}

// ---------- 1. SIGNUP TRIGGER ----------
{
  await pg();
  eq((await q('select count(*)::int c from public.profiles'))[0].c, 4, 'signup trigger creates 4 profiles');
  eq((await q('select count(*)::int c from public.privacy_settings'))[0].c, 4, 'signup trigger creates privacy settings');
  eq((await q('select count(*)::int c from public.consents'))[0].c, 12, 'signup trigger creates 3 consents per user');
  eq((await q('select count(*)::int c from public.consent_events'))[0].c, 12, 'consent insert is audited');
  eq((await q('select name, email from public.profiles where id = $1', [A]))[0], { name: 'Aarav', email: 'aarav@example.com' }, 'profile seeded from auth.users');
}

// ---------- 2. ONBOARDING + LAYERS ----------
let layerA, layerB, layerC, layerD;
{
  await as(A);
  const rows = await q(`select * from public.complete_onboarding(
    p_name => 'Aarav', p_layer_name => 'Aarav', p_handle => '@aarav',
    p_bio => 'Hello', p_privacy => 'private', p_interests => array['Chai','Music'])`);
  layerA = rows[0];
  eq([layerA.privacy, layerA.join_policy, layerA.discoverable, layerA.is_default, layerA.handle], ['private', 'approval', false, true, '@aarav'], 'onboarding creates private default Layer');
  const acct = await q('select * from public.my_account()');
  eq([acct[0].onboarded, acct[0].email, acct[0].active_layer_id], [true, 'aarav@example.com', layerA.id], 'my_account reflects onboarding');

  await as(B);
  layerB = (await q(`select * from public.complete_onboarding(
    p_name => 'Bhavya', p_layer_name => 'Bhavya', p_handle => '@bhavya',
    p_bio => 'Public layer', p_privacy => 'public', p_interests => array['Photography'])`))[0];
  eq([layerB.privacy, layerB.join_policy, layerB.discoverable, layerB.is_default], ['public', 'open', true, true], 'onboarding creates public open Layer');

  await as(C);
  layerC = (await q(`select * from public.complete_onboarding(
    p_name => 'Chirag', p_layer_name => 'Chirag', p_handle => '@chirag',
    p_bio => 'Hi', p_privacy => 'public', p_interests => array['Coding'])`))[0];

  await as(D);
  layerD = (await q(`select * from public.complete_onboarding(
    p_name => 'Diya', p_layer_name => 'Diya', p_handle => '@diya',
    p_bio => 'Hi', p_privacy => 'private', p_interests => array['Books'])`))[0];

  // one Profile per Account: re-onboarding updates the same row
  await as(C);
  const again = (await q(`select * from public.complete_onboarding(
    p_name => 'Chirag', p_layer_name => 'Chirag Updated', p_handle => '@chirag',
    p_bio => 'Updated bio', p_privacy => 'public', p_interests => array['Coding'])`))[0];
  ok(again.id === layerC.id && again.name === 'Chirag Updated', 're-running onboarding updates the same Profile');
  eq((await q('select count(*)::int c from public.layers_view where is_own'))[0].c, 3, 'Account has exactly three default Life Modes');
  layerC = again;

  await pg();
  await expectPgError(`insert into public.life_modes (user_id, layer_id, kind, name) values ('${C}', '${layerC.id}', 'custom', 'Dup')`, /life_modes_layer_id_key|duplicate key/, 'database rejects a second Life Mode for the same Profile');

  await as(D);
  await expectError(`select * from public.complete_onboarding('Diya', 'Diya', '@aarav', '', 'private')`, [], /already liya/, 'duplicate handle rejected across Profiles');

  // RLS on layers
  await as(A);
  eq((await q('select count(*)::int c from public.layers'))[0].c, 6, 'A sees own three modes plus three public Creator Profiles');
  await expectPgError(`select email from public.profiles`, /permission denied/, 'email column not readable by authenticated');
  const profs = await q('select id, name from public.profiles');
  eq(profs.length, 4, 'public profile columns readable');
  const upd = await q(`update public.layers set bio = 'hacked' where id = $1 returning id`, [layerB.id]);
  eq(upd.length, 0, 'cannot update another user Layer');
  await expectPgError(`update public.layers set followers_count = 999 where id = '${layerA.id}'`, /permission denied/, 'counter columns are not directly updatable');
  const own = await q(`update public.layers set bio = 'Hello NOVA' where id = $1 returning bio`, [layerA.id]);
  eq(own[0]?.bio, 'Hello NOVA', 'owner can update own Layer bio');
  const priv = await q(`update public.layers set privacy = 'private', join_policy = 'approval', discoverable = true where id = $1 returning discoverable`, [layerA.id]);
  eq(priv[0]?.discoverable, true, 'private Profile can opt in to being discoverable');
  await q(`update public.layers set discoverable = false where id = $1`, [layerA.id]);
}

// Every Default mode exists; switch everyone to Creator for the public flows.
const friendsA = layerA, friendsB = layerB, friendsC = layerC, friendsD = layerD;
layerA = await activate(A, 'creator');
layerB = await activate(B, 'creator');
layerC = await activate(C, 'creator');
layerD = await activate(D, 'creator');

// ---------- 3. FOLLOWS ----------
{
  await as(A);
  eq((await q('select public.follow_layer($1, $2) as s', [layerB.id, layerA.id]))[0].s, 'accepted', 'follow public/open Layer auto-accepts');
  eq((await q('select public.follow_layer($1, $2) as s', [layerB.id, layerA.id]))[0].s, 'accepted', 'follow is idempotent');
  await expectError('select public.follow_layer($1, $2)', [layerA.id, layerA.id], /Apni hi Profile/, 'cannot follow own Profile');

  await as(A);
  await q(`update public.layers set join_policy = 'approval' where id = $1`, [layerA.id]);
  await as(B);
  eq((await q('select public.follow_layer($1, $2) as s', [layerA.id, layerB.id]))[0].s, 'pending', 'follow approval-only Layer creates request');
  eq((await q('select followers_count, following_count from public.layers where id = $1', [layerA.id]))[0], { followers_count: 0, following_count: 1 }, 'pending request does not change counts (A still follows B, B follow is pending)');
  const pending = await q(`select * from public.layer_follows where follower_layer_id = $1 and followed_layer_id = $2`, [layerB.id, layerA.id]);
  eq(pending.length, 1, 'follower can see own pending request');

  await as(A);
  const reqNote = await q(`select title, type from public.notifications where user_id = $1 and type = 'follow' order by created_at desc limit 1`, [A]);
  eq(reqNote[0], { title: 'Naya follow request', type: 'follow' }, 'follow request notification created');
  eq((await q('select public.respond_follow_request($1, $2, true) as s', [layerB.id, layerA.id]))[0].s, 'accepted', 'owner accepts follow request');
  await expectError('select public.respond_follow_request($1, $2, true)', [layerB.id, layerA.id], /nahi mili/, 'accepting twice fails');
  eq((await q('select followers_count, following_count from public.layers where id = $1', [layerA.id]))[0], { followers_count: 1, following_count: 1 }, 'accepted follow updates both counts');
  await expectError('select public.respond_follow_request($1, $2, true)', [layerB.id, layerA.id], /nahi mili/, 'cannot accept already accepted request');

  await as(C);
  eq((await q('select public.follow_layer($1, $2) as s', [layerA.id, layerC.id]))[0].s, 'pending', 'C requests A');
  await as(A);
  eq((await q('select public.respond_follow_request($1, $2, false) as s', [layerC.id, layerA.id]))[0].s, 'declined', 'owner declines request');
  eq((await q('select count(*)::int c from public.layer_follows where follower_layer_id = $1 and followed_layer_id = $2', [layerC.id, layerA.id]))[0].c, 0, 'declined request is removed');

  // unfollow / cancel
  await as(C);
  eq((await q('select public.follow_layer($1, $2) as s', [layerB.id, layerC.id]))[0].s, 'accepted', 'C follows B');
  await q('select public.unfollow_layer($1, $2)', [layerB.id, layerC.id]);
  eq((await q('select count(*)::int c from public.layer_follows where follower_layer_id = $1 and followed_layer_id = $2', [layerC.id, layerB.id]))[0].c, 0, 'unfollow removes follow');
}
// ---------- 4. POSTS / LIKES / COMMENTS / SAVES ----------
let postB, postA, postPublicA, postCircle;
{
  await as(B);
  postB = (await q(`select * from public.create_post($1, 'Bhavya ka pehla Post', 'followers', null, array['Music'])`, [layerB.id]))[0];
  ok(postB && postB.likes_count === 0, 'create_post returns Post');
  eq((await q('select posts_count from public.layers where id = $1', [layerB.id]))[0].posts_count, 1, 'posts_count incremented');
  await expectError(`select * from public.create_post($1, '', 'followers')`, [layerB.id], /kuch content/, 'empty Post rejected');
  await expectError(`select * from public.create_post($1, 'x', 'community', null)`, [layerB.id], /audience/, 'community audience removed');

  await as(A);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postB.id]))[0].c, 1, 'A sees public Layer Post');
  eq((await q('select public.toggle_post_like($1, $2) as liked', [postB.id, layerA.id]))[0].liked, true, 'toggle like on');
  eq((await q('select likes_count from public.posts where id = $1', [postB.id]))[0].likes_count, 1, 'likes_count incremented');
  eq((await q('select public.toggle_post_like($1, $2) as liked', [postB.id, layerA.id]))[0].liked, false, 'toggle like off');
  eq((await q('select likes_count from public.posts where id = $1', [postB.id]))[0].likes_count, 0, 'likes_count decremented');
  eq((await q('select public.toggle_post_like($1, $2) as liked', [postB.id, layerA.id]))[0].liked, true, 'toggle like on again');

  await as(B);
  const likeNote = await q(`select type, title, post_id from public.notifications where user_id = $1 and type = 'like' order by created_at desc limit 1`, [B]);
  eq(likeNote[0], { type: 'like', title: 'Aarav ne aapke Post ko Like kiya', post_id: postB.id }, 'Like notification created');

  // comments: default policy followers -> A (accepted follower) allowed, C (not follower) blocked
  await as(A);
  await q(`insert into public.post_comments (post_id, layer_id, text) values ($1, $2, 'Badhiya Post!')`, [postB.id, layerA.id]);
  eq((await q('select comments_count from public.posts where id = $1', [postB.id]))[0].comments_count, 1, 'comments_count incremented');
  await as(C);
  await expectError(`insert into public.post_comments (post_id, layer_id, text) values ($1, $2, 'Spam')`, [postB.id, layerC.id], /row-level security/, 'comment policy blocks non-follower');
  await as(B);
  await q(`update public.privacy_settings set comment_policy = 'everyone' where user_id = $1`, [B]);
  await as(C);
  await q(`insert into public.post_comments (post_id, layer_id, text) values ($1, $2, 'Ab allowed!')`, [postB.id, layerC.id]);
  eq((await q('select comments_count from public.posts where id = $1', [postB.id]))[0].comments_count, 2, 'second comment allowed after policy change');
  await as(B);
  await q(`update public.privacy_settings set comment_policy = 'nobody' where user_id = $1`, [B]);
  await as(A);
  await expectError(`insert into public.post_comments (post_id, layer_id, text) values ($1, $2, 'Late')`, [postB.id, layerA.id], /row-level security/, 'comment policy nobody blocks comments');
  await as(B);
  const commentNote = await q(`select count(*)::int c from public.notifications where user_id = $1 and type = 'comment'`, [B]);
  eq(commentNote[0].c, 2, 'Comment notification created for each non-owner comment');
  const delOwnComment = await q(`delete from public.post_comments where post_id = $1 and layer_id = $2 returning id`, [postB.id, layerA.id]);
  eq(delOwnComment.length, 1, 'Post owner can delete comments on own Post');
  eq((await q('select comments_count from public.posts where id = $1', [postB.id]))[0].comments_count, 1, 'comments_count decremented after delete');

  // saves
  await as(A);
  eq((await q('select public.toggle_post_save($1, $2) as saved', [postB.id, layerA.id]))[0].saved, true, 'toggle save on');
  eq((await q('select count(*)::int c from public.post_saves where post_id = $1', [postB.id]))[0].c, 1, 'owner sees own saved Post');
  await as(B);
  eq((await q('select count(*)::int c from public.post_saves where post_id = $1', [postB.id]))[0].c, 0, 'saved Posts are private to saver');

  // non-owner update/delete
  await as(C);
  eq((await q(`update public.posts set caption = 'hacked' where id = $1 returning id`, [postB.id])).length, 0, 'non-owner cannot update Post');
  eq((await q(`delete from public.posts where id = $1 returning id`, [postB.id])).length, 0, 'non-owner cannot delete Post');
  await expectPgError(`insert into public.posts (layer_id, caption, likes_count) values ('${layerC.id}', 'fake likes', 999)`, /permission denied/, 'cannot insert counter columns directly');

  // private (Friends-mode) layer content gating
  await as(A);
  postPublicA = (await q(`select * from public.create_post($1, 'Public creator post', 'followers')`, [layerA.id]))[0];
  await q(`select public.switch_life_mode((select id from public.life_modes where kind = 'friends'))`);
  postA = (await q(`select * from public.create_post($1, 'Secret sirf followers ke liye', 'followers')`, [friendsA.id]))[0];
  await q(`select public.switch_life_mode((select id from public.life_modes where kind = 'creator'))`);
  // Make B an accepted follower of A's private Friends Profile directly.
  await pg();
  await q(`insert into public.layer_follows (follower_layer_id, followed_layer_id, status, responded_at) values ($1, $2, 'accepted', now())`, [layerB.id, friendsA.id]);
  await as(C);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postA.id]))[0].c, 0, 'non-follower cannot see private Friends-mode Post');
  await expectError('select public.toggle_post_like($1, $2)', [postA.id, layerC.id], /available nahi/, 'cannot like invisible Post');
  await as(B);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postA.id]))[0].c, 1, 'accepted follower sees private Friends-mode Post');
}

// ---------- 5. CIRCLES + CIRCLE POSTS + CIRCLE CHAT ----------
let circleId, convCircle;
{
  // Circles live in Friends mode.
  await activate(A, 'friends');
  await activate(B, 'friends');
  await activate(C, 'friends');
  await pg();
  await q(`insert into public.layer_follows (follower_layer_id, followed_layer_id, status, responded_at) values ($1, $2, 'accepted', now())`, [friendsA.id, friendsB.id]);
  await as(A);
  const circ = (await q(`select * from public.create_circle('Chai Squad', 'Sirf apne log', '☕', 'from-violet-500 via-fuchsia-500 to-pink-500', array[$1::uuid])`, [friendsB.id]))[0];
  circleId = circ.id;
  ok(!!circleId, 'create_circle returns Circle');
  eq((await q('select layer_id, role from public.circle_members where circle_id = $1 order by role', [circleId])).map(r => r.role), ['member', 'owner'], 'Circle has owner + member');
  eq((await q('select count(*)::int c from public.circles'))[0].c, 1, 'owner sees Circle');
  await as(C);
  eq((await q('select count(*)::int c from public.circles'))[0].c, 0, 'non-member cannot see Circle');
  eq((await q('select count(*)::int c from public.circle_members'))[0].c, 0, 'non-member cannot see Circle members');
  await expectPgError(`insert into public.circle_members (circle_id, layer_id, role) values ('${circleId}', '${friendsC.id}', 'member')`, /permission denied/, 'direct circle_members writes are blocked');
  await expectError('select * from public.add_circle_member($1, $2)', [circleId, friendsC.id], /owner/, 'non-owner cannot add Circle members');

  await as(B);
  eq((await q('select count(*)::int c from public.circles'))[0].c, 1, 'Circle member sees Circle');
  postCircle = (await q(`select * from public.create_post($1, 'Circle-only update', 'circle', $2)`, [friendsB.id, circleId]))[0];
  await as(C);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postCircle.id]))[0].c, 0, 'non-member cannot see Circle Post');
  await expectError('select * from public.create_post($1, $2, $3, $4)', [friendsC.id, 'x', 'circle', circleId], /Circle ka member/, 'non-member cannot Post to Circle');
  await as(A);
  await q('select public.add_circle_member($1, $2)', [circleId, friendsC.id]);
  await as(C);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postCircle.id]))[0].c, 1, 'new Circle member sees Circle Post');
  await as(A);
  await q('select public.remove_circle_member($1, $2)', [circleId, friendsC.id]);
  await as(C);
  eq((await q('select count(*)::int c from public.circles'))[0].c, 0, 'removed member loses Circle access');

  // circle chat
  await as(A);
  convCircle = (await q('select public.create_circle_chat($1) as id', [circleId]))[0].id;
  ok(!!convCircle, 'create_circle_chat returns conversation');
  eq((await q('select public.create_circle_chat($1) as id', [circleId]))[0].id, convCircle, 'create_circle_chat is idempotent');
  await as(B);
  eq((await q('select count(*)::int c from public.conversations where id = $1', [convCircle]))[0].c, 1, 'Circle member sees Circle chat');
  await q(`select * from public.send_message($1, $2, 'Chalo chai peete hain')`, [convCircle, friendsB.id]);
  await as(C);
  eq((await q('select count(*)::int c from public.conversations where id = $1', [convCircle]))[0].c, 0, 'non-member cannot see Circle chat');
  await as(A);
  await q('select public.add_circle_member($1, $2)', [circleId, friendsC.id]);
  await as(C);
  eq((await q('select count(*)::int c from public.conversations where id = $1', [convCircle]))[0].c, 1, 'new Circle member auto-added to Circle chat');
  eq((await q(`select count(*)::int c from public.messages where conversation_id = $1`, [convCircle]))[0].c, 1, 'new Circle member can read Circle chat history');
  await q(`select * from public.send_message($1, $2, 'Hi sab')`, [convCircle, friendsC.id]);
  eq((await q(`select count(*)::int c from public.messages where conversation_id = $1`, [convCircle]))[0].c, 2, 'Circle member can send messages');
  await as(A);
  await q('select public.remove_circle_member($1, $2)', [circleId, friendsC.id]);
  // Back to Creator mode for Stories/Chats.
  await activate(A, 'creator');
  await activate(B, 'creator');
  await activate(C, 'creator');
}

// ---------- 6. STORIES + VIEW RECEIPTS ----------
{
  await as(B);
  const st = (await q(`select * from public.create_story($1, 'Aaj ka sunset', 'followers')`, [layerB.id]))[0];
  ok(!!st && st.expires_at > st.created_at, 'create_story returns 24h Story');
  await as(A);
  eq((await q('select count(*)::int c from public.stories where id = $1', [st.id]))[0].c, 1, 'follower sees public Layer Story');
  await q('select public.mark_story_seen($1, $2)', [st.id, layerA.id]);
  await as(B);
  eq((await q('select count(*)::int c from public.story_views where story_id = $1', [st.id]))[0].c, 0, 'no view receipt when viewer story_receipts is OFF');
  await as(A);
  await q(`update public.privacy_settings set story_receipts = true where user_id = $1`, [A]);
  await q('select public.mark_story_seen($1, $2)', [st.id, layerA.id]);
  await as(B);
  eq((await q('select count(*)::int c from public.story_views where story_id = $1', [st.id]))[0].c, 1, 'view receipt recorded when viewer story_receipts is ON');
  await as(C);
  eq((await q('select count(*)::int c from public.story_views where story_id = $1', [st.id]))[0].c, 0, 'story views private to owner + viewer');
  await as(A);
  eq((await q('select count(*)::int c from public.story_views where story_id = $1', [st.id]))[0].c, 1, 'viewer can see own view row');
  // expired story hidden
  await pg();
  await q(`update public.stories set created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour' where id = $1`, [st.id]);
  await as(A);
  eq((await q('select count(*)::int c from public.stories where id = $1', [st.id]))[0].c, 0, 'expired Story is hidden');
  await expectPgError(`insert into public.stories (layer_id, caption, expires_at) values ('${layerB.id}', 'long', now() + interval '7 days')`, /permission denied/, 'cannot extend Story TTL directly');
}
// ---------- 7. CHAT + MESSAGE REQUESTS + RECEIPTS ----------
let convBA, convCB, convCA, convDB;
{
  await as(B);
  let r = await q('select * from public.start_chat($1, $2, $3)', [layerB.id, layerA.id, 'Hey Aarav!']);
  convBA = r[0].conversation_id;
  eq(r[0].request_status, 'accepted', 'start_chat auto-accepts when sender follows target (followers policy)');
  eq((await q('select count(*)::int c from public.messages where conversation_id = $1', [convBA]))[0].c, 1, 'first message stored');
  r = await q('select * from public.start_chat($1, $2, $3)', [layerB.id, layerA.id, 'Second message']);
  eq(r[0].conversation_id, convBA, 'start_chat reuses existing DM');
  eq((await q('select count(*)::int c from public.messages where conversation_id = $1', [convBA]))[0].c, 2, 'existing DM appends message');
  await expectError('select * from public.start_chat($1, $2)', [layerB.id, layerB.id], /Khud ko/, 'cannot chat with self');

  // C -> B: not a follower -> pending Message Request
  await as(C);
  r = await q('select * from public.start_chat($1, $2, $3)', [layerC.id, layerB.id, 'Hi Bhavya, request']);
  convCB = r[0].conversation_id;
  eq(r[0].request_status, 'pending', 'start_chat creates pending Message Request for non-follower');
  await expectError('select * from public.send_message($1, $2, $3)', [convCB, layerC.id, 'Dusra message'], /message nahi bhej sakte/, 'pending request allows only one introductory message');
  await as(B);
  eq((await q('select count(*)::int c from public.conversations where id = $1', [convCB]))[0].c, 1, 'recipient sees Message Request conversation');
  eq((await q('select count(*)::int c from public.messages where conversation_id = $1', [convCB]))[0].c, 1, 'recipient can read request message');
  eq((await q('select public.respond_message_request($1, $2, true) as s', [convCB, layerB.id]))[0].s, 'accepted', 'recipient accepts Message Request');
  await expectError('select public.respond_message_request($1, $2, true)', [convCB, layerB.id], /nahi mili/, 'responding twice fails');
  await as(C);
  await q('select * from public.send_message($1, $2, $3)', [convCB, layerC.id, 'Thanks!']);
  eq((await q('select count(*)::int c from public.messages where conversation_id = $1', [convCB]))[0].c, 2, 'requester can send after accept');
  await expectError('select * from public.send_message($1, $2, $3)', [convBA, layerC.id, 'Chori se'], /message nahi bhej sakte/, 'non-participant cannot send into someone else Chat');

  // C -> A: pending until A accepts
  r = await q('select * from public.start_chat($1, $2, $3)', [layerC.id, layerA.id, 'Aarav, ek baat thi']);
  convCA = r[0].conversation_id;
  eq(r[0].request_status, 'pending', 'C -> A creates Message Request');
  await as(A);
  eq((await q('select public.respond_message_request($1, $2, true) as s', [convCA, layerA.id]))[0].s, 'accepted', 'A accepts C request');
  await as(C);
  await q('select * from public.send_message($1, $2, $3)', [convCA, layerC.id, 'Thanks Aarav']);

  // read receipts respect privacy
  await as(A);
  await q('select public.mark_conversation_read($1, $2)', [convBA, layerA.id]);
  await as(B);
  let receipts = await q('select * from public.chat_receipts($1)', [convBA]);
  let aReceipt = receipts.find(x => x.layer_id === layerA.id);
  ok(!!aReceipt && aReceipt.last_read_at === null, 'A read receipt hidden when read_receipts is OFF', aReceipt);
  await as(A);
  await q(`update public.privacy_settings set read_receipts = true where user_id = $1`, [A]);
  await q('select public.mark_conversation_read($1, $2)', [convBA, layerA.id]);
  await as(B);
  receipts = await q('select * from public.chat_receipts($1)', [convBA]);
  aReceipt = receipts.find(x => x.layer_id === layerA.id);
  ok(!!aReceipt && aReceipt.last_read_at !== null, 'A read receipt visible when read_receipts is ON', aReceipt);
  await as(D);
  eq((await q('select count(*)::int c from public.chat_receipts($1)', [convBA]))[0].c, 0, 'non-participant gets no chat receipts');
  eq((await q('select count(*)::int c from public.messages where conversation_id = $1', [convBA]))[0].c, 0, 'non-participant cannot read messages');

  // dm_policy nobody blocks new DMs (D -> B)
  await as(B);
  await q(`update public.privacy_settings set dm_policy = 'nobody' where user_id = $1`, [B]);
  await as(D);
  await expectError('select * from public.start_chat($1, $2, $3)', [layerD.id, layerB.id, 'Hello?'], /messages band/, 'dm_policy nobody blocks new DMs');
  await as(B);
  await q(`update public.privacy_settings set dm_policy = 'everyone' where user_id = $1`, [B]);
  await as(D);
  r = await q('select * from public.start_chat($1, $2, $3)', [layerD.id, layerB.id, 'Hello Bhavya']);
  convDB = r[0].conversation_id;
  eq(r[0].request_status, 'accepted', 'dm_policy everyone auto-accepts new DMs');
}

// ---------- 8. ANONYMOUS DISCUSSIONS (standalone) ----------
let threadId, replyId;
{
  // Anonymous discussions live in Secret mode.
  const secretA = await activate(A, 'secret');
  const secretB = await activate(B, 'secret');
  const secretC = await activate(C, 'secret');
  await as(B);
  eq((await q('select count(*)::int c from public.threads'))[0].c, 0, 'Anonymous feed starts empty for every signed-in user');

  await as(A);
  const th = (await q(`select * from public.create_anonymous_thread($1, 'Social media par comparison kaise rokein?', 'Body text', 'Life')`, [secretA.id]))[0];
  threadId = th.id;
  ok(!!threadId && th.author_alias.length > 1, 'create_anonymous_thread returns thread with alias (no Community needed)');
  eq((await q('select count(*)::int c from public.thread_authors where thread_id = $1', [threadId]))[0].c, 1, 'author sees own private mapping row');

  await as(B);
  eq((await q('select count(*)::int c from public.thread_authors where thread_id = $1', [threadId]))[0].c, 0, 'other users cannot see thread_authors mapping');
  eq((await q('select count(*)::int c from public.threads where id = $1', [threadId]))[0].c, 1, 'any signed-in Secret-mode user reads standalone Anonymous thread');
  await expectPgError(`insert into public.threads (author_alias, title) values ('Fake', 'Direct insert')`, /permission denied/, 'threads cannot be inserted directly');
  const rep = (await q('select * from public.create_anonymous_reply($1, $2, $3)', [threadId, secretB.id, 'Apna weekly goal likho.']))[0];
  replyId = rep.id;
  ok(rep.author_alias !== th.author_alias, 'reply gets a different alias from thread author', { thread: th.author_alias, reply: rep.author_alias });
  eq((await q('select replies_count from public.threads where id = $1', [threadId]))[0].replies_count, 1, 'replies_count incremented');
  eq((await q('select count(*)::int c from public.thread_reply_authors where reply_id = $1', [replyId]))[0].c, 1, 'reply author sees own private mapping row');
  eq((await q('select public.toggle_thread_vote($1, $2) as v', [threadId, secretB.id]))[0].v, true, 'thread vote on');
  eq((await q('select upvotes_count from public.threads where id = $1', [threadId]))[0].upvotes_count, 1, 'upvotes_count incremented');
  eq((await q('select public.toggle_thread_vote($1, $2) as v', [threadId, secretB.id]))[0].v, false, 'thread vote off');
  eq((await q('select upvotes_count from public.threads where id = $1', [threadId]))[0].upvotes_count, 0, 'upvotes_count decremented');
  await q('select public.toggle_thread_vote($1, $2)', [threadId, secretB.id]);
  eq((await q('select public.toggle_reply_vote($1, $2) as v', [replyId, secretB.id]))[0].v, true, 'reply vote on');
  eq((await q('select upvotes_count from public.thread_replies where id = $1', [replyId]))[0].upvotes_count, 1, 'reply upvotes_count incremented');

  await as(A);
  eq((await q('select count(*)::int c from public.thread_reply_authors where reply_id = $1', [replyId]))[0].c, 0, 'A cannot see who wrote B reply');
  eq((await q('select count(*)::int c from public.thread_votes where thread_id = $1', [threadId]))[0].c, 0, 'votes are private to voter');
  const discNote = await q(`select count(*)::int c from public.notifications where user_id = $1 and type = 'discussion' and thread_id = $2`, [A, threadId]);
  eq(discNote[0].c, 1, 'thread author notified of reply without revealing identity');

  await as(C);
  eq((await q('select count(*)::int c from public.threads where id = $1', [threadId]))[0].c, 1, 'any signed-in Secret-mode user can read the thread');
  eq((await q('select count(*)::int c from public.thread_replies where thread_id = $1', [threadId]))[0].c, 1, 'any signed-in Secret-mode user can read thread replies');
  eq((await q('select public.toggle_thread_vote($1, $2) as v', [threadId, secretC.id]))[0].v, true, 'any signed-in Secret-mode user can vote on a thread');
  eq((await q('select public.toggle_thread_vote($1, $2) as v', [threadId, secretC.id]))[0].v, false, 'thread vote toggles off');
  eq((await q('select public.toggle_reply_vote($1, $2) as v', [replyId, secretC.id]))[0].v, true, 'any signed-in Secret-mode user can vote on a reply');
  const repC = (await q('select * from public.create_anonymous_reply($1, $2, $3)', [threadId, secretC.id, 'Main bhi apna plan share karta hoon.']))[0];
  ok(!!repC?.id && repC.author_alias !== th.author_alias, 'any signed-in Secret-mode user can reply without joining anything');
  eq((await q('select replies_count from public.threads where id = $1', [threadId]))[0].replies_count, 2, 'replies_count incremented for every reply');
  await as(B);
  await expectPgError(`insert into public.thread_votes (thread_id, layer_id) values ('${threadId}', '${secretC.id}')`, /permission denied/, 'votes cannot be inserted directly');
  await pg();
  await q('update public.threads set locked = true where id = $1', [threadId]);
  await as(B);
  await expectError('select * from public.create_anonymous_reply($1, $2, $3)', [threadId, secretB.id, 'Late reply'], /lock/, 'locked thread rejects new replies');
  // Back to Creator mode for the remaining sections.
  await activate(A, 'creator');
  await activate(B, 'creator');
  await activate(C, 'creator');
}
// ---------- 9. NOTIFICATIONS / REPORTS / CONSENTS / SESSIONS / EXPORT ----------
{
  await as(A);
  const notifCount = (await q('select count(*)::int c from public.notifications where user_id = $1', [A]))[0].c;
  ok(notifCount > 0, 'A has notifications');
  const updatedOther = await q(`update public.notifications set read = true where user_id = $1 returning id`, [B]);
  eq(updatedOther.length, 0, 'cannot update someone else notifications');
  const marked = (await q('select public.mark_all_notifications_read() as c'))[0].c;
  ok(marked > 0, 'mark_all_notifications_read marks own notifications');
  eq((await q('select count(*)::int c from public.notifications where user_id = $1 and read = false', [A]))[0].c, 0, 'all own notifications read');
  await expectPgError(`insert into public.notifications (user_id, type, title) values ('${A}', 'privacy', 'Fake')`, /permission denied/, 'notifications cannot be inserted directly');

  // reports
  const rep = (await q(`insert into public.reports (reporter_layer_id, target_type, target_id, reason, note) values ($1, 'post', $2, 'Spam', 'Repeated spam') returning id`, [layerA.id, postB.id]))[0];
  ok(!!rep?.id, 'Report created');
  await expectError(`insert into public.reports (reporter_layer_id, target_type, target_id, reason) values ($1, 'post', $2, 'Fake')`, [layerB.id, postB.id], /row-level security/, 'cannot file Report as someone else Layer');
  await as(B);
  eq((await q('select count(*)::int c from public.reports'))[0].c, 0, 'reports visible only to reporter');

  // consents
  await as(A);
  const before = (await q(`select count(*)::int c from public.consent_events where user_id = $1 and purpose = 'personalized_recommendations'`, [A]))[0].c;
  const c1 = (await q(`select * from public.set_consent('personalized_recommendations', true, 'Discover better')`))[0];
  eq(c1.granted, true, 'set_consent updates consent');
  eq((await q('select personalized_recs from public.privacy_settings where user_id = $1', [A]))[0].personalized_recs, true, 'set_consent syncs privacy_settings');
  const after = (await q(`select count(*)::int c from public.consent_events where user_id = $1 and purpose = 'personalized_recommendations'`, [A]))[0].c;
  eq(after, before + 1, 'consent change audited');
  await expectError(`insert into public.consents (user_id, purpose, granted) values ($1, 'hack', true)`, [B], /row-level security/, 'cannot write another user consent');
  const otherPs = await q('update public.privacy_settings set read_receipts = true where user_id = $1 returning user_id', [B]);
  eq(otherPs.length, 0, 'cannot update another user privacy settings');

  // device sessions
  await q(`insert into public.device_sessions (user_id, device, browser, location, current) values ($1, 'Phone', 'Chrome', 'Mumbai', true)`, [A]);
  await expectError(`insert into public.device_sessions (user_id, device) values ($1, 'Fake')`, [B], /row-level security/, 'cannot insert another user session');
  await as(B);
  eq((await q('select count(*)::int c from public.device_sessions'))[0].c, 0, 'device sessions are private');
  await as(A);
  eq((await q('select count(*)::int c from public.device_sessions'))[0].c, 1, 'own device session visible');

  // data export
  const data = (await q('select public.download_my_data() as d'))[0].d;
  eq(data.account.email, 'aarav@example.com', 'export contains private email');
  ok(data.layers.length >= 1 && data.anonymous_threads.length === 1 && data.consents.length === 3 && data.consent_history.length >= 3, 'export contains layers, threads, consents');
  ok(data.chats.length >= 2 && data.chats.some(x => x.conversation.id === convBA), 'export contains chats');
  eq(data.anonymous_threads[0].thread.id, threadId, 'export contains own anonymous thread');
  await as(D);
  eq((await q('select public.download_my_data() as d'))[0].d.chats.length, 1, 'export scoped to own data only');
}

// ---------- 10. BLOCK / MUTE ----------
{
  await as(A);
  await q('insert into public.layer_blocks (blocker_layer_id, blocked_layer_id) values ($1, $2)', [layerA.id, layerB.id]);
  eq((await q('select count(*)::int c from public.layer_follows where (follower_layer_id = $1 and followed_layer_id = $2) or (follower_layer_id = $2 and followed_layer_id = $1)', [layerA.id, layerB.id]))[0].c, 0, 'block removes follows both ways');
  eq((await q('select followers_count from public.layers where id = $1', [layerA.id]))[0].followers_count, 0, 'block updates follower counts');
  eq((await q('select count(*)::int c from public.posts where id = $1', [postB.id]))[0].c, 0, 'blocked Layer Posts are hidden');
  eq((await q('select count(*)::int c from public.layers where id = $1', [layerB.id]))[0].c, 0, 'blocked Layer profile hidden');
  await expectError('select * from public.start_chat($1, $2)', [layerA.id, layerB.id], /message nahi bhej sakte/, 'blocked Layer cannot start chat');
  await as(B);
  eq((await q('select count(*)::int c from public.layers where id = $1', [layerA.id]))[0].c, 0, 'block works both directions');
  eq((await q('select count(*)::int c from public.posts where id = $1', [postPublicA.id]))[0].c, 0, 'blocked user cannot see blocker Posts');
  eq((await q('select count(*)::int c from public.layer_blocks'))[0].c, 0, 'blocks are private to blocker');
  await as(A);
  await q('delete from public.layer_blocks where blocker_layer_id = $1 and blocked_layer_id = $2', [layerA.id, layerB.id]);
  eq((await q('select count(*)::int c from public.posts where id = $1', [postB.id]))[0].c, 1, 'unblock restores visibility');
  await q('insert into public.layer_mutes (muter_layer_id, muted_layer_id) values ($1, $2)', [layerA.id, layerB.id]);
  eq((await q('select count(*)::int c from public.layer_mutes'))[0].c, 1, 'mute created');
  await as(B);
  eq((await q('select count(*)::int c from public.layer_mutes'))[0].c, 0, 'mutes are private to muter');
  await as(A);
  await q('delete from public.layer_mutes where muter_layer_id = $1 and muted_layer_id = $2', [layerA.id, layerB.id]);
}

// ---------- 10b. BLINKS (FRIENDS-ONLY VIEW-ONCE MEDIA) ----------
let blinkId, blinkVideoId;
{
  const secretB = (await (async () => { await pg(); return (await q(`select layer_id from public.life_modes where user_id = $1 and kind = 'secret'`, [B]))[0].layer_id; })());
  await activate(A, 'friends');
  await activate(B, 'friends');
  await activate(C, 'friends');

  await as(A);
  const sent = (await q(
    `select * from public.send_blink($1, $2, $3, null, 'Only once')`,
    [friendsA.id, friendsB.id, 'https://example.test/blink.jpg'],
  ))[0];
  blinkId = sent.id;
  ok(!!blinkId, 'Friends mode can send a Blink');
  ok(new Date(sent.expires_at).getTime() > new Date(sent.created_at).getTime(), 'Blink gets a 24h expiry');
  await expectError('select count(*)::int from public.blinks', [], /permission denied/, 'direct table reads are blocked for clients');

  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/x.jpg', null)`, [friendsA.id, friendsA.id], /someone else/, 'cannot send a Blink to own Profile');
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/x.jpg', 'https://example.test/x.mp4')`, [friendsA.id, friendsC.id], /one photo or video/, 'Blink needs exactly one media item');
  await expectError(`select * from public.send_blink($1, $2, null, null)`, [friendsA.id, friendsC.id], /photo or video/, 'Blink rejects empty media');
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/x.jpg', null, repeat('a', 151))`, [friendsA.id, friendsC.id], /150 characters/, 'Blink caption limit enforced');
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/x.jpg')`, [friendsA.id, secretB], /cannot receive Blinks/, 'Secret mode Profiles cannot receive Blinks');
  await expectPgError(`insert into public.blinks (sender_layer_id, recipient_layer_id, image_url) values ('${friendsA.id}', '${friendsC.id}', 'x')`, /permission denied/, 'Blinks cannot be inserted directly');

  await as(C);
  eq((await q(`select count(*)::int c from public.blinks_view`))[0].c, 0, 'Blinks are hidden from other users');
  await as(B);
  const beforeOpen = await q(`select * from public.blinks_view`);
  eq(beforeOpen.length, 1, 'recipient sees incoming Blink in Friends mode');
  eq(
    { media_kind: beforeOpen[0].media_kind, caption: beforeOpen[0].caption, image_url: beforeOpen[0].image_url, video_url: beforeOpen[0].video_url },
    { media_kind: 'image', caption: '', image_url: null, video_url: null },
    'recipient cannot read media or caption before opening',
  );
  eq((await q(`select count(*)::int c from public.notifications where user_id = $1 and recipient_layer_id = $2 and type = 'blink'`, [B, friendsB.id]))[0].c, 1, 'recipient gets a Friends-mode Blink notification');
  await as(C);
  await expectError(`select * from public.open_blink($1, $2)`, [blinkId, friendsC.id], /not for you/, 'non-recipient cannot open a Blink');
  await as(A);
  const ownView = await q(`select * from public.blinks_view where id = $1`, [blinkId]);
  eq(
    { caption: ownView[0].caption, image_url: ownView[0].image_url, opened_at: ownView[0].opened_at },
    { caption: 'Only once', image_url: 'https://example.test/blink.jpg', opened_at: null },
    'sender sees own sent Blink and media before it is opened',
  );
  await expectError(`select * from public.open_blink($1, $2)`, [blinkId, friendsA.id], /not for you/, 'sender cannot open own sent Blink');

  await as(B);
  const opened = (await q(`select * from public.open_blink($1, $2)`, [blinkId, friendsB.id]))[0];
  eq({ image_url: opened.image_url, opened: opened.opened_at !== null }, { image_url: 'https://example.test/blink.jpg', opened: true }, 'recipient gets media once and Blink is marked opened');
  eq((await q(`select count(*)::int c from public.blinks_view`))[0].c, 0, 'opened Blink disappears for recipient');
  await expectError(`select * from public.open_blink($1, $2)`, [blinkId, friendsB.id], /already been opened/, 'Blink can only be opened once');
  await as(A);
  eq((await q(`select opened_at is not null as opened from public.blinks_view where id = $1`, [blinkId]))[0].opened, true, 'sender keeps the Opened receipt');
  eq((await q(`select caption, image_url from public.blinks_view where id = $1`, [blinkId]))[0], { caption: 'Only once', image_url: 'https://example.test/blink.jpg' }, 'sender still sees sent Blink content after it opens');

  // Blinks addressed to another Profile of the recipient Account still arrive in Friends mode.
  await as(A);
  const crossProfile = (await q(`select * from public.send_blink($1, $2, null, $3, 'Video')`, [friendsA.id, layerB.id, 'https://example.test/blink.mp4']))[0];
  blinkVideoId = crossProfile.id;
  eq((await q(`select layer_mode_kind($1) as k`, [layerB.id]))[0].k, 'creator', 'recipient target can be a non-Friends Profile');
  await as(B);
  const crossView = await q(`select * from public.blinks_view where id = $1`, [blinkVideoId]);
  eq({ count: crossView.length, media_kind: crossView[0]?.media_kind }, { count: 1, media_kind: 'video' }, 'recipient sees Blink addressed to another own Profile while in Friends mode');
  await q(`select public.open_blink($1, $2)`, [blinkVideoId, friendsB.id]);

  // Expired Blinks disappear and cannot be opened.
  await as(A);
  const expiring = (await q(`select * from public.send_blink($1, $2, 'https://example.test/expired.jpg', null)`, [friendsA.id, friendsC.id]))[0];
  await pg();
  await q(`update public.blinks set created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour' where id = $1`, [expiring.id]);
  await as(C);
  eq((await q(`select count(*)::int c from public.blinks_view where id = $1`, [expiring.id]))[0].c, 0, 'expired Blink is hidden');
  await expectError(`select * from public.open_blink($1, $2)`, [expiring.id, friendsC.id], /expired/, 'expired Blink cannot be opened');

  // Only the active Friends mode layer can send or open, and queries are scoped to it.
  await activate(C, 'creator');
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/no.jpg')`, [layerC.id, friendsB.id], /Friends mode/, 'Creator mode cannot send Blinks');
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/no.jpg')`, [friendsC.id, friendsB.id], /active Profile/, 'inactive Friends layer cannot send Blinks');
  eq((await q(`select count(*)::int c from public.blinks_view`))[0].c, 0, 'blinks_view is empty outside Friends mode');
  await expectError(`select * from public.open_blink($1, $2)`, [expiring.id, layerC.id], /Friends mode|active Profile/, 'Creator mode cannot open Blinks');

  // Blocking prevents sending a Blink.
  await activate(A, 'friends');
  await activate(B, 'friends');
  await as(A);
  await q(`insert into public.layer_blocks (blocker_layer_id, blocked_layer_id) values ($1, $2)`, [friendsA.id, friendsB.id]);
  await expectError(`select * from public.send_blink($1, $2, 'https://example.test/blocked.jpg')`, [friendsA.id, friendsB.id], /not available/, 'blocked Profile cannot receive a Blink');
  await q(`delete from public.layer_blocks where blocker_layer_id = $1 and blocked_layer_id = $2`, [friendsA.id, friendsB.id]);

  await activate(A, 'creator');
  await activate(B, 'creator');
  await activate(C, 'creator');
}

// ---------- 11. DEFAULT MODES + ACCOUNT DELETE + ANON ROLE ----------
{
  await pg();
  eq((await q('select count(*)::int c from public.layers'))[0].c, 12, 'onboarded Accounts hold three default Profiles each');
  await expectPgError(`insert into public.life_modes (user_id, layer_id, kind, name) values ('${D}', '${friendsD.id}', 'custom', 'Dup')`, /life_modes_layer_id_key|duplicate key/, 'a second Life Mode for one Profile is rejected');
  await expectPgError(`select * from public.create_layer('Extra', '@extra', '', 'public')`, /does not exist/, 'create_layer RPC removed');
  await as(D);
  await expectPgError(`select public.delete_layer('${layerD.id}')`, /does not exist/, 'delete_layer RPC removed');

  await q('select public.delete_my_account()');
  await pg();
  eq((await q('select count(*)::int c from public.profiles where id = $1', [D]))[0].c, 0, 'delete_my_account removes profile + data');
  eq((await q('select count(*)::int c from public.layers where user_id = $1', [D]))[0].c, 0, 'delete_my_account cascades Profile');
  eq((await q('select count(*)::int c from auth.users where id = $1', [D]))[0].c, 0, 'delete_my_account removes auth user');

  // anon has no table access at all
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  await db.exec('set role anon');
  await expectError('select * from public.layers', [], /permission denied/, 'anon cannot read Profiles');
  await expectError(`select * from public.complete_onboarding('X','Z','@zzz','','public')`, [], /permission denied/, 'anon cannot call RPCs');
  await db.exec('reset role');

  // signed-in but not onboarded: auth.uid() works, RPCs validate
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee']);
  await db.exec('set role authenticated');
  eq((await q('select count(*)::int c from public.layers'))[0].c, 0, 'mode-less user sees no Profiles until onboarding');
  eq((await q('select public.active_mode_is_friends() as f'))[0].f, false, 'mode-less user is not treated as being in Friends mode');
  await db.exec('reset role');
}

// ---------- 12. CAMPUS FEATURE REMOVED ----------
{
  await pg();
  eq((await q("select count(*)::int c from information_schema.columns where table_schema = 'public' and ((table_name = 'layers' and column_name = 'verified_campus') or (table_name = 'profiles' and column_name in ('college', 'campus_verified')))"))[0].c, 0, 'campus columns are removed');
  eq((await q("select count(*)::int c from public.interests where name in ('Campus', 'Study Together')"))[0].c, 0, 'campus Interests are removed');
  eq((await q("select count(*)::int c from public.consents where purpose = 'campus_verified'"))[0].c, 0, 'campus consent is not created');
  const kindDef = (await q("select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'public.life_modes'::regclass and conname = 'life_modes_kind_check'"))[0].d;
  ok(!/campus/i.test(kindDef), 'life_modes kind check no longer allows campus', kindDef);
  await as(A);
  eq((await q('select kind from public.life_modes order by kind')).map(r => r.kind), ['creator', 'friends', 'secret'], 'only Friends, Creator and Secret modes exist');
}

console.log('\n==== RESULT ====');
console.log('PASS', pass, 'FAIL', fail);
if (fails.length) { console.log('FAILURES:'); fails.forEach(f => console.log(' -', f)); }
await db.close();
process.exit(fail ? 1 : 0);
