import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useApp, type UpdateModeInput } from '../store/AppContext';
import type { LayerModeKind, LayerPrivacy, LifeMode, LifeModePreferences } from '../types';
import {
  INTERESTS,
  MODE_ACCENT_OPTIONS,
  MODE_ICON_OPTIONS,
  MODE_KIND_META,
  accentGradient,
  modeAccent,
} from '../lib/brand';
import { cn } from '../lib/utils';

interface ModeManagerProps {
  open: boolean;
  onClose: () => void;
}

type Screen = { kind: 'list' } | { kind: 'edit'; modeId: string } | { kind: 'create' };

const KIND_ORDER: LayerModeKind[] = ['friends', 'campus', 'creator', 'secret', 'custom'];

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-start justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3 text-left transition hover:bg-white/[0.05]"
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-bold text-cream">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{hint}</span>}
      </span>
      <span
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition',
          checked ? 'bg-gradient-to-r from-primary to-sky' : 'bg-white/10',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 grid size-5 place-items-center rounded-full bg-white text-[10px] transition-all',
            checked ? 'left-[22px] text-primary-strong' : 'left-0.5 text-muted',
          )}
        >
          {checked && <Check className="size-3" strokeWidth={3} />}
        </span>
      </span>
    </button>
  );
}

function ModeIdentity({
  name,
  handle,
  privacy,
  onName,
  onHandle,
  onPrivacy,
}: {
  name: string;
  handle: string;
  privacy: LayerPrivacy;
  onName: (value: string) => void;
  onHandle: (value: string) => void;
  onPrivacy: (value: LayerPrivacy) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Profile ka naam</span>
          <input
            value={name}
            onChange={(event) => onName(event.target.value)}
            maxLength={60}
            placeholder="Jaise: Ananya / Quarter Life"
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-semibold"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Username</span>
          <input
            value={handle}
            onChange={(event) => onHandle(event.target.value)}
            maxLength={31}
            placeholder="@username"
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-semibold"
          />
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onPrivacy('khula')}
          className={cn(
            'flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition',
            privacy === 'khula' ? 'border-primary/50 bg-primary/10' : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.05]',
          )}
        >
          <span className="grid size-9 place-items-center rounded-xl bg-violet-500/15 text-violet-200">
            <Eye className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[12.5px] font-bold text-cream">Public</span>
            <span className="block text-[10.5px] text-muted">Aapki public profile aur posts</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onPrivacy('niji')}
          className={cn(
            'flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition',
            privacy === 'niji' ? 'border-emerald-400/50 bg-emerald-400/10' : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.05]',
          )}
        >
          <span className="grid size-9 place-items-center rounded-xl bg-emerald-500/15 text-emerald-200">
            <Lock className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[12.5px] font-bold text-cream">Private</span>
            <span className="block text-[10.5px] text-muted">Sirf approved followers / friends</span>
          </span>
        </button>
      </div>
    </div>
  );
}

