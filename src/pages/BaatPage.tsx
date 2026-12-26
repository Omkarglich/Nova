import { useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Flag,
  Inbox,
  LockKeyhole,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { ModeSwitcher } from '../components/ModeSwitcher';
import { MODE_KIND_META, accentGradient, modeAccent } from '../lib/brand';
import { cn, formatClock, timeAgo } from '../lib/utils';
import type { Conversation, Message } from '../types';

type BaatTab = 'sab' | 'sathi' | 'circle';

const QUICK_REPLIES = ['Hey! Kaisa hai? 👋', 'Kal milte hain?', 'Ye toh mast hai! 🔥', 'Chai pe baat? ☕'];

export function BaatPage() {
  const {
    state,
    activeLayer,
    activeMode,
    sendMessage,
    markConversationRead,
    acceptRequest,
    declineRequest,
    startConversationWithLayer,
  } = useApp();
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [tab, setTab] = useState<BaatTab>('sab');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [layerSearch, setLayerSearch] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const visibleConversations = useMemo(() => {
    if (!state || !activeLayer) return [];
    const blocked = new Set(state.blockedLayerIds);
    // Chats started from another mode's identity stay hidden in this mode.
    return state.conversations.filter(
      (conversation) => conversation.myLayerId === activeLayer.id && (!conversation.layerId || !blocked.has(conversation.layerId)),
    );
  }, [state, activeLayer]);

  const selected = useMemo(
    () => visibleConversations.find((conversation) => conversation.id === conversationId),
    [conversationId, visibleConversations],
  );

  useEffect(() => {
    if (selected && !selected.request && selected.unread > 0) markConversationRead(selected.id);
  }, [selected, markConversationRead]);

  useEffect(() => {
    setDraft('');
  }, [conversationId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [conversationId, selected?.messages.length]);

  const requests = visibleConversations.filter((conversation) => conversation.request);
  const regular = visibleConversations.filter((conversation) => !conversation.request);
  const needle = query.trim().toLowerCase();

  const matchesSearch = (conversation: Conversation) =>
    !needle || conversation.title.toLowerCase().includes(needle) || (conversation.messages[conversation.messages.length - 1]?.text ?? '').toLowerCase().includes(needle);

  const matchesTab = (conversation: Conversation) => {
    if (tab === 'sathi') return conversation.kind === 'dm';
    if (tab === 'circle') return conversation.kind === 'circle' || conversation.kind === 'group';
    return true;
  };

  const filteredRequests = requests.filter((conversation) => matchesSearch(conversation) && tab !== 'circle');
  const filteredRegular = regular.filter((conversation) => matchesSearch(conversation) && matchesTab(conversation));

  const chatLayers = useMemo(() => {
    if (!state || !activeLayer) return [];
    const ownIds = new Set(state.layers.filter((layer) => layer.isOwn).map((layer) => layer.id));
    return state.layers
      .filter(
        (layer) =>
          !ownIds.has(layer.id) &&
          layer.modeKind !== 'secret' &&
          !state.blockedLayerIds.includes(layer.id) &&
          !state.mutedLayerIds.includes(layer.id),
      )
      .sort((a, b) => {
        const aFollow = state.followingLayerIds.includes(a.id) ? 0 : 1;
        const bFollow = state.followingLayerIds.includes(b.id) ? 0 : 1;
        return aFollow - bFollow || b.followers - a.followers;
      })
      .filter((layer) => {
        const search = layerSearch.trim().toLowerCase();
        return !search || layer.name.toLowerCase().includes(search) || layer.handle.toLowerCase().includes(search);
      });
  }, [layerSearch, state, activeLayer]);

  if (!state || !activeLayer) return null;

  const modeKind = activeMode?.kind ?? 'friends';
  const modeMeta = modeAccent(activeMode?.accent);
  const modeKindMeta = MODE_KIND_META[modeKind] ?? MODE_KIND_META.custom;

  if (modeKind === 'secret') {
    return (
      <div className="mx-auto max-w-xl">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-3xl shadow-xl">
            {activeMode?.icon ?? '🎭'}
          </span>
          <h2 className="mt-4 font-display text-xl font-extrabold text-cream">Secret mode mein named Chat nahi hoti</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            Anonymous mode mein aapki koi pehchaan aur inbox nahi hoti — na aap kisi ko named message bhej sakte ho, na koi
            aapko. Baat karne ke liye Anonymous thread kholo, ya koi doosra mode on karo.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate('/gumnaam')}
              className="tap inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-slate-500 via-slate-600 to-slate-800 px-5 text-xs font-extrabold text-white hover:brightness-110"
            >
              🎭 Anonymous kholo
            </button>
            <ModeSwitcher variant="profile" />
          </div>
          <p className="mt-4 text-[10.5px] text-muted/70">
            Aapki baaki modes ki chats alag rehti hain — Secret mode unhe kabhi nahi dikhata.
          </p>
        </section>
      </div>
    );
  }

  const unreadTotal = visibleConversations.reduce((total, conversation) => total + conversation.unread, 0);
  const requestUnread = requests.reduce((total, conversation) => total + conversation.unread, 0);
  const tabs: Array<{ id: BaatTab; label: string; hint: string; count: number }> = [
    { id: 'sab', label: 'All', hint: 'All chats', count: regular.length },
    { id: 'sathi', label: 'Followers', hint: 'DMs', count: regular.filter((item) => item.kind === 'dm').length },
    { id: 'circle', label: 'Circle', hint: 'Group Chat', count: regular.filter((item) => item.kind !== 'dm').length },
  ];

  const openConversation = (id: string) => {
    setNewChatOpen(false);
    setLayerSearch('');
    navigate(`/baat/${id}`);
  };

  const startChatWithLayer = async (layerId: string) => {
    const id = await startConversationWithLayer(layerId);
    if (id) openConversation(id);
  };

  const submitMessage = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selected || selected.request) return;
    sendMessage(selected.id, text);
    setDraft('');
  };

  const sendQuickReply = (text: string) => {
    if (!selected || selected.request) return;
    sendMessage(selected.id, text);
  };

  return (
    <div className="mx-auto max-w-[1180px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]', modeMeta.border, modeMeta.chip)}>
            <span className={cn('grid size-4 place-items-center rounded bg-gradient-to-br text-[9px]', accentGradient(activeMode?.accent))}>
              {activeMode?.icon ?? '💬'}
            </span>
            {activeMode?.name ?? 'Friends'} · {modeKindMeta.label} mode
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="size-3.5 text-emerald-300" /> Sirf aapke aur unke beech. End-to-end privacy-first design.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className="tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-4 text-xs font-extrabold text-white shadow-[0_14px_34px_-14px_rgba(139,92,246,0.95)] hover:brightness-110"
        >
          <Plus className="size-4" /> Start New Chat
        </button>
      </div>

      <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border px-3.5 py-2.5 text-[11.5px] text-muted', modeMeta.border, modeMeta.soft)}>
        <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-sm', accentGradient(activeMode?.accent))}>
          {activeMode?.icon ?? '🌙'}
        </span>
        <span>
          Aap abhi <span className="font-extrabold text-cream">{activeLayer.name}</span> ({activeLayer.handle}) ki pehchaan se
          baat kar rahe ho — <span className="font-bold text-cream">{activeMode?.name ?? 'Friends'}</span> mode.
        </span>
        <span className="flex items-center gap-1 text-[10.5px] text-muted/75 sm:ml-auto">
          <ShieldCheck className="size-3.5 text-emerald-300" /> Doosre modes ki chats yahan nahi dikhti.
        </span>
      </div>

      <div className="surface-card grid min-h-[calc(100dvh-230px)] overflow-hidden rounded-[28px] p-0 lg:h-[calc(100dvh-190px)] lg:max-h-[820px] lg:min-h-[580px] lg:grid-cols-[330px_minmax(0,1fr)]">
        <aside
          className={cn(
            'flex min-h-0 min-w-0 flex-col border-white/[0.06] lg:flex lg:border-r',
            selected ? 'hidden' : 'flex',
          )}
          aria-label="Chat list"
        >
          <div className="space-y-3 border-b border-white/[0.06] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Chat ya naam dhoondo..."
                aria-label="Chat search karo"
                className="h-10 w-full rounded-xl border border-white/[0.07] bg-white/[0.035] pl-9 pr-9 text-xs text-cream placeholder:text-muted/60 transition focus:border-primary/45"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Search saaf karo"
                  className="tap absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-white/[0.07] text-muted hover:text-cream"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-black/20 p-1">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-pressed={tab === item.id}
                  className={cn(
                    'tap flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition',
                    tab === item.id ? 'bg-white/[0.1] text-cream' : 'text-muted hover:text-cream',
                  )}
                >
                  {item.label}
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-extrabold', tab === item.id ? 'bg-primary/25 text-primary-soft' : 'bg-white/[0.06] text-muted')}>
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
            {requests.length > 0 && (
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-200/85">
                <Inbox className="size-3.5" /> {requests.length} Message Request{requests.length > 1 ? 's' : ''} — pehle accept karo, phir reply.
              </p>
            )}
          </div>

          <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto">
            {filteredRequests.length > 0 && (
              <div className="px-3 pt-3">
                <p className="px-1 pb-1.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-amber-200/75">
                  Message Requests {requestUnread > 0 ? `· ${requestUnread} nayi` : ''}
                </p>
                <div className="space-y-1">
                  {filteredRequests.map((conversation) => (
                    <ConversationRow
                      key={conversation.id}
                      conversation={conversation}
                      active={conversation.id === conversationId}
                      onClick={() => openConversation(conversation.id)}
                    />
                  ))}
                </div>
                <div className="my-3 border-t border-white/[0.06]" />
              </div>
            )}

            {filteredRegular.length === 0 && filteredRequests.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-white/[0.05] text-muted">
                  <MessageCircle className="size-5" />
                </span>
                <p className="text-sm font-bold text-cream">{needle ? 'Koi Chat nahi mili' : 'Is tab mein koi Chat nahi'}</p>
                <p className="max-w-[220px] text-[11.5px] leading-relaxed text-muted">
                  {needle ? 'Koi aur naam ya keyword try karo.' : 'Start New Chat ya kisi follower ko message bhejo.'}
                </p>
                <button
                  type="button"
                  onClick={() => setNewChatOpen(true)}
                  className="tap inline-flex items-center gap-1.5 rounded-xl bg-primary/15 px-3.5 py-2 text-[11px] font-bold text-primary-soft hover:bg-primary/25"
                >
                  <Plus className="size-3.5" /> Message Request
                </button>
              </div>
            ) : (
              <div className="space-y-1 p-2">
                {filteredRegular.map((conversation) => (
                  <ConversationRow
                    key={conversation.id}
                    conversation={conversation}
                    active={conversation.id === conversationId}
                    onClick={() => openConversation(conversation.id)}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-white/[0.06] px-4 py-3 text-[10.5px] text-muted">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-300" />
            <span>
              {state.privacy.readReceipts ? 'Read receipts ON hain' : 'Read receipts OFF hain'} · {unreadTotal} unread
            </span>
            <button type="button" onClick={() => navigate('/nijta')} className="ml-auto shrink-0 font-bold text-primary-soft hover:text-cream">
              Privacy
            </button>
          </div>
        </aside>

        <section
          className={cn(
            'min-h-0 min-w-0 flex-col lg:flex',
            selected ? 'flex' : 'hidden lg:flex',
          )}
          aria-label="Chat"
        >
          {selected ? (
            <ChatPane
              conversation={selected}
              scrollRef={scrollRef}
              draft={draft}
              setDraft={setDraft}
              onSubmit={submitMessage}
              onQuickReply={sendQuickReply}
              onBack={() => navigate('/baat')}
              onAccept={() => acceptRequest(selected.id)}
              onDecline={() => {
                declineRequest(selected.id);
                navigate('/baat');
              }}
              onOpenCircle={(circleId) => navigate(`/circle/${circleId}`)}
              onOpenLayer={(layerId) => {
                const layer = state.layers.find((item) => item.id === layerId);
                if (layer) navigate(`/roop/${layer.handle.replace('@', '')}`);
              }}
            />
          ) : (
            <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-4 px-6 text-center">
              <span className="grid size-16 place-items-center rounded-[24px] bg-gradient-to-br from-primary/25 to-sky/15 text-primary-soft">
                <MessageCircle className="size-7" />
              </span>
              <div>
                <h3 className="font-display text-xl font-extrabold text-cream">{conversationId ? 'Ye Chat nahi mili' : 'Apni Chat chuno'}</h3>
                <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted pretty">
                  {conversationId
                    ? 'Ho sakta hai request decline ho gayi ho ya Chat delete ho gayi ho. Start New Chat.'
                    : 'Left se koi chat kholo, ya kisi follower ko message bhejo. Circle wali group chat bhi yahin milti hai.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="tap inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-xs font-extrabold text-white hover:bg-primary-strong"
              >
                <Plus className="size-4" /> Start New Chat
              </button>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={newChatOpen}
        onClose={() => {
          setNewChatOpen(false);
          setLayerSearch('');
        }}
        title="Start New Chat"
        subtitle={`Chat shuru karne wali identity: ${activeLayer.name} (${activeLayer.handle}) · ${activeMode?.name ?? 'Friends'} mode. Jo aapko follow nahi karte, unhe Message Request jaati hai.`}
        size="md"
      >
        <div className="px-5 py-4 sm:px-6">
          <div className="mb-3 flex items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-[11.5px] text-muted">
            <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="sm" />
            <span className="min-w-0 flex-1">
              Ye chat <span className="font-bold text-cream">{activeLayer.name}</span> ki pehchaan se shuru hogi · sirf{' '}
              <span className="font-bold text-cream">{activeMode?.name ?? 'Friends'}</span> mode mein dikhegi.
            </span>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={layerSearch}
              onChange={(event) => setLayerSearch(event.target.value)}
              placeholder="Profile ka naam ya handle dhoondo..."
              aria-label="Profile dhoondo"
              className="h-11 w-full rounded-xl border border-white/[0.07] bg-white/[0.035] pl-9 pr-4 text-sm text-cream placeholder:text-muted/60 focus:border-primary/45"
            />
          </div>
          <div className="mt-3 max-h-[380px] space-y-1 overflow-y-auto pr-1">
            {chatLayers.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <span className="grid size-11 place-items-center rounded-2xl bg-white/[0.05] text-muted">
                  <UsersRound className="size-5" />
                </span>
                <p className="text-sm font-bold text-cream">Koi Profile nahi mila</p>
                <p className="max-w-xs text-xs text-muted">Koi aur naam try karo, ya pehle Discover se naye log jodo.</p>
              </div>
            ) : (
              chatLayers.map((layer) => {
                const following = state.followingLayerIds.includes(layer.id);
                const existing = state.conversations.find(
                  (conversation) =>
                    conversation.kind === 'dm' && conversation.layerId === layer.id && conversation.myLayerId === activeLayer.id,
                );
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => startChatWithLayer(layer.id)}
                    className="tap flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition hover:bg-white/[0.05]"
                  >
                    <Avatar name={layer.name} gradient={layer.avatarGradient} initials={layer.initials} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-cream">
                        <span className="truncate">{layer.name}</span>
                        {layer.verifiedCampus && <span className="shrink-0 text-[10px] text-sky-300">✓</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted">
                        {layer.handle} · {following ? 'Following' : 'Naya Profile'}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold',
                        existing?.request
                          ? 'bg-amber-400/15 text-amber-200'
                          : existing
                            ? 'bg-white/[0.06] text-muted'
                            : following
                              ? 'bg-primary/15 text-primary-soft'
                              : 'bg-sky-400/10 text-sky-200',
                      )}
                    >
                      {existing?.request ? 'Request' : existing ? 'Kholo' : following ? <><UserPlus className="size-3" /> Chat</> : 'Message Request'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3 text-[11px] leading-relaxed text-muted">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-emerald-300" />
            {modeKind === 'friends'
              ? 'Group Chat aapke Circle se banti hai — Circle banao aur uske members ke saath private group chat shuru karo.'
              : 'Is mode mein sirf DM chats hoti hain. Group Chat sirf Friends mode ke Circles mein milti hai.'}
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ConversationRow({ conversation, active, onClick }: { conversation: Conversation; active: boolean; onClick: () => void }) {
  const { state } = useApp();
  const layer = conversation.layerId ? state?.layers.find((item) => item.id === conversation.layerId) : undefined;
  const last = conversation.messages[conversation.messages.length - 1];
  const isCircle = conversation.kind === 'circle' || conversation.kind === 'group';
  const online = layer?.isOwn && state?.privacy.onlineStatus ? false : conversation.online;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'tap flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition',
        active ? 'bg-primary/15 ring-1 ring-primary/25' : 'hover:bg-white/[0.045]',
      )}
    >
      {isCircle ? (
        <Avatar
          name={conversation.title}
          gradient={conversation.avatarGradient}
          emoji={conversation.emoji ?? '👥'}
          size="md"
        />
      ) : (
        <Avatar
          name={conversation.title}
          gradient={layer?.avatarGradient ?? conversation.avatarGradient}
          initials={layer?.initials}
          size="md"
          online={Boolean(online)}
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold text-cream">{conversation.title}</span>
          {conversation.request && (
            <span className="shrink-0 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-wide text-amber-200">
              Message Request
            </span>
          )}
          {isCircle && !conversation.request && (
            <span className="shrink-0 rounded-full bg-pink-400/10 px-1.5 py-0.5 text-[8.5px] font-bold text-pink-200">Group</span>
          )}
          <span className="ml-auto shrink-0 text-[9.5px] font-medium text-muted/70">{last ? timeAgo(last.createdAt) : 'Naya'}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 truncate text-[11.5px]', conversation.unread > 0 ? 'font-semibold text-cream/85' : 'text-muted')}>
            {last ? `${last.sender === 'me' ? 'Aap: ' : ''}${last.text}` : 'Message likho...'}
          </span>
          {conversation.unread > 0 && (
            <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-pink px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#2b0b1d]">
              {conversation.unread}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

interface ChatPaneProps {
  conversation: Conversation;
  scrollRef: RefObject<HTMLDivElement | null>;
  draft: string;
  setDraft: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onQuickReply: (text: string) => void;
  onBack: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onOpenCircle: (circleId: string) => void;
  onOpenLayer: (layerId: string) => void;
}

function ChatPane({
  conversation,
  scrollRef,
  draft,
  setDraft,
  onSubmit,
  onQuickReply,
  onBack,
  onAccept,
  onDecline,
  onOpenCircle,
  onOpenLayer,
}: ChatPaneProps) {
  const { state, activeLayer, activeMode } = useApp();
  if (!state || !activeLayer) return null;

  const layer = conversation.layerId ? state.layers.find((item) => item.id === conversation.layerId) : undefined;
  const circle = conversation.circleId ? state.circles.find((item) => item.id === conversation.circleId) : undefined;
  const isCircle = conversation.kind === 'circle' || conversation.kind === 'group';
  const online = conversation.online && !(layer?.isOwn && !state.privacy.onlineStatus);
  const wrongMode = Boolean(conversation.myLayerId && conversation.myLayerId !== activeLayer.id);
  const conversationModeLayer = conversation.myLayerId ? state.layers.find((item) => item.id === conversation.myLayerId) : undefined;
  const conversationMode = (state.lifeModes ?? []).find((mode) => mode.layerId === conversation.myLayerId);
  const activeModeMeta = modeAccent(activeMode?.accent);
  const subtitle = wrongMode
    ? 'Doosre mode ki Chat — bhejne ke liye wahi mode on karo'
    : conversation.request
      ? 'Message Request — pehle accept karo'
      : isCircle
        ? `${circle?.members.length ?? 0} members · Private Group Chat`
        : online
          ? 'Active Now'
          : (conversation.lastActive ?? 'Abhi online nahi');

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 border-b border-white/[0.06] px-3 py-3 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Chat list par wapas"
          className="tap grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-muted hover:text-cream lg:hidden"
        >
          <ArrowLeft className="size-4.5" />
        </button>
        {isCircle ? (
          <Avatar name={conversation.title} gradient={conversation.avatarGradient} emoji={conversation.emoji ?? '👥'} size="md" />
        ) : (
          <Avatar
            name={conversation.title}
            gradient={layer?.avatarGradient ?? conversation.avatarGradient}
            initials={layer?.initials}
            size="md"
            online={Boolean(online)}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate font-display text-[15px] font-extrabold text-cream">{conversation.title}</h2>
            {layer?.verifiedCampus && <span className="shrink-0 text-[10px] font-bold text-sky-300">✓</span>}
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-muted">
            {online && <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />}
            {subtitle}
          </p>
        </div>
        {isCircle && circle && (
          <button
            type="button"
            onClick={() => onOpenCircle(circle.id)}
            className="tap hidden shrink-0 items-center gap-1.5 rounded-full border border-pink-400/20 bg-pink-400/10 px-3 py-1.5 text-[10.5px] font-bold text-pink-200 hover:bg-pink-400/20 sm:inline-flex"
          >
            <LockKeyhole className="size-3" /> Circle kholo
          </button>
        )}
        {!isCircle && layer && (
          <button
            type="button"
            onClick={() => onOpenLayer(layer.id)}
            className="tap hidden shrink-0 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-[10.5px] font-bold text-muted hover:text-cream sm:inline-flex"
          >
            Profile dekho
          </button>
        )}
      </header>

      {wrongMode ? (
        <div className="mx-4 mt-4 rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] p-4 text-[12px] leading-relaxed text-amber-100 sm:mx-5">
          <p className="font-extrabold">Ye Chat {conversationMode?.name ?? 'doosre'} mode ki hai</p>
          <p className="mt-1">
            Isse {conversationModeLayer ? `${conversationModeLayer.name} (${conversationModeLayer.handle})` : 'doosri'} ki pehchaan
            se shuru kiya gaya tha. Galat identity se message na chala jaye, isliye yahan reply band hai — pehle{' '}
            <span className="font-bold">{conversationMode?.name ?? 'wahi'}</span> mode on karo.
          </p>
        </div>
      ) : (
      <div className={cn('mx-3 mt-3 flex items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-[10.5px] font-semibold sm:mx-5', activeModeMeta.border, activeModeMeta.soft)}>
        <span className={cn('grid size-4 place-items-center rounded bg-gradient-to-br text-[9px]', accentGradient(activeMode?.accent))}>
          {activeMode?.icon ?? '💬'}
        </span>
        <span className="text-muted">
          Bhej rahe ho as <span className="font-bold text-cream">{activeLayer.name}</span> ({activeLayer.handle}) ·{' '}
          <span className="font-bold text-cream">{activeMode?.name ?? 'Friends'}</span> mode se
        </span>
      </div>
      )}

      <div ref={scrollRef} className="thin-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5">
        {conversation.request && (
          <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-400/15 text-amber-200">
                <Inbox className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-cream">Message Request</p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                  <span className="font-bold text-cream">{conversation.title}</span> aapse Chat karna chahta hai. Accept karne se pehle soch lo — decline karne par unhe koi
                  notification nahi jaata.
                </p>
              </div>
            </div>
            <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onAccept}
                className="tap inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-extrabold text-white hover:bg-primary-strong"
              >
                <Check className="size-4" /> Accept karo
              </button>
              <button
                type="button"
                onClick={onDecline}
                className="tap inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] text-xs font-bold text-muted hover:border-rose-400/25 hover:text-rose-200"
              >
                <X className="size-4" /> Decline
              </button>
            </div>
          </div>
        )}

        {conversation.messages.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 text-center">
            <span className="grid size-14 place-items-center rounded-[22px] bg-primary/12 text-primary-soft">
              <MessageCircle className="size-6" />
            </span>
            <div>
              <p className="font-display text-base font-extrabold text-cream">{conversation.title} ke saath Chat shuru karo</p>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Aap abhi <span className="font-bold text-cream">{activeLayer.name}</span> Profile se baat kar rahe ho. Neeche se pehla message bhejo.
              </p>
            </div>
            {!conversation.request && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {QUICK_REPLIES.slice(0, 3).map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => onQuickReply(reply)}
                    className="tap rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-cream hover:border-primary/35 hover:bg-primary/10"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mx-auto w-fit rounded-full bg-white/[0.035] px-3 py-1 text-[10px] font-semibold text-muted/75">
              <LockKeyhole className="mr-1 inline size-3 text-emerald-300" /> Chat sirf aap dono ke beech private hai
            </div>
            {conversation.messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isGroup={isCircle}
                layer={layer}
                conversation={conversation}
              />
            ))}
          </>
        )}
      </div>

      {wrongMode ? (
        <div className="flex shrink-0 items-center justify-center gap-2 border-t border-white/[0.06] bg-black/15 px-4 py-3.5 text-[11.5px] font-medium text-amber-100">
          <LockKeyhole className="size-3.5" /> Wrong-mode send rok diya gaya — pehle {conversationMode?.name ?? 'wahi'} mode on karo.
        </div>
      ) : conversation.request ? (
        <div className="flex shrink-0 items-center justify-center gap-2 border-t border-white/[0.06] bg-black/15 px-4 py-3.5 text-[11.5px] font-medium text-muted">
          <LockKeyhole className="size-3.5 text-amber-200" /> Reply bhejne ke liye pehle Message Request accept karo.
        </div>
      ) : (
        <div className="shrink-0 border-t border-white/[0.06] bg-black/15 px-3 py-3 sm:px-4">
          {conversation.messages.length > 0 && (
            <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
              {QUICK_REPLIES.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  onClick={() => onQuickReply(reply)}
                  className="tap shrink-0 rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[10.5px] font-semibold text-muted hover:border-primary/30 hover:text-cream"
                >
                  {reply}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <Avatar name={activeLayer.name} gradient={activeLayer.avatarGradient} initials={activeLayer.initials} size="sm" className="hidden sm:block" />
            <div className="relative min-w-0 flex-1">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={isCircle ? `Group Chat mein likho as ${activeLayer.name}...` : `Message likho as ${activeLayer.name}...`}
                aria-label="Message likho"
                maxLength={1000}
                className="h-11 w-full rounded-2xl border border-white/[0.08] bg-white/[0.045] pl-4 pr-12 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/45 focus:bg-white/[0.06]"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Message bhejo"
                className={cn(
                  'tap absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full transition',
                  draft.trim() ? 'bg-primary text-white hover:bg-primary-strong' : 'text-muted/35',
                )}
              >
                <Send className="size-3.5" />
              </button>
            </div>
          </form>
          <p className="mt-1.5 pl-1 text-[10px] text-muted/65">
            {state.privacy.readReceipts ? 'Read receipts ON hain — samne wale ko aapka “Seen” dikhega.' : 'Read receipts OFF hain — samne wale ko sirf “Pahuncha” dikhega.'}
          </p>
        </div>
      )}
    </>
  );
}

function MessageBubble({
  message,
  isGroup,
  layer,
  conversation,
}: {
  message: Message;
  isGroup: boolean;
  layer?: { name: string; avatarGradient: string; initials: string };
  conversation: Conversation;
}) {
  const { state, activeLayer, openReport } = useApp();
  if (!state || !activeLayer) return null;
  const isMine = message.sender === 'me';
  const senderLayer = message.senderLayerId ? state.layers.find((item) => item.id === message.senderLayerId) : undefined;
  const senderName = isMine ? (message.senderName ?? activeLayer.name) : (message.senderName ?? senderLayer?.name ?? layer?.name ?? conversation.title);
  const senderGradient = isMine ? activeLayer.avatarGradient : (senderLayer?.avatarGradient ?? layer?.avatarGradient ?? conversation.avatarGradient);
  const senderInitials = isMine ? activeLayer.initials : senderLayer?.initials;
  const statusLabel = state.privacy.readReceipts
    ? message.status === 'dekha'
      ? 'Seen'
      : message.status === 'gaya'
        ? 'Bhej diya'
        : 'Pahuncha'
    : 'Bhej diya';

  return (
    <div className={cn('flex items-end gap-2', isMine ? 'justify-end' : 'justify-start')}>
      {!isMine && isGroup && (
        <Avatar name={senderName} gradient={senderGradient} initials={senderInitials} size="xs" className="mb-0.5" />
      )}
      <div className={cn('max-w-[82%] sm:max-w-[72%]', isMine && 'flex flex-col items-end')}>
        {isGroup && !isMine && <p className="mb-1 pl-1 text-[10px] font-bold text-muted">{senderName}</p>}
        {isGroup && isMine && <p className="mb-1 pr-1 text-[10px] font-bold text-primary-soft">Aap · {senderName}</p>}
        <div
          className={cn(
            'rounded-[20px] px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-sm',
            isMine
              ? 'rounded-br-md bg-gradient-to-br from-primary-strong to-primary text-white'
              : 'rounded-bl-md border border-white/[0.06] bg-white/[0.055] text-cream',
          )}
        >
          <p className="whitespace-pre-wrap break-words pretty">{message.text}</p>
        </div>
        <div className={cn('mt-1 flex items-center gap-1 px-1 text-[9.5px] font-medium text-muted/70', isMine ? 'justify-end' : 'justify-start')}>
          <span>{formatClock(message.createdAt)}</span>
          {isMine && (
            <>
              <span>·</span>
              {state.privacy.readReceipts && message.status === 'dekha' ? (
                <CheckCheck className="size-3 text-sky-300" />
              ) : (
                <Check className="size-3" />
              )}
              <span title={state.privacy.readReceipts ? 'Read receipts on hain' : 'Read receipts off hain — isliye sirf “Bhej diya” dikhta hai'}>{statusLabel}</span>
            </>
          )}
        </div>
        {!isMine && (
          <button
            type="button"
            onClick={() =>
              openReport({
                targetType: 'message',
                targetId: message.id,
                label: `${senderName} ka message: ${message.text.slice(0, 60)}${message.text.length > 60 ? '…' : ''}`,
              })
            }
            aria-label="Is message ko report karo"
            title="Report karo"
            className="tap mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold text-muted/55 transition hover:bg-white/[0.06] hover:text-rose-200"
          >
            <Flag className="size-2.5" /> Report
          </button>
        )}
      </div>
    </div>
  );
}
