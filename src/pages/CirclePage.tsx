import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, LockKeyhole, Plus, ShieldCheck, Sparkles, UserPlus, UsersRound } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useUi } from '../store/UiContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { GRADIENTS } from '../lib/brand';
import { cn } from '../lib/utils';

const EMOJI_OPTIONS = ['☕', '🏡', '🎬', '💜', '🎓', '🎧', '📚', '🏏', '✈️', '🍜', '🌙', '🔥'];
const GRADIENT_OPTIONS = Object.entries(GRADIENTS).slice(0, 10);

export function CirclePage() {
  const { state, activeMode, switchMode, createCircle } = useApp();
  const { openGlossary } = useUi();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('💜');
  const [gradient, setGradient] = useState<string>(GRADIENTS.violet);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  const candidates = useMemo(() => {
    if (!state) return [];
    return state.layers
      .filter((layer) => !layer.isOwn && layer.modeKind !== 'secret' && !state.blockedLayerIds.includes(layer.id))
      .sort((a, b) => {
        const aFollow = state.followingLayerIds.includes(a.id) ? 0 : 1;
        const bFollow = state.followingLayerIds.includes(b.id) ? 0 : 1;
        return aFollow - bFollow || b.followers - a.followers;
      });
  }, [state]);

  if (!state) return null;

  if (activeMode?.kind !== 'friends') {
    const friendsMode = (state.lifeModes ?? []).find((mode) => mode.kind === 'friends' && !mode.deactivated);
    return (
      <div className="mx-auto max-w-xl">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-3xl shadow-xl">
            💜
          </span>
          <h2 className="mt-4 font-display text-xl font-extrabold text-cream">Circles sirf Friends mode mein hote hain</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Aap abhi <span className="font-bold text-cream">{activeMode?.name ?? 'doosre'} mode</span> mein ho. Circles aapke close-circle
            logon ke liye hain — inhe NOVA Friends mode ki identity se jodta hai, taaki doosre modes ki private baatein mix na hon.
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
                🌙 Friends mode on karo
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="tap inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-cream hover:bg-white/[0.06]"
            >
              Wapas Home
            </button>
          </div>
        </section>
      </div>
    );
  }

  const circlePostsCount = (circleId: string) => state.posts.filter((post) => post.audience === 'circle' && post.circleId === circleId).length;
  const totalCirclePosts = state.posts.filter((post) => post.audience === 'circle').length;
  const uniqueMembers = new Set(state.circles.flatMap((circle) => circle.members.map((member) => member.id))).size;

  const openCreate = () => {
    setName('');
    setDescription('');
    setEmoji('💜');
    setGradient(GRADIENTS.violet);
    setMemberIds([]);
    setError('');
    setOpen(true);
  };

  const toggleMember = (layerId: string) => {
    setMemberIds((previous) => (previous.includes(layerId) ? previous.filter((id) => id !== layerId) : [...previous, layerId]));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Circle ka naam kam se kam 2 letters ka ho.');
      return;
    }
    const id = createCircle({
      name: name.trim(),
      description: description.trim(),
      emoji,
      gradient,
      memberIds,
    });
    if (!id) {
      setError('Circle nahi ban saka. Dobara try karo.');
      return;
    }
    setOpen(false);
    navigate(`/circle/${id}`);
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-br from-[#261738] via-[#171526] to-[#141c2c] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-pink/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/25 bg-pink-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-pink-200">
              <LockKeyhole className="size-3" /> Circles · Private Circles
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[32px] balance">
              Sirf apne log. <span className="text-gradient-warm">Bilkul private.</span>
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted pretty">
              Hostel ke dost, cousins ya film club — chhote bharosemand groups jinme aap bina soche kuch bhi share kar sakte ho. Circle ke Posts aur Chat na Discover mein
              aate hain, na kisi aur ko dikhte hain.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openGlossary}
              className="tap inline-flex h-11 items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
            >
              <ShieldCheck className="size-4 text-pink-200" /> Circle kya hai?
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="tap inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-primary px-4 text-xs font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(244,114,182,0.8)] hover:brightness-110"
            >
              <Plus className="size-4" /> Naya Circle banao
            </button>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-3 gap-2.5">
          <CircleStat icon={<LockKeyhole className="size-4" />} value={`${state.circles.length}`} label="Apne Circles" hint="Private groups" />
          <CircleStat icon={<Sparkles className="size-4" />} value={`${totalCirclePosts}`} label="Circle Posts" hint="Sirf members ke liye" />
          <CircleStat icon={<UsersRound className="size-4" />} value={`${uniqueMembers}`} label="Bharosemand Log" hint="Aapke circles mein" />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] px-4 py-3 text-[11.5px] leading-relaxed text-muted">
        <LockKeyhole className="size-4 shrink-0 text-emerald-300" />
        <span>
          <span className="font-bold text-cream">Circle ka rule simple hai:</span> jo Circle mein hai, wahi dekh sakta hai. Naya member sirf aap add kar sakte ho — koi
          public join nahi.
        </span>
      </div>

      {state.circles.length === 0 ? (
        <EmptyState
          icon={<LockKeyhole className="size-6" />}
          tone="pink"
          title="Abhi koi Circles nahi"
          text="Apne 3-4 bharosemand logon ka chhota Circle banao — chai pe baat se leke secret plans tak, sab yahin private rahega."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="tap inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-primary px-4 py-2.5 text-xs font-extrabold text-white hover:brightness-110"
            >
              <Plus className="size-4" /> Pehla Circle banao
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {state.circles.map((circle) => {
            const postsCount = circlePostsCount(circle.id);
            return (
              <article key={circle.id} className="surface-card group flex flex-col overflow-hidden rounded-[26px] transition hover:border-pink-400/25">
                <div className={cn('relative flex h-24 items-center justify-between bg-gradient-to-br px-4', circle.gradient)}>
                  <div className="absolute inset-0 dot-grid opacity-30" />
                  <span className="relative grid size-14 place-items-center rounded-2xl bg-black/25 text-3xl shadow-inner backdrop-blur">
                    {circle.emoji}
                  </span>
                  <span className="relative inline-flex items-center gap-1 rounded-full bg-black/30 px-2.5 py-1 text-[9.5px] font-bold text-white/90 backdrop-blur">
                    <LockKeyhole className="size-3" /> Private
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-[17px] font-extrabold leading-tight text-cream">{circle.name}</h3>
                  <p className="mt-1.5 line-clamp-2 min-h-[38px] text-[12px] leading-relaxed text-muted">{circle.description}</p>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center -space-x-2">
                      {circle.members.slice(0, 5).map((member) => (
                        <Avatar
                          key={member.id}
                          name={member.name}
                          gradient={member.avatarGradient}
                          initials={member.initials}
                          size="xs"
                          className="rounded-full ring-2 ring-card"
                        />
                      ))}
                      {circle.members.length > 5 && (
                        <span className="grid size-7 place-items-center rounded-full bg-white/[0.08] text-[9px] font-bold text-muted ring-2 ring-card">
                          +{circle.members.length - 5}
                        </span>
                      )}
                    </div>
                    <span className="text-[10.5px] font-semibold text-muted">
                      {circle.members.length} members · {postsCount} Posts
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/circle/${circle.id}`)}
                    className="tap mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-pink-400/20 bg-pink-400/10 text-xs font-extrabold text-pink-100 transition hover:bg-pink-400/20 hover:text-white"
                  >
                    Circle kholo <ArrowRight className="size-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Naya Circles banao"
        subtitle="Naam, ek emoji aur apne bharosemand log chuno. Baaki sab private rahega."
        size="lg"
      >
        <form onSubmit={submit} className="space-y-4 px-5 py-5 sm:px-6">
          <div className={cn('relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br p-3.5', gradient)}>
            <div className="absolute inset-0 dot-grid opacity-25" />
            <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-black/25 text-2xl backdrop-blur">{emoji}</span>
            <div className="relative min-w-0 flex-1">
              <p className="truncate font-display text-base font-extrabold text-white drop-shadow">{name.trim() || 'Aapka Naya Circle'}</p>
              <p className="truncate text-[11px] text-white/80">{memberIds.length + 1} members · Private Circle</p>
            </div>
            <LockKeyhole className="relative size-4 shrink-0 text-white/80" />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Circle ka naam</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={40}
                placeholder="Jaise: Night Canteen Gang"
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Ek line mein kya hai?</span>
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={120}
                placeholder="Jaise: 2 AM maggi aur bakwaas"
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Circle ka emoji</span>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_OPTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setEmoji(item)}
                    aria-pressed={emoji === item}
                    aria-label={`Emoji ${item}`}
                    className={cn(
                      'tap grid size-9 place-items-center rounded-xl text-base transition',
                      emoji === item ? 'bg-primary/25 ring-1 ring-primary/55' : 'bg-white/[0.04] hover:bg-white/[0.08]',
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Rang chuno</span>
              <div className="flex flex-wrap gap-2 pt-1">
                {GRADIENT_OPTIONS.map(([key, value]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setGradient(value)}
                    aria-label={`Gradient ${key}`}
                    aria-pressed={gradient === value}
                    className={cn(
                      'tap size-8 rounded-full bg-gradient-to-br ring-offset-2 ring-offset-[#171725]',
                      value,
                      gradient === value ? 'ring-2 ring-cream' : 'opacity-80 hover:opacity-100',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kis-kis ko add karna hai?</span>
              <span className="text-[10.5px] text-muted/70">{memberIds.length} chune hue · baad mein bhi add kar sakte ho</span>
            </div>
            <div className="thin-scrollbar max-h-[230px] space-y-1 overflow-y-auto rounded-2xl border border-white/[0.07] bg-black/15 p-2">
              {candidates.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-muted">Abhi koi aisa Profile nahi hai jise add kar sako.</p>
              ) : (
                candidates.map((layer) => {
                  const active = memberIds.includes(layer.id);
                  const following = state.followingLayerIds.includes(layer.id);
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => toggleMember(layer.id)}
                      aria-pressed={active}
                      className={cn(
                        'tap flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition',
                        active ? 'bg-pink-400/12 ring-1 ring-pink-400/25' : 'hover:bg-white/[0.045]',
                      )}
                    >
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-cream">{layer.name}</span>
                        <span className="block truncate text-[10.5px] text-muted">
                          {layer.handle} · {following ? 'Following' : 'Discover se mila'}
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
                })
              )}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <UserPlus className="mt-0.5 size-3.5 shrink-0 text-pink-200" />
              Circle mein sirf aap aur aapke chune hue log honge. Baad mein Circle ke andar se aur members add kar sakte ho.
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="tap inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-muted hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tap inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-primary px-5 text-xs font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(244,114,182,0.8)] hover:brightness-110"
            >
              <LockKeyhole className="size-4" /> Circle banao
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function CircleStat({ icon, value, label, hint }: { icon: ReactNode; value: string; label: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20 px-3 py-3 backdrop-blur">
      <span className="inline-flex items-center gap-1.5 text-pink-200">
        {icon}
        <span className="font-display text-xl font-extrabold text-cream">{value}</span>
      </span>
      <p className="mt-0.5 text-[11.5px] font-bold text-cream/90">{label}</p>
      <p className="text-[10px] text-muted/75">{hint}</p>
    </div>
  );
}
