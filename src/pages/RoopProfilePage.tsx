import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Flag,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserMinus,
  UserPlus,
  UsersRound,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ModeSwitcher } from '../components/ModeSwitcher';
import { ProfilePostsGrid, ProfileScreen, ProfileStoryHighlights } from '../components/ProfileScreen';
import { MODE_KIND_META } from '../lib/brand';
import { cn } from '../lib/utils';

export function RoopProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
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
  const activeModeKind = activeMode?.kind ?? 'friends';
  const layerModeKind = layerMode?.kind ?? layer.modeKind ?? (isOwn ? activeModeKind : 'friends');
  const layerKindMeta = MODE_KIND_META[layerModeKind] ?? MODE_KIND_META.custom;
  const layerModeName = layerMode?.name ?? layerKindMeta.label;
  const hideFollowers = layerMode?.preferences.showFollowerCount === false;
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

  const reportProfile = () => {
    setMenuOpen(false);
    openReport({ targetType: 'layer', targetId: layer.id, label: `${layer.name} (${layer.handle}) ka Profile` });
  };

  const topRight = isOwn ? (
    <button
      type="button"
      onClick={() => navigate('/roop')}
      aria-label="Profile settings kholo"
      title="Profile settings"
      className="tap grid size-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.035] text-muted hover:bg-white/[0.07] hover:text-cream"
    >
      <Pencil className="size-4" />
    </button>
  ) : !blocked ? (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((value) => !value)}
        aria-label="Profile options"
        aria-expanded={menuOpen}
        className="tap grid size-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.035] text-muted hover:bg-white/[0.07] hover:text-cream"
      >
        <MoreHorizontal className="size-5" />
      </button>
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Menu band karo"
            onClick={() => setMenuOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div className="glass-strong absolute right-0 top-11 z-50 w-52 rounded-2xl border border-white/10 p-1.5 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] animate-scale-in">
            <MenuAction
              icon={muted ? Volume2 : VolumeX}
              label={muted ? 'Unmute' : 'Mute'}
              hint="Unhe pata nahi chalega"
              onClick={() => {
                muteLayer(layer.id);
                setMenuOpen(false);
              }}
            />
            <MenuAction icon={Flag} label="Report karo" onClick={reportProfile} />
            <div className="my-1 border-t border-white/[0.06]" />
            <MenuAction
              icon={ShieldAlert}
              label="Block"
              hint="Block — content aur chat band"
              danger
              onClick={() => {
                blockLayer(layer.id);
                setMenuOpen(false);
              }}
            />
          </div>
        </>
      )}
    </div>
  ) : null;

  const actions = isOwn ? (
    <>
      <button
        type="button"
        onClick={() => navigate('/roop')}
        disabled={isOtherOwnMode}
        className="tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 text-xs font-extrabold text-white shadow-[0_12px_30px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-5"
      >
        <Pencil className="size-3.5" /> {isOtherOwnMode ? 'Pehle ye mode on karo' : 'Edit profile'}
      </button>
      {!isOtherOwnMode && <ModeSwitcher variant="profile" className="flex-1 justify-center sm:flex-none" />}
    </>
  ) : blocked ? (
    <button
      type="button"
      onClick={() => unblockLayer(layer.id)}
      className="tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 text-xs font-extrabold text-cream hover:bg-white/[0.08] sm:flex-none sm:px-5"
    >
      <ShieldAlert className="size-4" /> Unblock
    </button>
  ) : (
    <>
      <button
        type="button"
        onClick={() => followLayer(layer.id)}
        className={cn(
          'tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition sm:flex-none sm:px-5',
          following
            ? 'border border-white/[0.1] bg-white/[0.045] text-cream hover:bg-white/[0.08]'
            : 'bg-primary text-white shadow-glow hover:bg-primary-strong',
        )}
      >
        {following ? <UserMinus className="size-4" /> : <UserPlus className="size-4" />}
        {following ? 'Following' : 'Follow'}
      </button>
      <button
        type="button"
        onClick={() => {
          void openBaat();
        }}
        className="tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.045] px-4 text-xs font-extrabold text-cream hover:bg-white/[0.08] sm:flex-none sm:px-5"
      >
        <MessageCircle className="size-4" /> Message
      </button>
    </>
  );

  const blockedGrid = (
    <div className="p-4 sm:p-6">
      <div className="rounded-2xl border border-rose-400/20 bg-rose-500/[0.06] p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-rose-500/15 text-rose-300">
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
      </div>
    </div>
  );

  const lockedGrid = (
    <div className="p-4 sm:p-6">
      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/15 text-primary-soft">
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
      </div>
    </div>
  );

  const grid = blocked
    ? blockedGrid
    : contentLocked
      ? lockedGrid
      : (
          <ProfilePostsGrid
            posts={posts}
            emptyTitle={isOwn ? 'Is Profile se abhi koi Post nahi' : 'Abhi koi public Post nahi'}
            emptyText={
              isOwn
                ? 'Home kholo aur apne Profile se pehla Post ya Story share karo.'
                : `${layer.name.split(' ')[0]} ne abhi tak koi public Post share nahi kiya. Baad mein dobara dekho.`
            }
            emptyAction={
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
        );

  const about = (
    <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-cream">Profile details</h3>
            <p className="mt-0.5 text-xs text-muted">Is profile ki public identity.</p>
          </div>
          {isOwn && !isOtherOwnMode && (
            <button
              type="button"
              onClick={() => navigate('/roop')}
              className="tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/12 px-3.5 text-[11.5px] font-bold text-primary-soft hover:bg-primary/20 hover:text-cream"
            >
              <Pencil className="size-3.5" /> Edit
            </button>
          )}
        </div>

        <dl className="mt-4 divide-y divide-white/[0.06]">
          <DetailRow label="Naam">
            <span className="inline-flex items-center gap-2">
              <Avatar
                name={layer.name}
                gradient={layer.avatarGradient}
                initials={layer.initials}
                size="xs"
              />
              <span className="font-semibold text-cream">{layer.name}</span>
            </span>
          </DetailRow>
          <DetailRow label="Handle">
            <span className="font-semibold text-cream">{layer.handle}</span>
          </DetailRow>
          <DetailRow label="Bio">
            <span className="text-cream/85">
              {layer.bio || <span className="text-muted">Abhi koi bio nahi.</span>}
            </span>
          </DetailRow>
          <DetailRow label="Privacy">
            <span className="inline-flex items-center gap-1.5 font-semibold text-cream">
              {layer.privacy === 'niji' ? (
                <>
                  <LockKeyhole className="size-3.5 text-primary-soft" /> Private — sirf approved followers
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5 text-sky-300" /> Public — {layer.discoverable ? 'Discover mein dikhta hai' : 'Discover mein nahi dikhta'}
                </>
              )}
            </span>
          </DetailRow>
          <DetailRow label="Interests">
            <span className="flex flex-wrap gap-1.5">
              {layer.interests.length > 0 ? (
                layer.interests.map((interest) => (
                  <Link
                    key={interest}
                    to={`/khoj?ruchi=${encodeURIComponent(interest)}`}
                    className="rounded-full bg-white/[0.045] px-2.5 py-1 text-[11px] font-semibold text-sky-200/85 transition hover:bg-sky-400/15 hover:text-sky-100"
                  >
                    #{interest}
                  </Link>
                ))
              ) : (
                <span className="text-muted">Abhi koi interest nahi.</span>
              )}
            </span>
          </DetailRow>
        </dl>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
        {isOwn ? (
          <>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
                <ShieldCheck className="size-4.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-extrabold text-cream">{layerModeName} mode ki profile</h3>
                <p className="text-[10.5px] text-muted">{ownLayerForView ? 'Abhi active mode' : 'Doosra mode'}</p>
              </div>
            </div>
            <p className="mt-3.5 text-[12px] leading-relaxed text-muted">
              Naam, handle, bio, followers aur privacy sirf isi mode par lagte hain. Doosre modes ki identity alag rehti hai.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/roop')}
                disabled={isOtherOwnMode}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-[11.5px] font-bold text-white hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Pencil className="size-3.5" /> Profile settings
              </button>
              <button
                type="button"
                onClick={() => navigate('/nijta')}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3.5 text-[11.5px] font-bold text-muted hover:text-cream"
              >
                Privacy Center
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-2xl bg-rose-500/15 text-rose-300">
                <ShieldAlert className="size-4.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-extrabold text-cream">Safety controls</h3>
                <p className="text-[10.5px] text-muted">Aapke control mein hai</p>
              </div>
            </div>
            <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
              {!blocked && (
                <>
                  <button
                    type="button"
                    onClick={() => muteLayer(layer.id)}
                    className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 text-[11.5px] font-semibold text-muted hover:text-cream"
                  >
                    {muted ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
                    {muted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={reportProfile}
                    className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 text-[11.5px] font-semibold text-muted hover:text-cream"
                  >
                    <Flag className="size-3.5" /> Report
                  </button>
                  <button
                    type="button"
                    onClick={() => blockLayer(layer.id)}
                    className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 text-[11.5px] font-semibold text-rose-200 hover:bg-rose-500/20 sm:col-span-2"
                  >
                    <ShieldAlert className="size-3.5" /> Block
                  </button>
                </>
              )}
              {blocked && (
                <button
                  type="button"
                  onClick={() => unblockLayer(layer.id)}
                  className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 text-[11.5px] font-bold text-cream hover:bg-white/[0.1] sm:col-span-2"
                >
                  <ShieldAlert className="size-3.5" /> Unblock
                </button>
              )}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              Block karne par unka content aur Chat dono band ho jaate hain. Unhe is baare mein notification nahi jaata.
            </p>
          </>
        )}
      </section>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[935px] space-y-4">
      {isOtherOwnMode && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-4 py-3 text-[12px] leading-relaxed text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Ye aapki <span className="font-extrabold">{layerModeName}</span> mode ki Profile hai — abhi active mode{' '}
            <span className="font-extrabold">{activeMode?.name ?? 'Friends'}</span> hai. Is identity se interact karne ke liye wahi mode on karo.
          </p>
          <ModeSwitcher variant="profile" />
        </section>
      )}

      <ProfileScreen
        key={layer.id}
        layer={layer}
        mode={layerMode}
        modeKind={layerModeKind}
        hideFollowers={hideFollowers}
        postsCount={posts.length}
        isOwn={isOwn}
        backTo={isOwn ? '/roop' : '/khoj'}
        backLabel={isOwn ? 'Mera profile' : 'Discover'}
        topSubtitle={isOwn ? `${layerModeName} profile · Public view` : 'Profile'}
        topRight={topRight}
        actions={actions}
        highlights={
          layerModeKind !== 'secret' && (!isOwn || layer.id === activeLayer.id) ? (
            <ProfileStoryHighlights
              stories={state.stories.filter((story) => story.layerId === layer.id)}
              isOwn={isOwn}
              canCreate={isOwn && layer.id === activeLayer.id}
            />
          ) : undefined
        }
        grid={grid}
        about={about}
      />
    </div>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:gap-4">
      <dt className="w-28 shrink-0 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted/80">{label}</dt>
      <dd className="min-w-0 flex-1 text-[12.5px] leading-relaxed">{children}</dd>
    </div>
  );
}

function MenuAction({
  icon: Icon,
  label,
  hint,
  danger,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition hover:bg-white/[0.06]',
        danger ? 'text-rose-200' : 'text-cream',
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint && <span className="mt-0.5 block text-[10px] font-normal text-muted">{hint}</span>}
      </span>
    </button>
  );
}