function ModeAccentPicker({ value, onChange }: { value: string; onChange: (accent: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {MODE_ACCENT_OPTIONS.map((accent) => {
        const meta = modeAccent(accent);
        return (
          <button
            key={accent}
            type="button"
            onClick={() => onChange(accent)}
            aria-label={meta.label}
            title={meta.label}
            className={cn(
              'grid size-8 place-items-center rounded-full bg-gradient-to-br ring-2 ring-offset-2 ring-offset-[#141421] transition',
              meta.gradient,
              value === accent ? 'ring-cream/80 scale-110' : 'ring-transparent hover:scale-105',
            )}
          >
            {value === accent && <Check className="size-3.5 text-white" strokeWidth={3} />}
          </button>
        );
      })}
    </div>
  );
}

function ModeIconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {MODE_ICON_OPTIONS.map((icon) => (
        <button
          key={icon}
          type="button"
          onClick={() => onChange(icon)}
          className={cn(
            'grid size-9 place-items-center rounded-xl border text-lg transition',
            value === icon
              ? 'border-primary/60 bg-primary/15 scale-105'
              : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.07]',
          )}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}

function ModeForm({
  mode,
  submitting,
  onCancel,
  onSubmit,
}: {
  mode: LifeMode;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: UpdateModeInput) => void;
}) {
  const { state } = useApp();
  const layer = state?.layers.find((item) => item.id === mode.layerId);
  const [name, setName] = useState(mode.name);
  const [icon, setIcon] = useState(mode.icon);
  const [accent, setAccent] = useState(mode.accent);
  const [description, setDescription] = useState(mode.description);
  const [profileName, setProfileName] = useState(layer?.name ?? mode.name);
  const [handle, setHandle] = useState(layer?.handle ?? '');
  const [bio, setBio] = useState(layer?.bio ?? '');
  const [privacy, setPrivacy] = useState<LayerPrivacy>(layer?.privacy ?? 'niji');
  const [preferences, setPreferences] = useState<LifeModePreferences>({
    feedSort: mode.preferences.feedSort ?? 'foryou',
    discovery: mode.preferences.discovery ?? layer?.privacy === 'khula',
    showFollowerCount: mode.preferences.showFollowerCount ?? true,
    discoveryInterests: mode.preferences.discoveryInterests ?? [],
  });

  const kindMeta = MODE_KIND_META[mode.kind] ?? MODE_KIND_META.custom;
  const isSecret = mode.kind === 'secret';

  const toggleInterest = (interest: string) => {
    setPreferences((prev) => {
      const current = prev.discoveryInterests ?? [];
      if (current.includes(interest)) return { ...prev, discoveryInterests: current.filter((item) => item !== interest) };
      if (current.length >= 8) return prev;
      return { ...prev, discoveryInterests: [...current, interest] };
    });
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          name,
          icon,
          accent,
          description,
          preferences,
          profileName,
          profileBio: bio,
          handle,
          privacy,
          discoverable: privacy === 'khula' ? preferences.discovery !== false : false,
        });
      }}
      className="space-y-5"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
        <span
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-xl shadow-lg',
            accentGradient(accent),
            modeAccent(accent).glow,
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold text-cream">{name || mode.name}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{description || kindMeta.blurb}</p>
          <span className={cn('mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold', modeAccent(accent).chip)}>
            {kindMeta.label} mode {mode.kind !== 'custom' ? '· Default' : '· Custom'}
          </span>
        </div>
      </div>

      <section className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted/70">Mode pehchaan</p>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Mode ka naam</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={32}
            required
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-semibold"
          />
        </label>
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Icon</span>
          <ModeIconPicker value={icon} onChange={setIcon} />
        </div>
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Accent colour</span>
          <ModeAccentPicker value={accent} onChange={setAccent} />
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Description</span>
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={160}
            placeholder="Ye mode kis cheez ke liye hai?"
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-medium"
          />
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted/70">Is mode ki Profile</p>
          <span className="text-[10px] text-muted/70">Doosre modes se poori tarah alag</span>
        </div>
        <ModeIdentity
          name={profileName}
          handle={handle}
          privacy={privacy}
          onName={setProfileName}
          onHandle={setHandle}
          onPrivacy={setPrivacy}
        />
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Bio</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            rows={2}
            maxLength={240}
            placeholder="Is pehchaan ke baare mein ek line..."
            className="field w-full resize-none rounded-xl px-3 py-2.5 text-[13px] font-medium"
          />
        </label>
        {privacy === 'khula' && (
          <Toggle
            checked={preferences.discovery !== false}
            onChange={(value) => setPreferences((prev) => ({ ...prev, discovery: value }))}
            label="Discover mein dikhao"
            hint="Is mode ki Profile Discover aur search mein aa sakti hai."
          />
        )}
      </section>

      {!isSecret && (
        <section className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted/70">Feed & discovery preferences</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['foryou', 'latest'] as const).map((sort) => (
              <button
                key={sort}
                type="button"
                onClick={() => setPreferences((prev) => ({ ...prev, feedSort: sort }))}
                className={cn(
                  'flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-bold transition',
                  preferences.feedSort === sort
                    ? 'border-primary/50 bg-primary/10 text-cream'
                    : 'border-white/[0.07] bg-white/[0.03] text-muted hover:bg-white/[0.05]',
                )}
              >
                {preferences.feedSort === sort && <Check className="size-3.5 text-primary-soft" strokeWidth={3} />}
                {sort === 'foryou' ? 'For You' : 'Latest'}
              </button>
            ))}
          </div>
          <Toggle
            checked={preferences.showFollowerCount !== false}
            onChange={(value) => setPreferences((prev) => ({ ...prev, showFollowerCount: value }))}
            label="Follower count dikhao"
            hint="Off karne par sirf aapko apna follower count dikhega."
          />
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
            <p className="text-[12.5px] font-bold text-cream">Discovery interests</p>
            <p className="mt-0.5 text-[11px] text-muted">Is mode ke liye alag interests — max 8 chuno.</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {INTERESTS.slice(0, 18).map((interest) => {
                const selected = (preferences.discoveryInterests ?? []).includes(interest.name);
                return (
                  <button
                    key={interest.name}
                    type="button"
                    onClick={() => toggleInterest(interest.name)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                      selected
                        ? 'border-primary/50 bg-primary/15 text-cream'
                        : 'border-white/[0.07] bg-white/[0.02] text-muted hover:text-cream',
                    )}
                  >
                    {interest.emoji} {interest.name}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {isSecret && (
        <div className="rounded-2xl border border-slate-400/15 bg-slate-500/10 px-3.5 py-3 text-[11.5px] leading-relaxed text-slate-200">
          Secret mode mein named Posts, Stories ya Chats nahi hoti — sirf Anonymous discussions, questions aur polls. Iski
          Profile kisi ko dikhti nahi hai.
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="tap rounded-xl border border-white/[0.08] px-4 py-2.5 text-[12.5px] font-bold text-muted hover:text-cream"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="tap inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:opacity-60"
        >
          <Save className="size-4" />
          {submitting ? 'Save ho raha hai...' : 'Changes save karo'}
        </button>
      </div>
    </form>
  );
}

function CreateModeForm({
  submitting,
  onCancel,
  onSubmit,
}: {
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (input: {
    name: string;
    icon: string;
    accent: string;
    description: string;
    profileName: string;
    handle: string;
    bio: string;
    privacy: LayerPrivacy;
    preferences: LifeModePreferences;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🧩');
  const [accent, setAccent] = useState('emerald');
  const [description, setDescription] = useState('');
  const [profileName, setProfileName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [privacy, setPrivacy] = useState<LayerPrivacy>('khula');
  const [feedSort, setFeedSort] = useState<'foryou' | 'latest'>('foryou');
  const [discovery, setDiscovery] = useState(true);
  const [showFollowerCount, setShowFollowerCount] = useState(true);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          name,
          icon,
          accent,
          description,
          profileName: profileName.trim() || name,
          handle,
          bio,
          privacy,
          preferences: {
            feedSort,
            discovery: privacy === 'khula' ? discovery : false,
            showFollowerCount,
            discoveryInterests: [],
          },
        });
      }}
      className="space-y-5"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
        <span
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-xl shadow-lg',
            accentGradient(accent),
            modeAccent(accent).glow,
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold text-cream">{name || 'Naya Mode'}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            {description || 'Apne liye ek nayi pehchaan — jaise College Club, Freelance ya Family.'}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted/70">Mode pehchaan</p>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Mode ka naam</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={32}
            required
            placeholder="Jaise: Freelance / College Club"
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-semibold"
          />
        </label>
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Icon</span>
          <ModeIconPicker value={icon} onChange={setIcon} />
        </div>
        <div>
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Accent colour</span>
          <ModeAccentPicker value={accent} onChange={setAccent} />
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Description</span>
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={160}
            placeholder="Ye mode kis cheez ke liye hai?"
            className="field w-full rounded-xl px-3 py-2.5 text-[13px] font-medium"
          />
        </label>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted/70">Is mode ki Profile</p>
          <span className="text-[10px] text-muted/70">Doosre modes se poori tarah alag</span>
        </div>
        <ModeIdentity
          name={profileName}
          handle={handle}
          privacy={privacy}
          onName={setProfileName}
          onHandle={setHandle}
          onPrivacy={setPrivacy}
        />
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-muted">Bio</span>
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            rows={2}
            maxLength={240}
            placeholder="Is pehchaan ke baare mein ek line..."
            className="field w-full resize-none rounded-xl px-3 py-2.5 text-[13px] font-medium"
          />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setFeedSort('foryou')}
            className={cn(
              'flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-bold transition',
              feedSort === 'foryou' ? 'border-primary/50 bg-primary/10 text-cream' : 'border-white/[0.07] bg-white/[0.03] text-muted',
            )}
          >
            {feedSort === 'foryou' && <Check className="size-3.5 text-primary-soft" strokeWidth={3} />}
            For You feed
          </button>
          <button
            type="button"
            onClick={() => setFeedSort('latest')}
            className={cn(
              'flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-bold transition',
              feedSort === 'latest' ? 'border-primary/50 bg-primary/10 text-cream' : 'border-white/[0.07] bg-white/[0.03] text-muted',
            )}
          >
            {feedSort === 'latest' && <Check className="size-3.5 text-primary-soft" strokeWidth={3} />}
            Latest feed
          </button>
        </div>
        {privacy === 'khula' && (
          <Toggle checked={discovery} onChange={setDiscovery} label="Discover mein dikhao" hint="Public mode Discover aur search mein aa sakta hai." />
        )}
        <Toggle
          checked={showFollowerCount}
          onChange={setShowFollowerCount}
          label="Follower count dikhao"
          hint="Off karne par sirf aapko apna follower count dikhega."
        />
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="tap rounded-xl border border-white/[0.08] px-4 py-2.5 text-[12.5px] font-bold text-muted hover:text-cream"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="tap inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:opacity-60"
        >
          <Plus className="size-4" />
          {submitting ? 'Ban raha hai...' : 'Mode banao'}
        </button>
      </div>
    </form>
  );
}

export function ModeManager({ open, onClose }: ModeManagerProps) {
  const { state, createMode, updateMode, deactivateMode, deleteMode, showToast } = useApp();
  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setScreen({ kind: 'list' });
      setConfirmDeleteId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const modes = useMemo(() => {
    const list = state?.lifeModes ?? [];
    return [...list].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));
  }, [state?.lifeModes]);

  if (!open || !state) return null;

  const activeLayerId = state.activeLayerId;
  const editingMode = screen.kind === 'edit' ? modes.find((mode) => mode.id === screen.modeId) ?? null : null;
  const customCount = modes.filter((mode) => mode.kind === 'custom').length;

  const handleUpdate = async (modeId: string, input: UpdateModeInput) => {
    setSubmitting(true);
    const result = await updateMode(modeId, input);
    setSubmitting(false);
    if (result.ok) setScreen({ kind: 'list' });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Life Modes manage karo">
      <button type="button" aria-label="Band karo" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div className="modal-enter relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/[0.08] bg-[#12121f] shadow-2xl sm:max-w-2xl sm:rounded-[28px]">
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
          {screen.kind !== 'list' && (
            <button
              type="button"
              onClick={() => setScreen({ kind: 'list' })}
              aria-label="Wapas"
              className="tap grid size-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-muted hover:text-cream"
            >
              <ArrowLeft className="size-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[18px] font-extrabold tracking-tight text-cream">
              {screen.kind === 'list' ? 'Life Modes' : screen.kind === 'create' ? 'Naya Mode banao' : `${editingMode?.icon ?? ''} ${editingMode?.name ?? 'Mode'} edit karo`}
            </h2>
            <p className="mt-0.5 text-[11.5px] font-medium text-muted">
              {screen.kind === 'list'
                ? 'Ek Account, kai pehchanaayein — har mode ki apni Profile, Feed, Chat aur Notifications.'
                : 'Sirf is mode ki pehchaan aur preferences badalengi — baaki modes waisi hi rahengi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Band karo"
            className="tap grid size-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-muted hover:text-cream"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {screen.kind === 'list' && (
            <div className="space-y-2.5">
              {modes.map((mode) => {
                const layer = state.layers.find((item) => item.id === mode.layerId);
                const meta = modeAccent(mode.accent);
                const kindMeta = MODE_KIND_META[mode.kind] ?? MODE_KIND_META.custom;
                const isActive = mode.layerId === activeLayerId;
                const isCustom = mode.kind === 'custom';
                const confirming = confirmDeleteId === mode.id;
                return (
                  <div
                    key={mode.id}
                    className={cn(
                      'rounded-2xl border p-3.5 transition',
                      isActive ? cn('bg-white/[0.05]', meta.border) : 'border-white/[0.06] bg-white/[0.025]',
                      mode.deactivated && 'opacity-60',
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-lg shadow-lg', accentGradient(mode.accent), meta.glow)}>
                        {mode.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[14px] font-extrabold text-cream">{mode.name}</p>
                          {isActive && (
                            <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-emerald-200">
                              Active
                            </span>
                          )}
                          <span className={cn('rounded-full px-2 py-0.5 text-[9.5px] font-bold', meta.chip)}>{kindMeta.label}</span>
                          {mode.deactivated && (
                            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9.5px] font-bold text-muted">Off</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-muted">
                          {layer ? `${layer.name} · ${layer.handle}` : mode.description}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted/80">{mode.description || kindMeta.blurb}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.05] pt-2.5">
                      <button
                        type="button"
                        onClick={() => setScreen({ kind: 'edit', modeId: mode.id })}
                        className="tap inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-bold text-muted hover:text-cream"
                      >
                        <Pencil className="size-3" /> Edit
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={async () => {
                            const result = await deactivateMode(mode.id, !mode.deactivated);
                            if (!result.ok) showToast(result.error ?? 'Mode update nahi hua.', 'info');
                          }}
                          className="tap inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-bold text-muted hover:text-cream"
                        >
                          <Power className="size-3" /> {mode.deactivated ? 'Wapas on karo' : 'Deactivate'}
                        </button>
                      )}
                      {isCustom && !confirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(mode.id)}
                          className="tap ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-400/20 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                        >
                          <Trash2 className="size-3" /> Delete
                        </button>
                      )}
                      {isCustom && confirming && (
                        <span className="ml-auto inline-flex flex-wrap items-center gap-1.5">
                          <span className="text-[10.5px] font-bold text-rose-200">Pakka delete karna hai? Saari content hat jayegi.</span>
                          <button
                            type="button"
                            onClick={async () => {
                              setSubmitting(true);
                              const result = await deleteMode(mode.id);
                              setSubmitting(false);
                              setConfirmDeleteId(null);
                              if (!result.ok) showToast(result.error ?? 'Mode delete nahi hua.', 'info');
                            }}
                            disabled={submitting}
                            className="tap rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-400 disabled:opacity-60"
                          >
                            Haan, delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="tap rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-[11px] font-bold text-muted hover:text-cream"
                          >
                            Nahi
                          </button>
                        </span>
                      )}
                      {!isCustom && (
                        <span className="ml-auto text-[10px] font-medium text-muted/60">Default mode — sirf edit kar sakte ho</span>
                      )}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setScreen({ kind: 'create' })}
                disabled={customCount >= 8}
                className="tap mt-1 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/35 bg-primary/[0.06] px-4 py-3.5 text-[12.5px] font-extrabold text-primary-soft transition hover:bg-primary/[0.12] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="size-4" />
                {customCount >= 8 ? 'Maximum 8 custom modes ho gaye' : 'Naya custom mode banao'}
              </button>
              <p className="px-1 pt-1 text-center text-[10.5px] leading-relaxed text-muted/70">
                Har mode ki Profile, followers, posts, chats aur notifications alag rehti hain. NOVA kisi ko ye nahi batata ki kaunse modes ek hi Account se hain.
              </p>
            </div>
          )}

          {screen.kind === 'create' && (
            <CreateModeForm
              submitting={submitting}
              onCancel={() => setScreen({ kind: 'list' })}
              onSubmit={async (input) => {
                setSubmitting(true);
                const result = await createMode(input);
                setSubmitting(false);
                if (result.ok) setScreen({ kind: 'list' });
              }}
            />
          )}

          {screen.kind === 'edit' && editingMode && (
            <ModeForm
              key={editingMode.id}
              mode={editingMode}
              submitting={submitting}
              onCancel={() => setScreen({ kind: 'list' })}
              onSubmit={(input) => void handleUpdate(editingMode.id, input)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
