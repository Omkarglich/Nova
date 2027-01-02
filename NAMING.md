# NOVA Naming Guide

NOVA's user-facing feature names are now **common social-media names** (English / everyday words). All user-facing copy — labels, helper sentences, toasts and explanations — uses simple, friendly English for an Indian audience.

The in-app **Feature Guide** (`Feature Guide` button in the sidebar, topbar, landing page and Privacy page) lists every feature with its new name and a one-line English meaning.

## 1. Feature name mapping (old → new)

| Old Hinglish name | New user-facing name | Where it lives now |
| --- | --- | --- |
| Roop | **Profile** (one per Life Mode) | Sidebar "Profile", `/roop`, Profile editor, Post composer |
| Khaata | **Account** (private login identity) | Privacy page, Settings, Onboarding |
| Kissa | **Post** | Feed, Composer, Profile, Notifications |
| Pal | **Story** | Story bar, Story viewer, Composer |
| Dil | **Like** | Post card, Notifications |
| Boli / Boliyaan | **Comment / Comments** | Post card, Notifications |
| Baanto | **Share** | Post card |
| Sambhal ke rakho | **Save / Saved** | Post card, Profile tabs |
| Sathi | **Followers** | Profile stats, follow requests |
| Toli | **(removed)** - was Community / Communities | Removed from the app; standalone **Anonymous** and private **Circles** replace it |
| Toli ka manager | **(removed)** - was Moderator | No Communities or Moderator role |
| Gumnaam | **Anonymous** / **Anonymous discussions** | Sidebar, `/gumnaam` |
| Gumnaam naam | **Anonymous Name** | Anonymous threads and replies |
| Baat | **Chat / Messages** | Sidebar, `/baat` |
| Baat request | **Message Request** | Chat page |
| Nijta | **Privacy** (the page is the **Privacy Center**) | Sidebar, `/nijta` |
| Nijta Score | **Privacy Score** | Sidebar card, Privacy page |
| Sahmati Patra | **Consent History** | Privacy page tab |
| Sanket | **Notifications** | Sidebar, Topbar, `/sanket` |
| Khoj | **Discover** (with **Interests** and **Trending**) | Sidebar, `/khoj`, Search |
| Ruchi | **Interests** | Discover, Onboarding, Profile editor |
| Apna Circle | **Circle / Circles** (private circles) | Sidebar, `/circle` |
| (no old name) | **Blinks** (Friends-mode-only view-once photo/video) | Sidebar, Topbar, BottomNav, Feed quick action, `/blink` |
| Rokdo / Chup karo | **Block / Mute** | Profile menu, Privacy → Blocked & Muted |
| Shikayat | **Report** | Post/comment/thread menus |
| Data download | **Download Data** | Privacy page |
| Account mitao | **Delete Account** | Privacy page |
| Active status | **Active Status** | Privacy page |
| Read receipts | **Read Receipts** | Privacy page |
| Shabdavali | **Feature Guide** (was Glossary) | Sidebar, Topbar, Landing, Privacy |
| "Abhi Yahan" | **Active Now** | Presence labels |

## 2. What intentionally kept its old internal name

Only **internal identifiers** were left untouched so routes, state and persisted demo data keep working:

- Route paths: `/roop`, `/roop/:handle`, `/khoj`, `/gumnaam`, `/gumnaam/:id`, `/baat`, `/blink`, `/nijta`, `/sanket`, `/circle`, `/circle/:id`. (The old `/toli` and `/toli/:toliId` routes were removed.)
- Components/files: `RoopPage.tsx`, `RoopProfilePage.tsx`, `KhojPage.tsx`, `AnonymousPage.tsx`, `AnonymousThreadPage.tsx`, `BaatPage.tsx`, `PrivacyPage.tsx`, `SanketPage.tsx`, `GlossaryModal.tsx` (UI title: "NOVA Feature Guide").
- Data/model names: the `layers` array holds identity records (one own entry per active Life Mode, selected through `lifeModes` + `activeLayerId`), and `layerId` foreign keys still point at the publishing identity; `activeLayer`, `followLayer`, `updateLayer` are kept. `LayerPrivacy = 'niji' | 'khula'`, `JoinPolicy = 'khula' | 'approval' | 'invite'`, `AudienceType = 'sathi' | 'circle'`, notification type ids `'dil' | 'boli' | 'sathi' | 'kissa' | 'charcha' | 'nijta'`, Privacy tab ids `'settings' | 'sahmati' | 'suraksha' | 'data'`.
- localStorage key: `nova-store-v1`; the seed is `version: 4` with `lifeModes`; older demo data (including the removed Campus mode) is discarded on load.
- Seed ids such as `layer-aarav`, `thread-1`.
- The anonymous alias pool (`Blue Feather`, `Golden Star`, ...) is display content, not a feature name; its values were translated to English while keeping the same colours.

