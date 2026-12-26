import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Flag,
  LockKeyhole,
  MessageCircle,
  Pencil,
  Settings2,
  ShieldAlert,
  Sparkles,
  UserMinus,
  UserPlus,
  UsersRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { PostCard } from '../components/PostCard';
import { ModeSwitcher } from '../components/ModeSwitcher';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';
import { cn, formatCount } from '../lib/utils';

export function RoopProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const {
    state,
    activeLayer,
    activeMode,
    followLayer,
    blockLayer,
    unblockLayer,
    muteLayer,
    startConversationWithLayer,
    showToast,
    openReport,
  } = useApp();

  const layer = useMemo(() => {
    if (!state || !handle) return undefined;
    const needle = decodeURIComponent(handle).replace(/^@/, '').toLowerCase();
    return state.layers.find((item) => item.handle.replace(/^@/, '').toLowerCase() === needle);
  }, [handle, state]);

  const posts = useMemo(() => {
    if (!state || !layer) return [];
    const isFollowing = state.followingLayerIds.includes(layer.id);
    if (!layer.isOwn && state.blockedLayerIds.includes(layer.id)) return [];
    if (!layer.isOwn && layer.privacy === 'niji' && !isFollowing) return [];
    return state.posts
      .filter((post) => post.layerId === layer.id && post.audience !== 'circle')
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [layer, state]);

  if (!state || !activeLayer) return null;

  if (!layer) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<UsersRound className="size-6" />}
          title="Ye Profile nahi mila"
          text="Ho sakta hai handle badal gaya ho ya ye Profile ab exist nahi karta. Discover mein naye Profiles dhoondo."
          action={
            <Link to="/khoj" className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong">
              Open Discover
            </Link>
          }
        />
      </div>
    );
  }

  const isOwn = layer.isOwn;
  const isOtherOwnMode = isOwn && layer.id !== activeLayer.id;
  const ownLayerForView = isOwn && layer.id === activeLayer.id;
  const layerMode = (state.lifeModes ?? []).find((mode) => mode.layerId === layer.id);
  const layerModeKind = layer.modeKind ?? layerMode?.kind ?? (isOwn ? (activeMode?.kind ?? 'friends') : 'friends');
  const layerKindMeta = MODE_KIND_META[layerModeKind] ?? MODE_KIND_META.custom;
  const layerModeAccent = modeAccent(layerMode?.accent ?? (isOwn ? activeMode?.accent : undefined) ?? layerKindMeta.accent);
  const hideFollowers = layerMode?.preferences.showFollowerCount === false;
  const activeModeKind = activeMode?.kind ?? 'friends';
  const following = state.followingLayerIds.includes(layer.id);
  const blocked = state.blockedLayerIds.includes(layer.id);
  const muted = state.mutedLayerIds.includes(layer.id);
  const contentLocked = !isOwn && !blocked && layer.privacy === 'niji' && !following;

  const openBaat = async () => {
    if (blocked) return;
    if (isOwn) {
      showToast('Apni hi Profile ko message nahi kar sakte — doosre mode ki Profile ho toh pehle wahi mode on karo.', 'info');
      return;
    }
    if (activeModeKind === 'secret') {
      showToast('Secret mode mein named Chat nahi hoti — Anonymous discussion kholo ya doosra mode on karo.', 'info');
      navigate('/gumnaam');
      return;
    }
    const conversationId = await startConversationWithLayer(layer.id);
    if (conversationId) navigate(`/baat/${conversationId}`);
  };

  return (
    <div className="mx-auto max-w-[820px] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={isOwn ? '/roop' : '/khoj'}
          className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-xs font-bold text-muted hover:text-cream"
        >
          <ArrowLeft className="size-3.5" /> {isOwn ? 'Profile settings' : 'Discover'}
        </Link>
        {isOwn && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10.5px] font-bold', layerModeAccent.border, layerModeAccent.chip)}>
              <Sparkles className="size-3" /> {ownLayerForView ? 'Aapka active Profile' : `${layerMode?.name ?? layerKindMeta.label} mode ki Profile`}
            </span>
            <ModeSwitcher variant="profile" />
          </div>
        )}
      </div>

      {isOtherOwnMode && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-4 py-3 text-[12px] leading-relaxed text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Ye aapki <span className="font-extrabold">{layerMode?.name ?? layerKindMeta.label}</span> mode ki Profile hai — abhi active mode{' '}
            <span className="font-extrabold">{activeMode?.name ?? 'Friends'}</span> hai. Is identity se interact karne ke liye wahi mode on karo.
          </p>
          <ModeSwitcher variant="profile" />
        </section>
      )}

      <section className="surface-card overflow-hidden rounded-[28px]">
        <div className={cn('relative h-36 bg-gradient-to-r sm:h-44', layer.coverGradient)}>
          <div className="absolute inset-0 dot-grid opacity-40" />
          <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
            <span className={cn('grid size-4 place-items-center rounded bg-gradient-to-br text-[9px]', accentGradient(layerMode?.accent ?? layerKindMeta.accent))}>
              {layerMode?.icon ?? layerKindMeta.icon}
            </span>
            {layerMode?.name ?? layerKindMeta.label} mode · {layerKindMeta.label} profile
          </div>
          <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">
            {layer.privacy === 'niji' ? <LockKeyhole className="size-3" /> : <Sparkles className="size-3" />}
            {layer.privacy === 'niji' ? 'Private Profile' : layer.discoverable ? 'Public Profile · Discover mein' : 'Public Profile'}
          </div>
        </div>

        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-11 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-3.5">
              <Avatar
                name={layer.name}
                gradient={layer.avatarGradient}
                initials={layer.initials}
                size="2xl"
                className="rounded-full ring-4 ring-card"
              />
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="font-display text-xl font-extrabold tracking-tight text-cream sm:text-2xl">{layer.name}</h2>
                  {layer.verifiedCampus && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                      <Check className="size-2.5" strokeWidth={3} /> Campus Verified
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {layer.handle} {layer.tagline ? `· ${layer.tagline}` : ''}
                </p>
              </div>
            </div>

            {!isOwn && (
              <div className="flex flex-wrap items-center gap-2">
                {!blocked && (
                  <>
                    <button
                      type="button"
                      onClick={() => followLayer(layer.id)}
                      className={cn(
                        'tap inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition',
                        following
                          ? 'border border-white/[0.1] bg-white/[0.05] text-cream hover:bg-white/[0.08]'
                          : 'bg-primary text-white shadow-glow hover:bg-primary-strong',
                      )}
                    >
                      {following ? <UserMinus className="size-4" /> : <UserPlus className="size-4" />}
                      {following ? 'Following ✓' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void openBaat();
                      }}
                      className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 text-xs font-extrabold text-sky-200 hover:bg-sky-400/20 hover:text-white"
                    >
                      <MessageCircle className="size-4" /> Message karo
                    </button>
                  </>
                )}
              </div>
            )}

            {isOwn && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/roop')}
                  disabled={isOtherOwnMode}
                  className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/12 px-4 text-xs font-bold text-primary-soft hover:bg-primary/20 hover:text-cream disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Pencil className="size-3.5" /> {isOtherOwnMode ? 'Pehle ye mode on karo' : 'Edit Profile'}
                </button>
              </div>
            )}
          </div>

          <p className="mt-4 max-w-2xl text-[13.5px] leading-relaxed text-cream/90 pretty">{layer.bio}</p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {layer.interests.map((interest) => (
              <Link
                key={interest}
                to={`/khoj?ruchi=${encodeURIComponent(interest)}`}
                className="rounded-full bg-white/[0.045] px-2.5 py-1 text-[11px] font-semibold text-sky-200/85 transition hover:bg-sky-400/15 hover:text-sky-100"
              >
                #{interest}
              </Link>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
            <ProfileStat
              value={hideFollowers ? 'Hidden' : formatCount(layer.followers)}
              label="Followers"
              hint={hideFollowers ? 'Is mode ne count chhupaya hai' : 'Log jo follow karte hain'}
            />
            <ProfileStat
              value={hideFollowers ? 'Hidden' : formatCount(layer.following)}
              label="Following"
              hint={hideFollowers ? 'Is mode ne count chhupaya hai' : isOwn ? 'Aap jinko follow karte ho' : 'Ye jinhe follow karte hain'}
            />
            <ProfileStat value={formatCount(posts.length)} label="Posts" hint="Public posts" />
          </div>
        </div>
      </section>

      {!isOwn && blocked && (
        <section className="surface-card rounded-[24px] p-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-rose-500/15 text-rose-300">
            <ShieldAlert className="size-5" />
          </span>
          <h3 className="mt-3 font-display text-lg font-extrabold text-cream">Aapne {layer.name} ko Block kiya hua hai</h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            Unka content, Posts aur Chats aapse chhupe hain. Unhe is baare mein koi notification nahi jaata.
          </p>
          <button
            type="button"
            onClick={() => unblockLayer(layer.id)}
            className="tap mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-xs font-bold text-cream hover:bg-white/[0.1]"
          >
            Unblock
          </button>
        </section>
      )}

      {contentLocked && (
        <section className="surface-card rounded-[24px] p-5 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
            <LockKeyhole className="size-5" />
          </span>
          <h3 className="mt-3 font-display text-lg font-extrabold text-cream">Ye ek Private Profile hai</h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            {layer.name} ke Posts sirf unke approved followers dekh sakte hain. Follow request bhejo — approve hone ke baad unke Posts yahan dikhne lagenge.
          </p>
          <button
            type="button"
            onClick={() => followLayer(layer.id)}
            className="tap mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-extrabold text-white hover:bg-primary-strong"
          >
            <UserPlus className="size-4" /> Follow
          </button>
        </section>
      )}

      {!isOwn && !blocked && (
        <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Safety controls</span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => muteLayer(layer.id)}
              className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-[11px] font-semibold text-muted hover:text-cream"
            >
              {muted ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={() =>
                openReport({ targetType: 'layer', targetId: layer.id, label: `${layer.name} (${layer.handle}) ka Profile` })
              }
              className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-[11px] font-semibold text-muted hover:text-cream"
            >
              <Flag className="size-3.5" /> Report
            </button>
            <button
              type="button"
              onClick={() => blockLayer(layer.id)}
              className="tap inline-flex items-center gap-1.5 rounded-full border border-rose-400/20 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              <ShieldAlert className="size-3.5" /> Block
            </button>
          </div>
        </section>
      )}

      {!blocked && !contentLocked && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-extrabold text-cream">{isOwn ? 'Aapke Posts' : `${layer.name.split(' ')[0]} ke Posts`}</h3>
              <p className="mt-0.5 text-xs text-muted">
                {isOwn ? 'Circle wale private Posts yahan nahi dikhte — wo sirf Circle members ke liye hain.' : 'Public Posts aur Stories. Circle ke andar ki baatein hamesha private rehti hain.'}
              </p>
            </div>
            {isOwn && (
              <button
                type="button"
                onClick={() => navigate('/roop')}
                className="tap hidden shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-[11px] font-bold text-muted hover:text-cream sm:inline-flex"
              >
                <Settings2 className="size-3.5" /> Settings
              </button>
            )}
          </div>

          {posts.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-6" />}
              title={isOwn ? 'Is Profile se abhi koi Post nahi' : 'Abhi koi public Post nahi'}
              text={
                isOwn
                  ? 'Home kholo aur apne Profile se pehla Post ya Story share karo.'
                  : `${layer.name.split(' ')[0]} ne abhi tak koi public Post share nahi kiya. Baad mein dobara dekho.`
              }
              action={
                isOwn ? (
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
                  >
                    Home kholo
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ProfileStat({ value, label, hint }: { value: string; label: string; hint: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.03] px-3 py-2.5 text-center">
      <p className="font-display text-lg font-extrabold text-cream">{value}</p>
      <p className="text-[11px] font-bold text-cream/85">{label}</p>
      <p className="text-[9.5px] text-muted/70">{hint}</p>
    </div>
  );
}
