import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ImagePlus,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { Modal } from './ui/Modal';
import { Avatar } from './ui/Avatar';
import { useApp } from '../store/AppContext';
import { GRADIENTS, INTERESTS } from '../lib/brand';
import { IMAGES } from '../data/seed';
import type { AudienceType } from '../types';
import { cn } from '../lib/utils';

export interface ComposerPreset {
  audience?: AudienceType;
  circleId?: string;
}

interface ComposerModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'post' | 'story';
  preset?: ComposerPreset;
}

const DEMO_MEDIA = [
  { src: IMAGES.sunset, label: 'Sunset' },
  { src: IMAGES.campus, label: 'Campus' },
  { src: IMAGES.fest, label: 'Fest' },
  { src: IMAGES.street, label: 'Street' },
];

const GRADIENT_OPTIONS = Object.entries(GRADIENTS).slice(0, 8);

const AUDIENCE_META: Record<AudienceType, { label: string; hint: string; icon: typeof UserCheck }> = {
  sathi: { label: 'Followers', hint: 'Aapke Profile ke followers', icon: UserCheck },
  circle: { label: 'Circles', hint: 'Sirf bharosemand members', icon: LockKeyhole },
};

export function ComposerModal({ open, onClose, initialMode = 'post', preset }: ComposerModalProps) {
  const { state, createPost, createStory, showToast } = useApp();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'post' | 'story'>(initialMode);
  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState<{ type: 'image' | 'video'; src: string } | null>(null);
  const [audience, setAudience] = useState<AudienceType>('sathi');
  const [circleId, setCircleId] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [gradient, setGradient] = useState<string>(GRADIENTS.violet);

  const ownProfile = state?.layers.find((layer) => layer.isOwn);
  const circles = state?.circles ?? [];
  const selectedCircle = circles.find((circle) => circle.id === circleId);

  useEffect(() => {
    if (!open || !state) return;
    setMode(initialMode);
    setCaption('');
    setMedia(null);
    setAudience(preset?.audience ?? 'sathi');
    setCircleId(preset?.circleId ?? circles[0]?.id ?? '');
    setInterests(ownProfile?.interests.slice(0, 2) ?? []);
    setGradient(GRADIENT_OPTIONS[(Date.now()) % GRADIENT_OPTIONS.length][1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode]);

  if (!state || !ownProfile) return null;

  const switchMode = (next: 'post' | 'story') => {
    setMode(next);
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      showToast('Sirf Tasveer ya Video file chuno.', 'info');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('File 15MB se chhoti honi chahiye.', 'info');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast('Badi file: demo mode mein ye sirf is session tak rahegi.', 'info');
    }
    const reader = new FileReader();
    reader.onload = () => setMedia({ type: isImage ? 'image' : 'video', src: String(reader.result) });
    reader.onerror = () => showToast('File padhi nahi ja saki. Dobara try karo.', 'info');
    reader.readAsDataURL(file);
  };

  const toggleInterest = (name: string) => {
    setInterests((previous) => {
      if (previous.includes(name)) return previous.filter((item) => item !== name);
      if (previous.length >= 3) {
        showToast('Max 3 interests chuno.', 'info');
        return previous;
      }
      return [...previous, name];
    });
  };

  const audienceOptions: AudienceType[] = mode === 'post' ? ['sathi', 'circle'] : ['sathi', 'circle'];
  const interestOptions = Array.from(new Set([...ownProfile.interests, ...INTERESTS.slice(0, 9).map((item) => item.name)])).slice(0, 10);

  const previewText = () => {
    if (audience === 'sathi') {
      return ownProfile.privacy === 'niji'
        ? `${ownProfile.followers} approved followers dekh payenge`
        : `${ownProfile.followers} Followers dekh payenge`;
    }
    return selectedCircle ? `${selectedCircle.members.length} Circle members dekh payenge` : 'Pehle ek Circles banao';
  };

  const canPublish = (caption.trim().length > 0 || Boolean(media)) && !(audience === 'circle' && !circleId);

  const publish = () => {
    if (!canPublish) {
      if (!caption.trim() && !media) showToast('Kuch likho ya Tasveer/Video add karo.', 'info');
      else if (audience === 'circle' && !circleId) showToast('Circle chuno ya pehle Circles banao.', 'info');
      return;
    }
    const mediaPayload = media
      ? media.type === 'image'
        ? { image: media.src }
        : { video: media.src }
      : {};
    if (mode === 'post') {
      createPost({
        layerId: ownProfile.id,
        caption,
        ...mediaPayload,
        gradient,
        audience,
        circleId: audience === 'circle' ? circleId : undefined,
        interests,
      });
    } else {
      createStory({
        layerId: ownProfile.id,
        caption,
        ...mediaPayload,
        gradient,
        audience: audience === 'circle' ? 'circle' : 'sathi',
        circleId: audience === 'circle' ? circleId : undefined,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'post' ? 'Naya Post' : 'Nayi Story'}
      subtitle={mode === 'post' ? 'Photo, video ya sirf text — apne Profile aur audience ke saath.' : '24 ghante ki Story — apne logon ke saath share karo.'}
      size="xl"
    >
      <div className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6">
        <div className="mb-4 inline-flex rounded-2xl border border-white/[0.07] bg-white/[0.03] p-1">
          {(['post', 'story'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => switchMode(item)}
              className={cn(
                'tap rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm',
                mode === item ? 'bg-primary text-white shadow-glow' : 'text-muted hover:text-cream',
              )}
            >
              {item === 'post' ? 'Post' : 'Story'}
            </button>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-[1.02fr_0.98fr]">
          <div className="space-y-3">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] border border-white/[0.07] bg-surface">
              {media?.type === 'image' && (
                <img src={media.src} alt="Chuni hui Tasveer ka preview" className="size-full object-cover" />
              )}
              {media?.type === 'video' && (
                <video src={media.src} controls playsInline className="size-full bg-black object-contain" />
              )}
              {!media && (
                <div className={cn('relative flex size-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br p-6 text-center', gradient)}>
                  <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,white,transparent_35%),radial-gradient(circle_at_80%_75%,white,transparent_30%)]" />
                  <Sparkles className="relative size-8 text-white/90" />
                  <p className="relative mt-3 max-w-[260px] font-display text-lg font-bold leading-snug text-white drop-shadow balance">
                    {caption.trim() || 'Aapki agli Story yahan dikhegi ✨'}
                  </p>
                  <span className="relative mt-3 text-[10px] font-bold uppercase tracking-[0.22em] text-white/70">NOVA · {ownProfile.handle}</span>
                </div>
              )}
              {media && (
                <button
                  type="button"
                  onClick={() => setMedia(null)}
                  aria-label="Media hatao"
                  className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/65 text-white backdrop-blur transition hover:bg-black/85"
                >
                  <X className="size-4" />
                </button>
              )}
              <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                <Sparkles className="size-3" />
                {mode === 'post' ? 'Post' : '24h Story'}
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                handleFile(file);
                event.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="tap inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-cream hover:border-primary/40 hover:bg-primary/10"
              >
                <Upload className="size-3.5 text-primary-soft" />
                Tasveer / Video chuno
              </button>
              <span className="text-[11px] text-muted">ya demo:</span>
              <div className="flex gap-1.5">
                {DEMO_MEDIA.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setMedia({ type: 'image', src: item.src })}
                    aria-label={`Demo ${item.label} Tasveer`}
                    title={`Demo: ${item.label}`}
                    className={cn(
                      'tap size-9 overflow-hidden rounded-lg border-2 bg-surface',
                      media?.src === item.src ? 'border-primary' : 'border-transparent opacity-75 hover:opacity-100',
                    )}
                  >
                    <img src={item.src} alt="" className="size-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
              <ImagePlus className="mt-0.5 size-3.5 shrink-0 text-primary-soft" />
              Demo mein media aapke browser mein hi rehta hai. Bade video files sirf is session tak dikhengi.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kis Profile se?</span>
              <div className="flex h-12 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3">
                <Avatar name={ownProfile.name} gradient={ownProfile.avatarGradient} initials={ownProfile.initials} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-cream">
                  {ownProfile.name} <span className="font-medium text-muted">· {ownProfile.handle}</span>
                </span>
                <ShieldCheck className="size-4 shrink-0 text-emerald-300" aria-label="Aapka verified Profile" />
              </div>
            </div>

            <div>
              <label htmlFor="composer-caption" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                {mode === 'post' ? 'Post likho' : 'Story caption'}
              </label>
              <textarea
                id="composer-caption"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder={mode === 'post' ? 'Kya chal raha hai? Apne logon ko batao...' : 'Is Story ka mood kya hai?'}
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-sm leading-relaxed text-cream placeholder:text-muted/60 transition focus:border-primary/50 focus:bg-white/[0.055]"
              />
              <div className="mt-1 flex items-center justify-between text-[10px] text-muted">
                <span>Emoji aur #Interests allowed hai</span>
                <span>{caption.length}/500</span>
              </div>
            </div>

            {!media && (
              <div>
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Text card ka rang</span>
                <div className="flex flex-wrap gap-2">
                  {GRADIENT_OPTIONS.map(([name, value]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setGradient(value)}
                      aria-label={`Gradient ${name}`}
                      className={cn(
                        'tap size-8 rounded-full bg-gradient-to-br ring-offset-2 ring-offset-[#171725]',
                        value,
                        gradient === value ? 'ring-2 ring-cream' : 'opacity-80 hover:opacity-100',
                      )}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kaun dekhega?</span>
              <div className="grid grid-cols-2 gap-2">
                {audienceOptions.map((option) => {
                  const meta = AUDIENCE_META[option];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setAudience(option)}
                      className={cn(
                        'tap rounded-xl border p-2.5 text-left transition',
                        audience === option
                          ? 'border-primary/60 bg-primary/15 shadow-[0_0_0_1px_rgba(139,92,246,0.25)]'
                          : 'border-white/[0.07] bg-white/[0.03] hover:border-white/[0.14]',
                      )}
                    >
                      <Icon className={cn('size-4', audience === option ? 'text-primary-soft' : 'text-muted')} />
                      <span className="mt-1.5 block text-xs font-bold text-cream">{meta.label}</span>
                      <span className="mt-0.5 block text-[10px] leading-tight text-muted">{meta.hint}</span>
                    </button>
                  );
                })}
              </div>

              {audience === 'circle' && (
                <div className="mt-2.5">
                  {circles.length > 0 ? (
                    <div className="relative">
                      <select
                        value={circleId}
                        onChange={(event) => setCircleId(event.target.value)}
                        aria-label="Circle chuno"
                        className="h-11 w-full appearance-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 pr-9 text-sm font-medium text-cream"
                      >
                        {circles.map((circle) => (
                          <option key={circle.id} value={circle.id} className="bg-[#1B1B2B]">
                            {circle.emoji} {circle.name} · {circle.members.length} members
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    </div>
                  ) : (
                    <CirclePrompt
                      icon={<LockKeyhole className="size-4" />}
                      text="Abhi koi Circles nahi hai."
                      action="Circle banao"
                      onClick={() => {
                        onClose();
                        navigate('/circle');
                      }}
                    />
                  )}
                </div>
              )}
            </div>

            {mode === 'post' && (
              <div>
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                  Interests <span className="font-medium normal-case tracking-normal text-muted/70">(max 3 — Discover mein madad karega)</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {interestOptions.map((name) => {
                    const active = interests.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleInterest(name)}
                        className={cn(
                          'tap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                          active
                            ? 'border-sky-400/40 bg-sky-400/15 text-sky-100'
                            : 'border-white/[0.07] bg-white/[0.03] text-muted hover:text-cream',
                        )}
                      >
                        #{name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-primary/20 bg-primary/[0.08] p-3.5">
              <div className="flex items-start gap-2.5">
                <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary-soft">
                  <LockKeyhole className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-cream">Audience preview</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                    <span className="font-semibold text-primary-soft">{ownProfile.name}</span> ke Profile se · {previewText()}
                    {mode === 'story' ? ' · 24 ghante baad gayab' : ''}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={publish}
              disabled={!canPublish}
              className={cn(
                'tap flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition',
                canPublish
                  ? 'bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110'
                  : 'cursor-not-allowed bg-white/[0.06] text-muted',
              )}
            >
              <Sparkles className="size-4" />
              {mode === 'post' ? 'Post Publish Karo' : 'Share Story'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CirclePrompt({ icon, text, action, onClick }: { icon: ReactNode; text: string; action: string; onClick: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3.5 py-2.5">
      <span className="flex items-center gap-2 text-xs text-amber-100">
        {icon}
        {text}
      </span>
      <button type="button" onClick={onClick} className="shrink-0 text-xs font-bold text-amber-200 underline decoration-amber-300/40 underline-offset-2 hover:text-white">
        {action}
      </button>
    </div>
  );
}