No user-facing label uses Layer, Layer switching, Community or Communities anymore (verified by grepping `src/` and checking the built app).

## 3. Database naming (Supabase SQL)

The production schema in `supabase/` follows the same common-name rule. Some older SQL `raise exception` messages are still in Hinglish (e.g. `'Circle banane ke liye pehle apna Profile banao.'`); the frontend `friendlyDbError` helper maps these to simple English before showing them to users.

| UI concept | Table(s) | Enum-like values (English) |
| --- | --- | --- |
| Account | `profiles`, `privacy_settings`, `consents`, `consent_events`, `device_sessions` | — |
| Life Mode | `life_modes` (kind `friends` / `creator` / `secret` / `custom`) | `deactivated` boolean |
| Profile (per Life Mode) | `layers` (internal name kept; one row per mode identity, unique `layer_id` via `life_modes`) | `privacy`: `private` / `public` (UI: Private Profile / Public Profile) |
| Follow / Follow request | `layer_follows` | `status`: `pending` / `accepted` |
| Block / Mute | `layer_blocks`, `layer_mutes` | — |
| Post / Like / Comment / Save | `posts`, `post_likes`, `post_comments`, `post_saves` | `audience`: `followers` / `circle` |
| Story | `stories`, `story_views` | `audience`: `followers` / `circle` |
| Blink | `blinks` (client read surface `blinks_view`) | `media_kind`: `image` / `video`; RPCs `send_blink`, `open_blink` |
| Circle | `circles`, `circle_members` | `role`: `owner` / `member` |
| Chat / Message Request | `conversations`, `conversation_members`, `messages` | `kind`: `dm` / `group` / `circle`; `request_status`: `pending` / `accepted` / `declined` |
| Anonymous discussion (standalone) | `threads`, `thread_authors`, `thread_replies`, `thread_reply_authors`, `thread_votes`, `thread_reply_votes`, `alias_pool` | — |
| Notifications | `notifications` | `type`: `like` / `comment` / `follow` / `story` / `discussion` / `privacy` / `blink` |
| Report | `reports` | `status`: `open` / `reviewing` / `resolved` / `dismissed` |
| Discover / Interests | `interests` | — |
| Privacy policies | `privacy_settings.dm_policy`, `comment_policy` | `everyone` / `followers` / `nobody` (UI: All / Sirf Followers / Band or Koi nahi) |

Removed with Communities: `communities`, `community_members`, `posts.community_id`, `threads.community_id`, the `community` audience, and the Community join checks. Threads are now standalone: any signed-in user can read, reply and vote.

### RPC names

`my_account`, `complete_onboarding`, `switch_life_mode`, `create_life_mode`, `update_life_mode`, `deactivate_life_mode`, `delete_life_mode`, `cross_post`, `follow_layer`, `unfollow_layer`, `respond_follow_request`, `set_consent`, `create_post`, `toggle_post_like`, `toggle_post_save`, `create_story`, `mark_story_seen`, `create_circle`, `add_circle_member`, `remove_circle_member`, `create_circle_chat`, `start_chat`, `respond_message_request`, `send_message`, `send_blink`, `open_blink`, `mark_conversation_read`, `chat_receipts`, `create_anonymous_thread`, `create_anonymous_reply`, `toggle_thread_vote`, `toggle_reply_vote`, `mark_all_notifications_read`, `download_my_data`, `delete_my_account`.

`complete_onboarding()` creates the Account's Friends mode Profile or updates it on re-run, then seeds the other default modes. Each account can also create up to 8 custom Life Modes.

All writes that need consistency, counters, notifications or privacy checks go through these `security definer` RPCs; direct table access is limited by RLS and column-level grants (see `20261222000003_nova_rls.sql`).
