import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  CheckCheck,
  Clock,
  Eye,
  Flag,
  ImagePlus,
  Loader2,
  LockKeyhole,
  MessageCircle,
  Play,
  Search,
  Send,
  Sparkles,
  Timer,
  Upload,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { BlinkCamera } from '../components/BlinkCamera';
import { IMAGES } from '../data/seed';
import {
  blobToDataUrl,
  processMediaFile,
  revokeMediaPreview,
  uploadProcessedMedia,
  type ProcessedMedia,
} from '../lib/media';
import { incomingBlinks } from '../lib/blinks';
import { cn, timeAgo } from '../lib/utils';
import type { Blink, Layer } from '../types';

const DEMO_MEDIA = [
  { src: IMAGES.sunset, label: 'Sunset' },
  { src: IMAGES.event, label: 'Event' },
  { src: IMAGES.street, label: 'Street' },
];

function timeLeft(expiresAt: number) {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'Expired';
  const hours = Math.floor(diff / 3_600_000);
  const minutes = Math.max(1, Math.floor((diff % 3_600_000) / 60_000));
  if (hours > 0) return `Expires in ${hours}h ${minutes}m`;
  return `Expires in ${minutes}m`;
}

function mediaLabel(blink: Blink) {
  if (blink.mediaKind === 'video' || blink.video) return 'Video';
  if (blink.mediaKind === 'image' || blink.image) return 'Photo';
  return 'Blink';
}

