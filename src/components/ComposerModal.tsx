import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ImagePlus,
  Loader2,
  LockKeyhole,
  ShieldAlert,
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
import { checkIdentityLeaks } from '../lib/leakCheck';
import {
  blobToDataUrl,
  processMediaFile,
  revokeMediaPreview,
  uploadProcessedMedia,
  type ProcessedMedia,
} from '../lib/media';
import type { AudienceType } from '../types';
import { cn } from '../lib/utils';

interface ComposerMedia {
  type: 'image' | 'video';
  src: string;
  /** Present for files picked from the device; used for upload in Supabase mode. */
  upload?: ProcessedMedia;
  strippedMetadata?: boolean;
}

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

const MODE_AUDIENCE_COPY: Record<string, { label: string; hint: string }> = {
  friends: { label: 'Friends', hint: 'Aapke approved friends aur followers' },
  campus: { label: 'Campus', hint: 'Campus ke classmates aur followers' },
  creator: { label: 'Public followers', hint: 'Public creator profile ke followers' },
  custom: { label: 'Followers', hint: 'Is mode ki Profile ke followers' },
};

export function ComposerModal({ open, onClose, initialMode = 'post', preset }: ComposerModalProps) {
  const { state, activeLayer, activeMode, backend, createPost, createStory, showToast } = useApp();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<'post' | 'story'>(initialMode);
  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState<ComposerMedia | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [audience, setAudience] = useState<AudienceType>('sathi');
  const [circleId, setCircleId] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [gradient, setGradient] = useState<string>(GRADIENTS.violet);
  const [leakAcknowledged, setLeakAcknowledged] = useState(false);

  const setMediaWithCleanup = (next: ComposerMedia | null) => {
    const previousBlob = mediaUrlRef.current;
    const nextBlob = next && next.src.startsWith('blob:') ? next.src : null;
    if (previousBlob && previousBlob !== nextBlob) revokeMediaPreview(previousBlob);
    mediaUrlRef.current = nextBlob;
    setMedia(next);
  };

  useEffect(
    () => () => {
      revokeMediaPreview(mediaUrlRef.current);
      mediaUrlRef.current = null;
    },
    [],
  );

  const ownProfile = activeLayer;
  const modeKind = activeMode?.kind ?? 'friends';
  const isSecretMode = modeKind === 'secret';
  const isFriendsMode = modeKind === 'friends';
  const circles = state?.circles ?? [];
  const selectedCircle = circles.find((circle) => circle.id === circleId);
  const leakIssues =
    !state || !ownProfile || isSecretMode
      ? []
      : checkIdentityLeaks({
          caption,
          image: media?.type === 'image' ? media.src : undefined,
          video: media?.type === 'video' ? media.src : undefined,
          ownLayers: state.layers.filter((layer) => layer.isOwn),
          activeLayerId: ownProfile.id,
          posts: state.posts,
        });
  const leakKey = leakIssues.map((issue) => issue.id).join('|');

  useEffect(() => {
    if (!open) {
      setPreparing(false);
      setPublishing(false);
      return;
    }
    if (!state) return;
    setMode(initialMode);
    setCaption('');
    setPreparing(false);
    setPublishing(false);
    setMediaWithCleanup(null);
    setAudience(preset?.audience === 'circle' && isFriendsMode ? 'circle' : 'sathi');
    setCircleId(preset?.circleId ?? circles[0]?.id ?? '');
    setInterests(ownProfile?.interests.slice(0, 2) ?? []);
    setGradient(GRADIENT_OPTIONS[(Date.now()) % GRADIENT_OPTIONS.length][1]);
    setLeakAcknowledged(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, activeLayer?.id]);

  useEffect(() => {
    setLeakAcknowledged(false);
  }, [leakKey, caption, media?.src]);

  if (!state || !ownProfile) return null;

  const switchMode = (next: 'post' | 'story') => {
    setMode(next);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || preparing) return;
    setPreparing(true);
    try {
      const processed = await processMediaFile(file);
      let src = processed.previewUrl;
      let upload: ProcessedMedia | undefined = processed;
      if (backend !== 'supabase') {
        // Demo mode keeps media in localStorage, so store a compact data URL
        // (already resized + metadata-stripped for images).
        src = await blobToDataUrl(processed.blob);
        revokeMediaPreview(processed.previewUrl);
        upload = undefined;
      }
      setMediaWithCleanup({
        type: processed.kind,
        src,
        upload,
        strippedMetadata: processed.strippedMetadata,
      });
      if (processed.kind === 'image') {
        showToast(
          processed.strippedMetadata
            ? `Tasveer ready - EXIF/GPS metadata hata diya aur ${processed.width ?? 0}x${processed.height ?? 0} size mein optimize kiya.`
            : 'Tasveer ready.',
          'success',
        );
      } else {
        showToast('Video ready. Video ka metadata jaisa hai waisa upload hoga.', 'info');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'File process nahi hui. Dobara try karo.', 'info');
    } finally {
      setPreparing(false);
    }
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

  const audienceOptions: AudienceType[] = isFriendsMode ? ['sathi', 'circle'] : ['sathi'];
  const audienceCopy =
    audience === 'circle'
      ? AUDIENCE_META.circle
      : { ...AUDIENCE_META.sathi, ...(MODE_AUDIENCE_COPY[modeKind] ?? MODE_AUDIENCE_COPY.custom) };
  const interestOptions = Array.from(new Set([...ownProfile.interests, ...INTERESTS.slice(0, 9).map((item) => item.name)])).slice(0, 10);

  const previewText = () => {
    if (audience === 'sathi') {
      if (modeKind === 'creator' || modeKind === 'campus' || (modeKind === 'custom' && ownProfile.privacy === 'khula')) {
        return `${ownProfile.followers} followers (public) dekh payenge`;
      }
      return ownProfile.privacy === 'niji'
        ? `${ownProfile.followers} approved followers dekh payenge`
        : `${ownProfile.followers} Followers dekh payenge`;
    }
    return selectedCircle ? `${selectedCircle.members.length} Circle members dekh payenge` : 'Pehle ek Circles banao';
  };

  const canPublish =
    !isSecretMode &&
    !preparing &&
    !publishing &&
    (caption.trim().length > 0 || Boolean(media)) &&
    !(audience === 'circle' && !circleId) &&
    (leakIssues.length === 0 || leakAcknowledged);

  const publish = async () => {
    if (isSecretMode) {
      showToast('Secret mode mein named Post nahi banti — Anonymous thread share karo.', 'info');
      return;
    }
    if (preparing || publishing) return;
    if (leakIssues.length > 0 && !leakAcknowledged) {
      showToast('Pehle Identity Leak Check warnings padho aur confirm karo.', 'info');
      return;
    }
    if (!canPublish) {
      if (!caption.trim() && !media) showToast('Kuch likho ya Tasveer/Video add karo.', 'info');
      else if (audience === 'circle' && !circleId) showToast('Circle chuno ya pehle Circles banao.', 'info');
      return;
    }

    setPublishing(true);
    let imageUrl: string | undefined;
    let videoUrl: string | undefined;
    try {
      if (media) {
        const needsUpload = backend === 'supabase' && Boolean(media.upload);
        if (backend === 'supabase' && !media.upload && !media.src.startsWith('http')) {
          showToast('Ye media upload nahi ho sakta. Apni Tasveer/Video dobara chuno.', 'info');
          return;
        }
        let finalSrc = media.src;
        if (needsUpload && media.upload) {
          try {
            finalSrc = await uploadProcessedMedia(media.upload, ownProfile.id);
          } catch (error) {
            showToast(error instanceof Error ? error.message : 'Upload nahi hua. Dobara try karo.', 'info');
            return;
          }
        }
        if (media.type === 'image') imageUrl = finalSrc;
        else videoUrl = finalSrc;
      }
      const mediaPayload = { ...(imageUrl ? { image: imageUrl } : {}), ...(videoUrl ? { video: videoUrl } : {}) };
      if (mode === 'post') {
        const createdId = await createPost({
          layerId: ownProfile.id,
          caption,
          ...mediaPayload,
          gradient,
          audience,
          circleId: audience === 'circle' ? circleId : undefined,
          interests,
        });
        if (!createdId) return;
      } else {
        const created = await createStory({
          layerId: ownProfile.id,
          caption,
          ...mediaPayload,
          gradient,
          audience: audience === 'circle' ? 'circle' : 'sathi',
          circleId: audience === 'circle' ? circleId : undefined,
        });
        if (!created) return;
      }
      onClose();
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!preparing && !publishing) onClose();
      }}
      title={isSecretMode ? '🎭 Secret mode' : mode === 'post' ? 'Naya Post' : 'Nayi Story'}
      subtitle={
        isSecretMode
          ? 'Secret mode mein sirf anonymous discussions hoti hain'
          : mode === 'post'
            ? `${activeMode?.icon ?? '🌙'} ${activeMode?.name ?? 'Friends'} mode ki identity se Post — publishing se pehle identity aur audience dekho.`
            : `${activeMode?.icon ?? '🌙'} ${activeMode?.name ?? 'Friends'} mode ki identity se 24 ghante ki Story.`
      }
      size="xl"
    >
      {isSecretMode ? (
        <div className="flex flex-col items-center px-5 pb-7 pt-4 text-center sm:px-8">
          <span className="grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-3xl shadow-xl">
            🎭
          </span>
          <h3 className="mt-4 font-display text-xl font-extrabold text-cream">Yahan naam ke saath Post nahi hoti</h3>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Secret mode ek gumnaam pehchaan hai — isme named Post, Story, Like ya Chat nahi hoti. Apni baat kehne ke liye
            Anonymous discussion shuru karo, jahan har thread ka apna naya alias milta hai.
          </p>
          <div className="mt-6 flex w-full max-w-sm flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/gumnaam');
              }}
              className="tap flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-slate-500 via-slate-600 to-slate-800 text-sm font-extrabold text-white hover:brightness-110"
            >
              🎭 Anonymous kholo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="tap h-11 rounded-xl border border-white/[0.08] text-[12.5px] font-bold text-muted hover:text-cream"
            >
              Band karo — doosra mode chunna hai
            </button>
          </div>
          <p className="mt-4 text-[10.5px] text-muted/70">Topbar ke mode switcher se Friends, Campus ya Creator mode on karo.</p>
        </div>
      ) : (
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
                <>
                  {media.type === 'image' && media.strippedMetadata && (
                    <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-emerald-500/90 px-2.5 py-1 text-[10px] font-extrabold text-emerald-950 shadow-lg backdrop-blur">
                      <ShieldCheck className="size-3" /> EXIF/GPS hataya
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!preparing && !publishing) setMediaWithCleanup(null);
                    }}
                    aria-label="Media hatao"
                    disabled={preparing || publishing}
                    className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/65 text-white backdrop-blur transition hover:bg-black/85 disabled:opacity-50"
                  >
                    <X className="size-4" />
                  </button>
                </>
              )}
              {preparing && (
                <div className="absolute inset-0 z-10 grid place-items-center bg-black/55 backdrop-blur-sm">
                  <span className="flex items-center gap-2 rounded-full bg-black/70 px-3.5 py-2 text-[11.5px] font-bold text-white">
                    <Loader2 className="size-4 animate-spin" /> Media prepare ho raha hai...
                  </span>
                </div>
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
                void handleFile(file);
                event.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={preparing || publishing}
                className="tap inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-cream hover:border-primary/40 hover:bg-primary/10 disabled:cursor-wait disabled:opacity-60"
              >
                {preparing ? <Loader2 className="size-3.5 animate-spin text-primary-soft" /> : <Upload className="size-3.5 text-primary-soft" />}
                {preparing ? 'Process ho raha hai...' : 'Tasveer / Video chuno'}
              </button>
              <span className="text-[11px] text-muted">ya demo:</span>
              <div className="flex gap-1.5">
                {DEMO_MEDIA.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={preparing || publishing}
                    onClick={() => setMediaWithCleanup({ type: 'image', src: item.src })}
                    aria-label={`Demo ${item.label} Tasveer`}
                    title={`Demo: ${item.label}`}
                    className={cn(
                      'tap size-9 overflow-hidden rounded-lg border-2 bg-surface disabled:opacity-50',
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
              {backend === 'supabase'
                ? 'Tasveer publish se pehle resize hoti hai aur usse EXIF/GPS location hata di jaati hai. Video jaisa hai waisa upload hota hai (max 15MB).'
                : 'Demo mode mein media sirf is browser mein rehta hai - apne device se upload karne ke liye Supabase Account chahiye.'}
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Kis mode aur Profile se?</span>
              <div className="flex h-12 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/20 text-base">
                  {activeMode?.icon ?? ownProfile.emoji}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-cream">
                  {ownProfile.name} <span className="font-medium text-muted">· {ownProfile.handle}</span>
                </span>
                <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-primary-soft">
                  {activeMode?.name ?? 'Friends'}
                </span>
              </div>
              <p className="mt-1.5 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-300" />
                Sirf is mode ki identity dikhegi. Doosre mode mein share karna ho toh publish ke baad “Share to another mode” use karo — auto cross-post nahi hota.
              </p>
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
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${audienceOptions.length}, minmax(0, 1fr))` }}>
                {audienceOptions.map((option) => {
                  const meta = option === 'circle' ? AUDIENCE_META.circle : audienceCopy;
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

            <div
              className={cn(
                'rounded-2xl border p-3.5',
                leakIssues.length > 0 ? 'border-amber-400/30 bg-amber-400/[0.07]' : 'border-emerald-400/15 bg-emerald-400/[0.05]',
              )}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-xl',
                    leakIssues.length > 0 ? 'bg-amber-400/15 text-amber-200' : 'bg-emerald-400/15 text-emerald-300',
                  )}
                >
                  {leakIssues.length > 0 ? <ShieldAlert className="size-4" /> : <ShieldCheck className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-cream">Identity Leak Check</p>
                  {leakIssues.length === 0 ? (
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      Koi email, phone, bahari link ya doosre mode ka handle/photo nahi mila. Publish ke liye ready! ✨
                    </p>
                  ) : (
                    <>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                        Publish se pehle ye cheezein aapki pehchaan expose kar sakti hain — dhyan se padho:
                      </p>
                      <ul className="mt-2 space-y-2">
                        {leakIssues.map((issue) => (
                          <li key={issue.id} className="flex items-start gap-2 rounded-xl border border-amber-400/15 bg-black/15 px-2.5 py-2">
                            <AlertTriangle
                              className={cn(
                                'mt-0.5 size-3.5 shrink-0',
                                issue.severity === 'high' ? 'text-rose-300' : 'text-amber-200',
                              )}
                            />
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-extrabold text-cream">
                                {issue.title}
                                <span
                                  className={cn(
                                    'ml-1.5 rounded-full px-1.5 py-0.5 align-middle text-[8.5px] font-extrabold uppercase tracking-[0.1em]',
                                    issue.severity === 'high' ? 'bg-rose-400/15 text-rose-200' : 'bg-amber-400/15 text-amber-100',
                                  )}
                                >
                                  {issue.severity === 'high' ? 'High' : 'Medium'}
                                </span>
                              </p>
                              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{issue.detail}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <label className="mt-2.5 flex cursor-pointer items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-2 text-[11px] font-semibold leading-relaxed text-amber-100">
                        <input
                          type="checkbox"
                          checked={leakAcknowledged}
                          onChange={(event) => setLeakAcknowledged(event.target.checked)}
                          className="mt-0.5 size-3.5 shrink-0 accent-amber-400"
                        />
                        <span>
                          Maine ye warnings padh li hain — main phir bhi {mode === 'post' ? 'Post publish' : 'Story share'} karna chahta/chahti hoon.
                        </span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-primary/20 bg-primary/[0.08] p-3.5">
              <div className="flex items-start gap-2.5">
                <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/20 text-primary-soft">
                  <LockKeyhole className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-cream">Audience preview — publish se pehle check karo</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                    <span className="font-semibold text-primary-soft">
                      {activeMode?.icon ?? ''} {activeMode?.name ?? 'Friends'} · {ownProfile.name} ({ownProfile.handle})
                    </span>{' '}
                    se · {previewText()}
                    {mode === 'story' ? ' · 24 ghante baad gayab' : ''}
                  </p>
                  <p className="mt-1 text-[10.5px] text-muted/75">
                    Sirf is mode ka feed ise dikhayega. Doosre modes ki identity par kuch publish nahi hoga.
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
              {mode === 'post'
                ? leakIssues.length > 0
                  ? 'Warnings confirm karke publish karo'
                  : `Publish to ${activeMode?.name ?? 'Friends'}`
                : leakIssues.length > 0
                  ? 'Warnings confirm karke Story share karo'
                  : `Share Story to ${activeMode?.name ?? 'Friends'}`}
            </button>
          </div>
        </div>
      </div>
      )}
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
