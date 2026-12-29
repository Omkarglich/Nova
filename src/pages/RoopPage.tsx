import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  Globe2,
  LockKeyhole,
  Pencil,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { ModeSwitcher } from '../components/ModeSwitcher';
import { ProfilePostsGrid, ProfileScreen, ProfileStoryHighlights } from '../components/ProfileScreen';
import { GRADIENTS, INTERESTS, MODE_KIND_META, modeAccent } from '../lib/brand';
import { cn } from '../lib/utils';
import type { JoinPolicy, LayerPrivacy } from '../types';

const EMOJI_OPTIONS = ['✨', '🌙', '🎨', '🌿', '🎧', '📷', '🚀', '🎭', '🌊', '💜', '🧩', '🪐', '⭐'];

interface ProfileForm {
  name: string;
  handle: string;
  bio: string;
  emoji: string;
  privacy: LayerPrivacy;
  joinPolicy: JoinPolicy;
  discoverable: boolean;
  interests: string[];
}

const EMPTY_FORM: ProfileForm = {
  name: '',
  handle: '',
  bio: '',
  emoji: '✨',
  privacy: 'niji',
  joinPolicy: 'approval',
  discoverable: false,
  interests: [],
};

export function RoopPage() {
  const { state, activeLayer, activeMode, updateLayer } = useApp();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [error, setError] = useState('');

  if (!state || !activeLayer) return null;
  const ownProfile = activeLayer;
  const modeKind = activeMode?.kind ?? ownProfile.modeKind ?? 'friends';
  const kindMeta = MODE_KIND_META[modeKind] ?? MODE_KIND_META.custom;
  const modeMeta = modeAccent(activeMode?.accent ?? kindMeta.accent);
  const hideFollowers = activeMode?.preferences.showFollowerCount === false;
  const posts = state.posts
    .filter((post) => post.layerId === ownProfile.id && post.audience !== 'circle')
    .sort((a, b) => b.createdAt - a.createdAt);
  const stories = state.stories.filter((story) => story.layerId === ownProfile.id);

  const openEdit = () => {
    setForm({
      name: ownProfile.name,
      handle: ownProfile.handle.replace(/^@/, ''),
      bio: ownProfile.bio,
      emoji: ownProfile.emoji,
      privacy: ownProfile.privacy,
      joinPolicy: ownProfile.joinPolicy,
      discoverable: ownProfile.discoverable,
      interests: [...ownProfile.interests],
    });
    setError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setError('');
  };

  const toggleInterest = (name: string) => {
    setForm((previous) => {
      if (previous.interests.includes(name)) {
        return { ...previous, interests: previous.interests.filter((item) => item !== name) };
      }
      if (previous.interests.length >= 5) {
        setError('Profile par max 5 interests chun sakte ho.');
        return previous;
      }
      return { ...previous, interests: [...previous.interests, name] };
    });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (form.name.trim().length < 2) {
      setError('Profile name kam se kam 2 letters ka ho.');
      return;
    }
    const cleanHandle = form.handle.trim().replace(/^@+/, '');
    if (cleanHandle.length < 3) {
      setError('Handle kam se kam 3 characters ka ho (jaise aarav.me).');
      return;
    }
    if (form.interests.length < 2) {
      setError('Kam se kam 2 interests chuno — isse aapka Profile Discover mein better dikhega.');
      return;
    }
    const result = await updateLayer(ownProfile.id, {
      name: form.name.trim(),
      handle: cleanHandle,
      bio: form.bio.trim(),
      emoji: form.emoji,
      privacy: form.privacy,
      joinPolicy: form.privacy === 'niji' ? 'approval' : form.joinPolicy,
      discoverable: form.privacy === 'khula' && form.discoverable,
      interests: [...form.interests],
    });
    if (!result.ok) {
      setError(result.error ?? 'Kuch galat ho gaya. Dobara try karo.');
      return;
    }
    closeModal();
  };

  const about = (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-extrabold text-cream">Profile details</h3>
              <p className="mt-0.5 text-xs text-muted">Yahi dikhta hai jab log aapka profile kholete hain.</p>
            </div>
            <button
              type="button"
              onClick={openEdit}
              className="tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/12 px-3.5 text-[11.5px] font-bold text-primary-soft hover:bg-primary/20 hover:text-cream"
            >
              <Pencil className="size-3.5" /> Edit
            </button>
          </div>

          <dl className="mt-4 divide-y divide-white/[0.06]">
            <DetailRow label="Naam">
              <span className="inline-flex items-center gap-2">
                <Avatar
                  name={ownProfile.name}
                  gradient={ownProfile.avatarGradient}
                  initials={ownProfile.initials}
                  size="xs"
                />
                <span className="font-semibold text-cream">{ownProfile.name}</span>
              </span>
            </DetailRow>
            <DetailRow label="Handle">
              <span className="font-semibold text-cream">{ownProfile.handle}</span>
            </DetailRow>
            <DetailRow label="Bio">
              <span className="text-cream/85">
                {ownProfile.bio || <span className="text-muted">Abhi koi bio nahi — Edit se add karo.</span>}
              </span>
            </DetailRow>
            <DetailRow label="Mode">
              <span className="inline-flex items-center gap-1.5">
                <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-bold', modeMeta.border, modeMeta.chip)}>
                  {activeMode?.icon ?? ownProfile.emoji} {activeMode?.name ?? kindMeta.label}
                </span>
                <span className="text-[11px] text-muted">{kindMeta.label}</span>
              </span>
            </DetailRow>
            <DetailRow label="Interests">
              <span className="flex flex-wrap gap-1.5">
                {ownProfile.interests.length > 0 ? (
                  ownProfile.interests.map((interest) => (
                    <span key={interest} className="rounded-full bg-white/[0.045] px-2.5 py-1 text-[11px] font-semibold text-sky-200/85">
                      #{interest}
                    </span>
                  ))
                ) : (
                  <span className="text-muted">Abhi koi interest nahi chuna.</span>
                )}
              </span>
            </DetailRow>
          </dl>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-2xl bg-primary/15 text-primary-soft">
                <ShieldCheck className="size-4.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-extrabold text-cream">Visibility & safety</h3>
                <p className="text-[10.5px] text-muted">Kaun aapka profile dekh sakta hai</p>
              </div>
            </div>

            <div className="mt-3.5 space-y-2">
              <StatusRow
                icon={ownProfile.privacy === 'niji' ? <LockKeyhole className="size-4" /> : <Globe2 className="size-4" />}
                title="Profile privacy"
                value={ownProfile.privacy === 'niji' ? 'Private' : 'Public'}
                detail={
                  ownProfile.privacy === 'niji'
                    ? 'Sirf approved followers content dekh sakte hain.'
                    : ownProfile.discoverable
                      ? 'Discover mein dikhta hai aur naye log jud sakte hain.'
                      : 'Discover mein nahi dikhta, sirf link se khulta hai.'
                }
              />
              <StatusRow
                icon={<UserRound className="size-4" />}
                title="Naye followers"
                value={
                  ownProfile.joinPolicy === 'khula'
                    ? 'Khud jud sakte hain'
                    : ownProfile.joinPolicy === 'invite'
                      ? 'Sirf invite se'
                      : 'Approval se'
                }
                detail={
                  ownProfile.joinPolicy === 'khula'
                    ? 'Koi bhi profile follow kar sakta hai.'
                    : 'Follow request pehle aapke paas aayegi.'
                }
              />
              <StatusRow
                icon={<Sparkles className="size-4" />}
                title="Follower count"
                value={hideFollowers ? 'Hidden' : 'Visible'}
                detail={hideFollowers ? 'Is mode ne count chhupaya hua hai.' : 'Profile par count dikhta hai.'}
              />
            </div>

            <button
              type="button"
              onClick={() => navigate('/nijta')}
              className="tap mt-4 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-primary-soft hover:text-cream"
            >
              Privacy Center kholo <ArrowRight className="size-3.5" />
            </button>
          </section>

          <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <h3 className="font-display text-sm font-extrabold text-cream">Life Modes kaise kaam karte hain?</h3>
            <ol className="mt-3 space-y-2">
              {[
                { n: '1', t: 'Ek Account, kai pehchanaayein', d: 'Har mode ki apni profile — naam, handle, bio aur followers alag.' },
                { n: '2', t: 'Audience khud chuno', d: 'Private profile sirf approved followers ko dikhti hai. Public profile Discover mein aa sakta hai.' },
                { n: '3', t: 'Modes mix nahi hote', d: 'Post, Story aur Chat sirf active mode ki hote hain.' },
              ].map((step) => (
                <li key={step.n} className="flex items-start gap-2.5">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-[9.5px] font-extrabold text-primary-soft">
                    {step.n}
                  </span>
                  <div>
                    <p className="text-[12px] font-bold text-cream">{step.t}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{step.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <p className="text-center text-[10.5px] text-muted/70">
        Naam, handle, bio aur privacy sirf isi mode par badalte hain — doosre modes ki identity alag rehti hai.
      </p>
    </div>
  );

  return (
    <>
      <ProfileScreen
        layer={ownProfile}
        mode={activeMode}
        modeKind={modeKind}
        hideFollowers={hideFollowers}
        postsCount={posts.length}
        isOwn
        topSubtitle={`Profile · ${activeMode?.name ?? kindMeta.label} mode`}
        topRight={
          <button
            type="button"
            onClick={() => navigate('/nijta')}
            aria-label="Privacy Center kholo"
            title="Privacy Center"
            className="tap grid size-9 place-items-center rounded-full border border-white/[0.08] bg-white/[0.035] text-muted hover:bg-white/[0.07] hover:text-cream"
          >
            <ShieldCheck className="size-4" />
          </button>
        }
        actions={
          <>
            <button
              type="button"
              onClick={openEdit}
              className="tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 text-xs font-extrabold text-white shadow-[0_12px_30px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 sm:flex-none sm:px-5"
            >
              <Pencil className="size-3.5" /> Edit profile
            </button>
            <button
              type="button"
              onClick={() => navigate(`/roop/${ownProfile.handle.replace('@', '')}`)}
              className="tap inline-flex h-10 min-w-[132px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.045] px-4 text-xs font-bold text-cream hover:bg-white/[0.08] sm:flex-none sm:px-5"
            >
              <Eye className="size-4" /> View public
            </button>
            <ModeSwitcher variant="profile" className="flex-1 justify-center sm:flex-none" />
          </>
        }
        highlights={
          modeKind !== 'secret' ? (
            <ProfileStoryHighlights stories={stories} isOwn canCreate />
          ) : undefined
        }
        grid={
          <ProfilePostsGrid
            posts={posts}
            emptyTitle="Is profile se abhi koi post nahi"
            emptyText="Home kholo aur apne profile se pehla post ya story share karo."
            emptyAction={
              <button
                type="button"
                onClick={() => navigate('/')}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                Home kholo
              </button>
            }
          />
        }
        about={about}
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={`Edit ${activeMode?.name ?? kindMeta.label} Profile`}
        subtitle={`Ye badlav sirf ${activeMode?.name ?? kindMeta.label} mode ki identity par lagenge — doosre modes ki Profile waisi hi rahegi.`}
        size="lg"
      >
        <form onSubmit={submit} className="space-y-4 px-5 py-5 sm:px-6">
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
            <Avatar
              name={form.name || 'Mera Profile'}
              gradient={ownProfile.avatarGradient ?? GRADIENTS.violet}
              initials={form.name.trim().slice(0, 2).toUpperCase() || 'MP'}
              emoji={form.emoji}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-base font-extrabold text-cream">{form.name.trim() || 'Mera Profile'}</p>
              <p className="truncate text-xs text-muted">@{form.handle.trim().replace(/^@+/, '') || 'handle'}</p>
            </div>
            <div className="flex max-w-[180px] flex-wrap justify-end gap-1">
              {EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setForm((previous) => ({ ...previous, emoji }))}
                  aria-label={`Emoji ${emoji}`}
                  aria-pressed={form.emoji === emoji}
                  className={cn(
                    'tap grid size-7 place-items-center rounded-lg text-sm transition',
                    form.emoji === emoji ? 'bg-primary/25 ring-1 ring-primary/50' : 'bg-white/[0.04] hover:bg-white/[0.08]',
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Profile name</span>
              <input
                value={form.name}
                onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                maxLength={32}
                placeholder="Jaise: Aarav Sharma"
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Handle</span>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">@</span>
                <input
                  value={form.handle}
                  onChange={(event) => setForm((previous) => ({ ...previous, handle: event.target.value }))}
                  maxLength={24}
                  placeholder="aarav.me"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] pl-8 pr-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                />
              </div>
              <span className="mt-1 block text-[10.5px] text-muted/75">Sirf letters, numbers, dot aur underscore.</span>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Bio</span>
            <textarea
              value={form.bio}
              onChange={(event) => setForm((previous) => ({ ...previous, bio: event.target.value }))}
              rows={2}
              maxLength={140}
              placeholder="Ek line mein apne baare mein..."
              className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
            />
          </label>

          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Profile privacy</span>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setForm((previous) => ({ ...previous, privacy: 'niji', joinPolicy: 'approval', discoverable: false }))}
                aria-pressed={form.privacy === 'niji'}
                className={cn(
                  'tap rounded-2xl border p-3 text-left transition',
                  form.privacy === 'niji' ? 'border-primary/55 bg-primary/12' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15]',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-8 place-items-center rounded-xl bg-primary/15 text-primary-soft">
                    <LockKeyhole className="size-4" />
                  </span>
                  {form.privacy === 'niji' && <Check className="size-4 text-primary-soft" />}
                </div>
                <p className="mt-2 text-sm font-bold text-cream">Private Profile</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">Sirf approved followers. Discover mein nahi dikhega.</p>
              </button>
              <button
                type="button"
                onClick={() => setForm((previous) => ({ ...previous, privacy: 'khula' }))}
                aria-pressed={form.privacy === 'khula'}
                className={cn(
                  'tap rounded-2xl border p-3 text-left transition',
                  form.privacy === 'khula' ? 'border-sky-400/55 bg-sky-400/10' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15]',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-8 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
                    <Globe2 className="size-4" />
                  </span>
                  {form.privacy === 'khula' && <Check className="size-4 text-sky-300" />}
                </div>
                <p className="mt-2 text-sm font-bold text-cream">Public Profile</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">Discover mein dikh sakta hai, naye log jud sakte hain.</p>
              </button>
            </div>
          </div>

          {form.privacy === 'khula' ? (
            <div className="grid gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 sm:grid-cols-2">
              <div>
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Naye Followers kaise judein?</span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'khula', label: 'Khud jud sakte hain' },
                      { id: 'approval', label: 'Aapki approval se' },
                    ] as Array<{ id: JoinPolicy; label: string }>
                  ).map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setForm((previous) => ({ ...previous, joinPolicy: option.id }))}
                      className={cn(
                        'tap rounded-full border px-3 py-1.5 text-[11px] font-bold transition',
                        form.joinPolicy === option.id
                          ? 'border-primary/50 bg-primary/20 text-cream'
                          : 'border-white/[0.08] bg-white/[0.03] text-muted hover:text-cream',
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-black/15 px-3 py-2.5">
                <div>
                  <p className="text-xs font-bold text-cream">Show in Discover</p>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-muted">Off karne par bhi profile link se khul sakta hai.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.discoverable}
                  aria-label="Show in Discover"
                  onClick={() => setForm((previous) => ({ ...previous, discoverable: !previous.discoverable }))}
                  className={cn('relative h-6 w-11 shrink-0 rounded-full p-0.5 transition', form.discoverable ? 'bg-primary' : 'bg-white/12')}
                >
                  <span className={cn('block size-5 rounded-full bg-white shadow transition', form.discoverable ? 'translate-x-5' : 'translate-x-0')} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-2xl border border-primary/20 bg-primary/[0.07] px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
              <LockKeyhole className="mt-0.5 size-4 shrink-0 text-primary-soft" />
              Private Profile mein naye followers sirf aapki approval se judte hain, aur ye Profile Discover mein kabhi nahi dikhta.
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Interests (2–5 chuno)</span>
              <span className="text-[10.5px] text-muted/70">{form.interests.length}/5</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {INTERESTS.map((interest) => {
                const active = form.interests.includes(interest.name);
                return (
                  <button
                    key={interest.name}
                    type="button"
                    onClick={() => toggleInterest(interest.name)}
                    aria-pressed={active}
                    className={cn(
                      'tap inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition',
                      active
                        ? 'border-sky-400/50 bg-sky-400/20 text-sky-50'
                        : 'border-white/[0.07] bg-white/[0.03] text-muted hover:border-sky-400/25 hover:text-cream',
                    )}
                  >
                    <span aria-hidden="true">{interest.emoji}</span> {interest.name}
                    {active && <Check className="size-3" />}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeModal}
              className="tap inline-flex h-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 text-xs font-bold text-muted hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tap inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-xs font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110"
            >
              <Sparkles className="size-4" /> Badlav save karo
            </button>
          </div>
        </form>
      </Modal>
    </>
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

function StatusRow({
  icon,
  title,
  value,
  detail,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-primary-soft">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted/80">{title}</p>
        <p className="mt-0.5 text-[12.5px] font-bold text-cream">{value}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{detail}</p>
      </div>
    </div>
  );
}
