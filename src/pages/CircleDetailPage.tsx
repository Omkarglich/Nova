import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  LockKeyhole,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { PostCard } from '../components/PostCard';
import { cn, timeAgo } from '../lib/utils';

export function CircleDetailPage() {
  const { circleId } = useParams<{ circleId: string }>();
  const navigate = useNavigate();
  const { state, activeMode, switchMode, addCircleMembers, showToast } = useApp();
  const { openComposer } = useUi();
  const [addOpen, setAddOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  const circle = state?.circles.find((item) => item.id === circleId);

  const candidates = useMemo(() => {
    if (!state || !circle) return [];
    const existing = new Set(circle.members.map((member) => member.id));
    return state.layers.filter((layer) => !layer.isOwn && layer.modeKind !== 'secret' && !existing.has(layer.id) && !state.blockedLayerIds.includes(layer.id));
  }, [circle, state]);

  const posts = useMemo(() => {
    if (!state || !circle) return [];
    return state.posts.filter((post) => post.audience === 'circle' && post.circleId === circle.id).sort((a, b) => b.createdAt - a.createdAt);
  }, [circle, state]);

  if (!state) return null;

  if (activeMode?.kind !== 'friends') {
    const friendsMode = (state.lifeModes ?? []).find((mode) => mode.kind === 'friends' && !mode.deactivated);
    return (
      <div className="mx-auto max-w-xl">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-3xl shadow-xl">
            💜
          </span>
          <h2 className="mt-4 font-display text-xl font-extrabold text-cream">This Circle opens in Friends mode</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            You are currently in <span className="font-bold text-cream">{activeMode?.name ?? 'another'} mode</span>. Circle Posts, Chat and
            members only show under your Friends mode identity — other modes can't access them.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
            {friendsMode && (
              <button
                type="button"
                onClick={() => {
                  void switchMode(friendsMode.id);
                }}
                className="tap inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-pink-500 px-5 text-xs font-extrabold text-white hover:brightness-110"
              >
                🌙 Turn on Friends mode
              </button>
            )}
            <Link
              to="/"
              className="tap inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-cream hover:bg-white/[0.06]"
            >
              Back to Home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (!circle) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          icon={<LockKeyhole className="size-6" />}
          tone="pink"
          title="Circle not found"
          text="This Circle may have been deleted. Open your Circles list or create a new Circle."
          action={
            <Link to="/circle" className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong">
              Open your Circles
            </Link>
          }
        />
      </div>
    );
  }

  const openAdd = () => {
    setSelectedIds([]);
    setError('');
    setAddOpen(true);
  };

  const toggleCandidate = (layerId: string) => {
    setSelectedIds((previous) => (previous.includes(layerId) ? previous.filter((id) => id !== layerId) : [...previous, layerId]));
  };

  const submitAdd = (event: FormEvent) => {
    event.preventDefault();
    if (selectedIds.length === 0) {
      setError('Choose at least one follower.');
      return;
    }
    addCircleMembers(circle.id, selectedIds);
    setAddOpen(false);
    setSelectedIds([]);
    setError('');
  };

  const openBaat = () => {
    const conversationId = `circle-baat-${circle.id}`;
    if (state.conversations.some((conversation) => conversation.id === conversationId)) {
      navigate(`/baat/${conversationId}`);
    } else {
      showToast("This Circle's Group Chat isn't ready yet. Create a new Circle from Privacy.", 'info');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/circle"
          className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-xs font-bold text-muted hover:text-cream"
        >
          <ArrowLeft className="size-3.5" /> Your Circles
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/20 bg-pink-400/10 px-3 py-1.5 text-[10.5px] font-bold text-pink-200">
          <LockKeyhole className="size-3" /> For members only
        </span>
      </div>

      <section className="surface-card overflow-hidden rounded-[28px]">
        <div className={cn('relative h-32 bg-gradient-to-br sm:h-40', circle.gradient)}>
          <div className="absolute inset-0 dot-grid opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
          <span className="absolute bottom-4 left-5 grid size-16 place-items-center rounded-[22px] bg-black/30 text-4xl shadow-lg backdrop-blur sm:left-6">
            {circle.emoji}
          </span>
        </div>
        <div className="px-4 pb-5 pt-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[28px]">{circle.name}</h2>
              <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted pretty">{circle.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <UsersRound className="size-3.5 text-pink-200" /> {circle.members.length} members
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary-soft" /> {posts.length} Posts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-sky-300" /> Created {timeAgo(circle.createdAt)} ago
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openComposer({ mode: 'post', audience: 'circle', circleId: circle.id })}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 text-xs font-extrabold text-white shadow-[0_12px_30px_-14px_rgba(139,92,246,0.95)] hover:brightness-110"
              >
                <Plus className="size-4" /> New Post
              </button>
              <button
                type="button"
                onClick={openBaat}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 text-xs font-bold text-sky-200 hover:bg-sky-400/20 hover:text-white"
              >
                <MessageCircle className="size-4" /> Group Chat
              </button>
              <button
                type="button"
                onClick={openAdd}
                className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
              >
                <UserPlus className="size-4" /> Add members
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-pink-400/15 bg-pink-400/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-pink-200" />
            Posts, Group Chat and the member list of this Circle are visible only to people here. They never appear on Home, Discover or anyone else's feed.
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <section className="min-w-0 space-y-4">
          <div>
            <h3 className="font-display text-lg font-extrabold text-cream">Circle Posts</h3>
            <p className="mt-0.5 text-xs text-muted">Visible only to members of this Circle.</p>
          </div>
          {posts.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-6" />}
              tone="pink"
              title="No Posts in this Circle yet"
              text="Share the first Post — a photo, video or just text. Only people in this Circle will see it."
              action={
                <button
                  type="button"
                  onClick={() => openComposer({ mode: 'post', audience: 'circle', circleId: circle.id })}
                  className="tap inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-primary px-4 py-2.5 text-xs font-extrabold text-white hover:brightness-110"
                >
                  <Plus className="size-4" /> Create the first Circle Post
                </button>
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

        <aside className="space-y-4">
          <div className="sticky top-[84px] space-y-4">
            <section className="surface-card rounded-[24px] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-extrabold text-cream">Circle Members</h3>
                  <p className="mt-0.5 text-[10.5px] text-muted">{circle.members.length} people · invite only</p>
                </div>
                <button
                  type="button"
                  onClick={openAdd}
                  aria-label="Add members"
                  className="tap grid size-8 place-items-center rounded-xl bg-pink-400/15 text-pink-200 hover:bg-pink-400/25"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <div className="mt-3 space-y-1">
                {circle.members.map((member) => (
                  <div key={member.id} className="flex items-center gap-2.5 rounded-2xl px-1.5 py-2 transition hover:bg-white/[0.035]">
                    <Avatar
                      name={member.name}
                      gradient={member.avatarGradient}
                      initials={member.initials}
                      size="sm"
                      online={member.role === 'owner' ? false : member.online}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-cream">{member.name}</p>
                      <p className="truncate text-[10.5px] text-muted">{member.handle}</p>
                    </div>
                    {member.role === 'owner' ? (
                      <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[9px] font-extrabold text-primary-soft">Owner</span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-bold text-muted">Member</span>
                    )}
                  </div>
                ))}
              </div>
              {candidates.length > 0 ? (
                <button
                  type="button"
                  onClick={openAdd}
                  className="tap mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/12 px-3 py-2.5 text-[11.5px] font-bold text-muted hover:border-pink-400/35 hover:text-pink-100"
                >
                  <UserPlus className="size-3.5" /> Add more followers
                </button>
              ) : (
                <p className="mt-2.5 rounded-xl bg-white/[0.03] px-3 py-2.5 text-center text-[10.5px] text-muted/75">
                  Everyone available is already in this Circle.
                </p>
              )}
            </section>

            <section className="rounded-[24px] border border-white/[0.06] bg-white/[0.025] p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                  <ShieldCheck className="size-4" />
                </span>
                <h3 className="text-xs font-extrabold text-cream">What's inside a Circle?</h3>
              </div>
              <ul className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-muted">
                <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-pink-300" /> <span><span className="font-bold text-cream">Posts:</span> photos, videos or text — all for members only.</span></li>
                <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sky-300" /> <span><span className="font-bold text-cream">Group Chat:</span> one private chat with all members of the Circle.</span></li>
                <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-300" /> <span><span className="font-bold text-cream">Members:</span> only you can add people, no one can join from outside.</span></li>
              </ul>
            </section>
          </div>
        </aside>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add followers to this Circle"
        subtitle="Only the people you add here will be able to see this Circle's content."
        size="md"
      >
        <form onSubmit={submitAdd} className="px-5 py-5 sm:px-6">
          {candidates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
              <UsersRound className="mx-auto size-6 text-muted" />
              <p className="mt-2 text-sm font-bold text-cream">No new followers to add</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">Find new Profiles in Discover and follow them, then you can add them here.</p>
            </div>
          ) : (
            <div className="thin-scrollbar max-h-[340px] space-y-1 overflow-y-auto pr-1">
              {candidates.map((layer) => {
                const active = selectedIds.includes(layer.id);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => toggleCandidate(layer.id)}
                    aria-pressed={active}
                    className={cn(
                      'tap flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition',
                      active ? 'bg-pink-400/12 ring-1 ring-pink-400/25' : 'hover:bg-white/[0.045]',
                    )}
                  >
                    <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-cream">{layer.name}</span>
                      <span className="block truncate text-[10.5px] text-muted">
                        {layer.handle} · {layer.privacy === 'niji' ? 'Private Profile' : 'Public Profile'}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'grid size-6 shrink-0 place-items-center rounded-lg border transition',
                        active ? 'border-pink-400 bg-pink-500 text-white' : 'border-white/15 bg-white/[0.03] text-transparent',
                      )}
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <div role="alert" className="mt-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          <div className="mt-4 flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="tap inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-muted hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={candidates.length === 0}
              className={cn(
                'tap inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-xs font-extrabold transition',
                candidates.length === 0
                  ? 'cursor-not-allowed bg-white/[0.05] text-muted'
                  : 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-primary text-white hover:brightness-110',
              )}
            >
              <UserPlus className="size-4" /> {selectedIds.length > 0 ? `Add ${selectedIds.length} followers` : 'Choose followers'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