export function BlinksPage() {
  const {
    state,
    activeLayer,
    activeMode,
    backend,
    switchMode,
    sendBlink,
    openBlink,
    refreshBlinks,
    openReport,
    startConversationWithLayer,
  } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'inbox' | 'sent'>('inbox');
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewer, setViewer] = useState<{ blink: Blink; own: boolean } | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const modeKind = activeMode?.kind ?? 'friends';
  const isFriendsMode = modeKind === 'friends';
  const friendsMode = state?.lifeModes.find((mode) => mode.kind === 'friends' && !mode.deactivated);

  useEffect(() => {
    if (!isFriendsMode) return;
    void refreshBlinks();
    const handleFocus = () => void refreshBlinks();
    window.addEventListener('focus', handleFocus);
    const interval = backend === 'supabase' ? window.setInterval(() => void refreshBlinks(), 25_000) : null;
    return () => {
      window.removeEventListener('focus', handleFocus);
      if (interval) window.clearInterval(interval);
    };
  }, [isFriendsMode, activeLayer?.id, backend, refreshBlinks]);

  const { incoming, sent } = useMemo(() => {
    if (!state || !activeLayer) return { incoming: [] as Blink[], sent: [] as Blink[] };
    const now = Date.now();
    const all = (state.blinks ?? []).filter((blink) => blink.expiresAt > now);
    const sentList = all
      .filter((blink) => blink.senderLayerId === activeLayer.id)
      .sort((a, b) => b.createdAt - a.createdAt);
    return { incoming: incomingBlinks(state, now), sent: sentList };
  }, [state, activeLayer]);

  if (!state || !activeLayer) return null;

  if (!isFriendsMode) {
    return (
      <div className="mx-auto w-full max-w-lg">
        <section className="surface-card rounded-[26px] p-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-[20px] bg-slate-500/15 text-slate-200">
            <LockKeyhole className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-lg font-extrabold text-cream">Blinks are available in Friends mode</h2>
          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted">
            Switch to Friends mode to send or open Blinks.
          </p>
          {friendsMode ? (
            <button
              type="button"
              onClick={() => void switchMode(friendsMode.id)}
              className="tap mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
            >
              <Zap className="size-4" /> Switch to Friends mode
            </button>
          ) : null}
        </section>
      </div>
    );
  }

  const openIncoming = async (blink: Blink) => {
    if (openingId) return;
    setOpeningId(blink.id);
    try {
      const opened = await openBlink(blink.id);
      if (opened) setViewer({ blink: opened, own: false });
    } finally {
      setOpeningId(null);
    }
  };

  const layerById = (id: string) => state.layers.find((layer) => layer.id === id);

  const openChat = async (layer: Layer) => {
    const conversationId = await startConversationWithLayer(layer.id);
    if (conversationId) {
      setViewer(null);
      navigate(`/baat/${conversationId}`);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[680px] space-y-4">
      <section className="surface-card relative overflow-hidden rounded-[26px] border border-violet-400/20 p-5">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-500/15 via-fuchsia-500/10 to-sky-500/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 text-white shadow-lg">
              <Zap className="size-6" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-extrabold text-cream">Blinks</h2>
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-bold text-violet-200">
                  Friends mode only
                </span>
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                Photo or video that disappears after one open.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/baat')}
              className="tap inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-xs font-bold text-cream hover:border-sky-400/40 hover:bg-sky-400/10"
            >
              <MessageCircle className="size-4 text-sky-300" /> Chat
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="tap inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 py-2.5 text-xs font-bold text-white shadow-[0_12px_30px_-12px_rgba(139,92,246,0.95)] hover:brightness-110"
            >
              <Zap className="size-4" /> New Blink
            </button>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span className="rounded-full bg-white/[0.04] px-2.5 py-1 font-semibold">
            {incoming.length} new for you
          </span>
          <span className="rounded-full bg-white/[0.04] px-2.5 py-1 font-semibold">
            {sent.filter((blink) => blink.openedAt).length}/{sent.length} sent opened
          </span>
        </div>
      </section>

      <div className="flex items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
        {(
          [
            { id: 'inbox' as const, label: 'Inbox', count: incoming.length, icon: Zap },
            { id: 'sent' as const, label: 'Sent', count: sent.length, icon: Send },
          ]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={active}
              className={cn(
                'tap flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition',
                active ? 'bg-white/[0.09] text-cream shadow-sm' : 'text-muted hover:text-cream',
              )}
            >
              <Icon className={cn('size-4', active && 'text-primary-soft')} />
              {item.label}
              <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-extrabold text-muted">
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'inbox' ? (
        incoming.length === 0 ? (
          <EmptyState
            icon={<Zap className="size-6" />}
            title="No new Blinks"
            text="When someone sends you a Blink in Friends mode, it will show up here."
            action={
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                <Zap className="size-3.5" /> Send a Blink
              </button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {incoming.map((blink) => {
              const sender = layerById(blink.senderLayerId);
              if (!sender) return null;
              const busy = openingId === blink.id;
              return (
                <button
                  key={blink.id}
                  type="button"
                  onClick={() => void openIncoming(blink)}
                  disabled={Boolean(openingId)}
                  className="surface-card tap group flex w-full items-center gap-3 rounded-[22px] border border-white/[0.07] p-3.5 text-left transition hover:border-violet-400/35 disabled:opacity-70"
                >
                  <div className="relative shrink-0">
                    <Avatar name={sender.name} gradient={sender.avatarGradient} initials={sender.initials} size="md" />
                    <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white ring-2 ring-[#141421]">
                      <Zap className="size-2.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-cream">{sender.name}</p>
                      <span className="shrink-0 rounded-full bg-violet-500/15 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-violet-200">
                        New
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                      {blink.video || blink.mediaKind === 'video' ? <Video className="size-3.5" /> : <ImagePlus className="size-3.5" />}
                      {mediaLabel(blink)} · Tap to open once
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-muted/75">
                      {timeAgo(blink.createdAt)} · {timeLeft(blink.expiresAt)}
                    </p>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500/25 to-fuchsia-500/20 text-violet-200 transition group-hover:scale-105">
                    {busy ? <Loader2 className="size-4.5 animate-spin" /> : <Eye className="size-4.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        )
      ) : sent.length === 0 ? (
        <EmptyState
          icon={<Send className="size-6" />}
          title="No sent Blinks yet"
          text="Send a disappearing photo or video to someone from Friends mode."
          action={
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
            >
              <Zap className="size-3.5" /> New Blink
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {sent.map((blink) => {
            const recipient = layerById(blink.recipientLayerId);
            const opened = Boolean(blink.openedAt);
            return (
              <button
                key={blink.id}
                type="button"
                onClick={() => setViewer({ blink, own: true })}
                className="surface-card tap group flex w-full items-center gap-3 rounded-[22px] border border-white/[0.07] p-3 text-left transition hover:border-white/[0.15]"
              >
                <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04]">
                  {blink.image ? (
                    <img src={blink.image} alt="" className="size-full object-cover" loading="lazy" />
                  ) : blink.video ? (
                    <div className="grid size-full place-items-center bg-gradient-to-br from-violet-500/25 to-sky-500/20 text-violet-200">
                      <Play className="size-5" />
                    </div>
                  ) : (
                    <div className="grid size-full place-items-center text-muted">
                      <Zap className="size-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {recipient ? (
                      <Avatar name={recipient.name} gradient={recipient.avatarGradient} initials={recipient.initials} size="xs" />
                    ) : null}
                    <p className="truncate text-sm font-bold text-cream">{recipient?.name ?? 'Recipient'}</p>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">
                    {blink.caption || `${mediaLabel(blink)} Blink`}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5',
                        opened ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200',
                      )}
                    >
                      {opened ? <CheckCheck className="size-3" /> : <Clock className="size-3" />}
                      {opened ? `Opened ${blink.openedAt ? timeAgo(blink.openedAt) : ''}` : 'Not opened yet'}
                    </span>
                    <span className="text-muted/70">{timeLeft(blink.expiresAt)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <BlinkComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSend={async (input) => {
          const ok = await sendBlink(input);
          if (ok) setComposerOpen(false);
          return ok;
        }}
      />

      {viewer ? (
        <BlinkViewer
          blink={viewer.blink}
          own={viewer.own}
          sender={layerById(viewer.blink.senderLayerId)}
          recipient={layerById(viewer.blink.recipientLayerId)}
          onClose={() => setViewer(null)}
          onChat={(layer) => void openChat(layer)}
          onReport={(sender) => {
            openReport({ targetType: 'layer', targetId: sender.id, label: `${sender.name}'s Blink` });
            setViewer(null);
          }}
        />
      ) : null}
    </div>
  );
}

function BlinkComposer({
  open,
  onClose,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  onSend: (input: {
    layerId: string;
    recipientLayerIds: string[];
    image?: string;
    video?: string;
    caption: string;
  }) => Promise<boolean>;
}) {
  const { state, activeLayer, backend, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaUrlRef = useRef<string | null>(null);
  const [media, setMedia] = useState<{
    type: 'image' | 'video';
    src: string;
    upload?: ProcessedMedia;
  } | null>(null);
  const [caption, setCaption] = useState('');
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);

  const setMediaWithCleanup = (next: { type: 'image' | 'video'; src: string; upload?: ProcessedMedia } | null) => {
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

  useEffect(() => {
    if (!open) {
      setPreparing(false);
      setSending(false);
      return;
    }
    setCaption('');
    setRecipientIds([]);
    setQuery('');
    setMediaWithCleanup(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const recipients = useMemo(() => {
    if (!state) return [];
    const hidden = new Set([...state.blockedLayerIds, ...state.mutedLayerIds]);
    const needle = query.trim().toLowerCase();
    return state.layers
      .filter(
        (layer) =>
          !layer.isOwn &&
          !hidden.has(layer.id) &&
          layer.modeKind !== 'secret' &&
          (!needle || layer.name.toLowerCase().includes(needle) || layer.handle.toLowerCase().includes(needle)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state, query]);

  const selectedRecipients = useMemo(() => {
    if (!state) return [] as Layer[];
    return recipientIds
      .map((id) => state.layers.find((layer) => layer.id === id))
      .filter((layer): layer is Layer => Boolean(layer));
  }, [state, recipientIds]);

  if (!state || !activeLayer) return null;

  const toggleRecipient = (layerId: string) => {
    setRecipientIds((previous) =>
      previous.includes(layerId) ? previous.filter((id) => id !== layerId) : [...previous, layerId],
    );
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || preparing) return;
    setPreparing(true);
    try {
      const processed = await processMediaFile(file);
      let src = processed.previewUrl;
      let upload: ProcessedMedia | undefined = processed;
      if (backend !== 'supabase') {
        src = await blobToDataUrl(processed.blob);
        revokeMediaPreview(processed.previewUrl);
        upload = undefined;
      }
      setMediaWithCleanup({ type: processed.kind, src, upload });
      if (processed.kind === 'image') {
        showToast(processed.strippedMetadata ? 'Photo ready — location data removed.' : 'Photo ready.', 'success');
      } else {
        showToast('Video ready.', 'info');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not process the file. Please try again.', 'info');
    } finally {
      setPreparing(false);
    }
  };

  const submit = async () => {
    if (!media || recipientIds.length === 0 || preparing || sending) return;
    setSending(true);
    try {
      let finalSrc = media.src;
      if (backend === 'supabase') {
        if (media.upload) {
          try {
            finalSrc = await uploadProcessedMedia(media.upload, activeLayer.id);
          } catch (error) {
            showToast(error instanceof Error ? error.message : 'Upload failed. Please try again.', 'info');
            return;
          }
        } else if (!media.src.startsWith('http')) {
          showToast('This media could not be uploaded. Please choose it again.', 'info');
          return;
        }
      }
      await onSend({
        layerId: activeLayer.id,
        recipientLayerIds: recipientIds,
        ...(media.type === 'image' ? { image: finalSrc } : { video: finalSrc }),
        caption,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!preparing && !sending) onClose();
      }}
      title="New Blink"
      subtitle="Friends mode · disappears after one open."
      size="lg"
    >
      <div className="space-y-4 px-4 pb-5 pt-4 sm:px-6 sm:pb-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] border border-white/[0.07] bg-surface">
              {!media ? (
                <BlinkCamera
                  disabled={preparing || sending}
                  onCapture={(file) => handleFile(file)}
                  onNotice={(message) => showToast(message, 'info')}
                />
              ) : null}
              {media?.type === 'image' && <img src={media.src} alt="Blink preview" className="size-full object-cover" />}
              {media?.type === 'video' && <video src={media.src} controls playsInline className="size-full bg-black object-contain" />}
              {media && (
                <button
                  type="button"
                  onClick={() => setMediaWithCleanup(null)}
                  disabled={preparing || sending}
                  aria-label="Remove media"
                  className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-black/65 text-white backdrop-blur transition hover:bg-black/85 disabled:opacity-50"
                >
                  <X className="size-4" />
                </button>
              )}
              {preparing && (
                <div className="absolute inset-0 z-40 grid place-items-center bg-black/55 backdrop-blur-sm">
                  <span className="flex items-center gap-2 rounded-full bg-black/70 px-3.5 py-2 text-[11.5px] font-bold text-white">
                    <Loader2 className="size-4 animate-spin" /> Preparing media...
                  </span>
                </div>
              )}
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
                disabled={preparing || sending}
                className="tap inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-cream hover:border-primary/40 hover:bg-primary/10 disabled:cursor-wait disabled:opacity-60"
              >
                {preparing ? <Loader2 className="size-3.5 animate-spin text-primary-soft" /> : <Upload className="size-3.5 text-primary-soft" />}
                {preparing ? 'Processing...' : 'Choose Photo / Video'}
              </button>
              <div className="flex gap-1.5">
                {DEMO_MEDIA.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={preparing || sending}
                    onClick={() => setMediaWithCleanup({ type: 'image', src: item.src })}
                    aria-label={`Demo ${item.label} image`}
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
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              rows={2}
              maxLength={150}
              placeholder="Add a short caption (optional)"
              aria-label="Blink caption"
              className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-sm leading-relaxed text-cream placeholder:text-muted/60 transition focus:border-primary/50"
            />
            <div className="text-right text-[10px] text-muted">{caption.length}/150</div>
          </div>

          <div className="flex min-h-0 flex-col">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                Send to{recipientIds.length > 0 ? ` · ${recipientIds.length} selected` : ''}
              </span>
              {recipientIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setRecipientIds([])}
                  disabled={sending}
                  className="text-[10px] font-bold text-primary-soft hover:text-cream disabled:opacity-50"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search people"
                aria-label="Search recipients"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] pl-9 pr-3 text-sm text-cream placeholder:text-muted/60 focus:border-primary/50"
              />
            </div>
            {selectedRecipients.length > 0 ? (
              <div className="thin-scrollbar mt-2 flex max-h-[64px] flex-wrap gap-1.5 overflow-y-auto">
                {selectedRecipients.map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => toggleRecipient(layer.id)}
                    disabled={sending}
                    aria-label={`Remove ${layer.name}`}
                    className="tap inline-flex max-w-full items-center gap-1 rounded-full border border-primary/35 bg-primary/15 px-2 py-1 text-[10.5px] font-bold text-primary-soft hover:bg-primary/25 disabled:opacity-50"
                  >
                    <span className="max-w-[120px] truncate">{layer.name}</span>
                    <X className="size-3 shrink-0" />
                  </button>
                ))}
              </div>
            ) : null}
            <div className="thin-scrollbar mt-2 max-h-[220px] min-h-[150px] space-y-1 overflow-y-auto rounded-2xl border border-white/[0.06] bg-white/[0.02] p-1.5">
              {recipients.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs text-muted">No Profiles found.</p>
              ) : (
                recipients.map((layer) => {
                  const selected = recipientIds.includes(layer.id);
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => toggleRecipient(layer.id)}
                      disabled={sending}
                      aria-pressed={selected}
                      className={cn(
                        'tap flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition disabled:opacity-60',
                        selected ? 'bg-primary/20 ring-1 ring-primary/50' : 'hover:bg-white/[0.05]',
                      )}
                    >
                      <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-cream">{layer.name}</span>
                        <span className="block truncate text-[10px] text-muted">{layer.handle}</span>
                      </span>
                      <span
                        className={cn(
                          'grid size-4 shrink-0 place-items-center rounded-full border transition',
                          selected ? 'border-primary bg-primary text-white' : 'border-white/20',
                        )}
                      >
                        {selected ? <CheckCheck className="size-3" /> : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <button
              type="button"
              onClick={() => void submit()}
              disabled={!media || recipientIds.length === 0 || preparing || sending}
              className={cn(
                'tap mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition',
                media && recipientIds.length > 0 && !preparing && !sending
                  ? 'bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110'
                  : 'cursor-not-allowed bg-white/[0.06] text-muted',
              )}
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {sending
                ? 'Sending...'
                : recipientIds.length > 1
                  ? `Send to ${recipientIds.length} people`
                  : 'Send Blink'}
            </button>
            <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-violet-300" />
              Vanishes after one open or 24 hours.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function BlinkViewer({
  blink,
  own,
  sender,
  recipient,
  onClose,
  onChat,
  onReport,
}: {
  blink: Blink;
  own: boolean;
  sender?: Layer;
  recipient?: Layer;
  onClose: () => void;
  onChat: (layer: Layer) => void;
  onReport: (sender: Layer) => void;
}) {
  const other = own ? recipient : sender;
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/94 p-0 backdrop-blur-xl sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={own ? 'Sent Blink' : `${sender?.name ?? 'Someone'}'s Blink`}
    >
      <button type="button" aria-label="Close Blink" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div className="relative z-10 flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-[#101019] animate-fade-in sm:h-[min(880px,92dvh)] sm:rounded-[30px] sm:border sm:border-white/10 sm:shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)]">
        <div className="absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-3 pb-8 pt-3">
          <div className="h-[3px] overflow-hidden rounded-full bg-white/25">
            {blink.video ? (
              <div className="h-full w-full rounded-full bg-white/50" />
            ) : (
              <div
                key={blink.id}
                className="story-progress h-full rounded-full bg-white"
                style={{ '--story-duration': '5s' } as CSSProperties}
                onAnimationEnd={onClose}
              />
            )}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            {sender ? (
              <Avatar name={sender.name} gradient={sender.avatarGradient} initials={sender.initials} size="sm" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">{own ? recipient?.name ?? 'Blink sent' : sender?.name ?? 'Blink'}</p>
              <p className="flex items-center gap-1 text-[11px] text-white/70">
                <Zap className="size-3" /> {own ? `To ${recipient?.handle ?? 'someone'}` : `From ${sender?.handle ?? 'someone'}`} · Friends mode
              </p>
            </div>
            {other ? (
              <button
                type="button"
                onClick={() => onChat(other)}
                aria-label={`Chat with ${other.name}`}
                title={`Chat with ${other.name}`}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-full bg-sky-400/20 px-3 text-[11px] font-bold text-sky-100 backdrop-blur hover:bg-sky-400/30"
              >
                <MessageCircle className="size-4" /> Chat
              </button>
            ) : null}
            {!own && sender ? (
              <button
                type="button"
                onClick={() => onReport(sender)}
                aria-label="Report Blink"
                title="Report Blink"
                className="tap grid size-9 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-rose-500/35"
              >
                <Flag className="size-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="tap grid size-9 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20"
            >
              <X className="size-4.5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-hidden">
          {blink.video ? (
            <video src={blink.video} autoPlay playsInline controls onEnded={onClose} className="size-full bg-black object-contain" />
          ) : (
            <ImageWithFallback
              src={blink.image}
              alt={blink.caption || 'Blink photo'}
              fallbackGradient="from-violet-600 via-fuchsia-600 to-amber-500"
              className="size-full"
              eager
            />
          )}
          {blink.caption ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent px-4 pb-8 pt-16">
              <p className="text-[15px] font-semibold leading-snug text-white drop-shadow">{blink.caption}</p>
            </div>
          ) : null}
        </div>

        <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 to-transparent px-3 pb-4 pt-8">
          <div className="flex items-center justify-between gap-2 rounded-full border border-white/15 bg-black/35 px-4 py-2.5 backdrop-blur-xl">
            <span className="flex items-center gap-2 text-[11.5px] text-white/85">
              <Timer className="size-3.5" />
              {own
                ? blink.openedAt
                  ? `Opened ${timeAgo(blink.openedAt)} · gone for them`
                  : 'Not opened yet · vanishes in 24h'
                : 'Opened once · this Blink is now gone'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="tap shrink-0 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/25"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}


