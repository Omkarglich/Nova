import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Loader2,
  LockKeyhole,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { EmptyState } from '../components/ui/EmptyState';
import { cn, timeAgo } from '../lib/utils';
import type { ModerationAction, ReportRecord, ReportStatus, ReportTargetType } from '../types';

type ReportFilter = 'all' | ReportStatus;

const TARGET_LABEL: Record<ReportTargetType, string> = {
  post: 'Post',
  comment: 'Comment',
  story: 'Story',
  layer: 'Profile',
  thread: 'Anonymous thread',
  reply: 'Anonymous reply',
  message: 'Chat message',
};

const STATUS_META: Record<
  ReportStatus,
  { label: string; tone: string; badge: string; icon: typeof Clock }
> = {
  open: {
    label: 'Open',
    tone: 'bg-amber-400/15 text-amber-300',
    badge: 'bg-amber-400/15 text-amber-200',
    icon: Clock,
  },
  reviewing: {
    label: 'Reviewing',
    tone: 'bg-sky-400/15 text-sky-300',
    badge: 'bg-sky-400/15 text-sky-200',
    icon: Eye,
  },
  resolved: {
    label: 'Resolved',
    tone: 'bg-emerald-400/15 text-emerald-300',
    badge: 'bg-emerald-400/15 text-emerald-200',
    icon: CheckCircle2,
  },
  dismissed: {
    label: 'Dismissed',
    tone: 'bg-white/[0.06] text-muted',
    badge: 'bg-white/[0.07] text-muted',
    icon: XCircle,
  },
};

const FILTERS: Array<{ id: ReportFilter; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'reviewing', label: 'Reviewing' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'dismissed', label: 'Dismissed' },
  { id: 'all', label: 'Sab' },
];

function SnapshotBlock({ report }: { report: ReportRecord }) {
  const snapshot = report.snapshot;
  if (!snapshot) return null;

  const hasAuthorIdentity = Boolean(snapshot.authorName || snapshot.authorHandle);
  const missing = snapshot.existing === false;

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Report ke waqt ka snapshot</p>
        {missing && (
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9.5px] font-bold text-muted">
            Content ab nahi hai
          </span>
        )}
      </div>

      {missing ? (
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          Report ke waqt content ka snapshot save nahi ho paya — ho sakta hai content pehle hi delete ho chuka ho.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-muted">
            {hasAuthorIdentity && (
              <span className="rounded-full bg-white/[0.05] px-2 py-0.5">
                Author:{' '}
                <span className="text-cream">{snapshot.authorName ?? snapshot.authorHandle}</span>
                {snapshot.authorName && snapshot.authorHandle ? ` ${snapshot.authorHandle}` : ''}
              </span>
            )}
            {snapshot.authorAlias && (
              <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
                Alias: <span className="font-extrabold">{snapshot.authorAlias}</span> · anonymous
              </span>
            )}
            {snapshot.tag && <span className="rounded-full bg-white/[0.05] px-2 py-0.5">#{snapshot.tag}</span>}
          </div>

          {snapshot.title && (
            <p className="font-display text-[15px] font-extrabold leading-snug text-cream">{snapshot.title}</p>
          )}
          {snapshot.tagline && <p className="text-[11.5px] font-semibold text-primary-soft">{snapshot.tagline}</p>}
          {snapshot.text ? (
            <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-cream/90">{snapshot.text}</p>
          ) : (
            <p className="text-[11.5px] italic text-muted/70">Koi text nahi tha.</p>
          )}
          {snapshot.imageUrl && (
            <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-black/30">
              <img
                src={snapshot.imageUrl}
                alt="Reported media ka snapshot"
                loading="lazy"
                className="max-h-56 w-full object-contain"
              />
            </div>
          )}
          {snapshot.videoUrl && (
            <video
              src={snapshot.videoUrl}
              controls
              preload="none"
              playsInline
              className="max-h-56 w-full rounded-xl border border-white/[0.07] bg-black object-contain"
            />
          )}
        </div>
      )}
    </div>
  );
}

interface ReportCardProps {
  report: ReportRecord;
  reporterName: string;
  reporterHandle?: string;
}

function ReportCard({ report, reporterName, reporterHandle }: ReportCardProps) {
  const { reviewReport } = useApp();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<ModerationAction | null>(null);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  const statusMeta = STATUS_META[report.status];
  const StatusIcon = statusMeta.icon;
  const isClosed = report.status === 'resolved' || report.status === 'dismissed';
  const canRemove = report.targetType !== 'layer';
  const targetLabel = TARGET_LABEL[report.targetType];

  const run = async (action: ModerationAction) => {
    if (busy) return;
    setBusy(action);
    setError('');
    const result = await reviewReport(report.id, action, isClosed ? '' : note);
    setBusy(null);
    if (!result.ok) {
      setError(result.error ?? 'Moderation action nahi hua. Dobara try karo.');
      return;
    }
    setConfirmRemove(false);
  };

  return (
    <article className="surface-card rounded-[24px] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', statusMeta.tone)}>
            <StatusIcon className="size-4.5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-cream">
                {targetLabel}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em]',
                  statusMeta.badge,
                )}
              >
                {statusMeta.label}
              </span>
            </div>
            <h3 className="mt-1 break-words text-[13.5px] font-extrabold leading-snug text-cream">{report.reason}</h3>
            <p className="mt-0.5 text-[10.5px] font-medium text-muted">
              Reporter: {reporterName}
              {reporterHandle ? ` (${reporterHandle})` : ''} · {timeAgo(report.createdAt)}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 text-[9.5px] font-bold text-muted/80" title={report.id}>
          <Flag className="size-3" /> Report
        </span>
      </div>

      {report.note && (
        <div className="mt-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/70">Reporter ki detail</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-cream/90">{report.note}</p>
        </div>
      )}

      <div className="mt-3">
        <SnapshotBlock report={report} />
      </div>

      {isClosed && (
        <div className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
          <p className="text-[11.5px] font-extrabold text-cream">
            Report {statusMeta.label.toLowerCase()}
            {report.reviewedAt ? ` · ${timeAgo(report.reviewedAt)}` : ''}
          </p>
          {report.resolutionNote && (
            <p className="mt-1 whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-muted">
              Moderator note: {report.resolutionNote}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-white/[0.06] pt-3.5">
        {!isClosed && (
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              <span>Moderator note (optional)</span>
              <span className="font-semibold tracking-normal text-muted/55">{note.length}/500</span>
            </span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, 500))}
              rows={2}
              maxLength={500}
              disabled={Boolean(busy)}
              placeholder="Kya dekha, kaunsa rule lagu hua, kya action liya..."
              className="w-full resize-y rounded-xl border border-white/[0.08] bg-white/[0.035] px-3.5 py-2.5 text-[12px] leading-relaxed text-cream placeholder:text-muted/45 focus:border-primary/50 disabled:opacity-60"
            />
          </label>
        )}

        {!isClosed && !canRemove && (
          <p className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-sky-400/15 bg-sky-400/[0.05] px-3 py-2 text-[10.5px] leading-relaxed text-sky-100/90">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-sky-300" />
            <span>Profile ko is queue se delete nahi kiya ja sakta — resolve ya dismiss karo. Profile par alag action lene ke liye Supabase dashboard use karo.</span>
          </p>
        )}

        {error && (
          <p role="alert" className="mt-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium leading-relaxed text-rose-200">
            {error}
          </p>
        )}

        {!isClosed && (
          <div className="mt-3 flex flex-wrap gap-2">
            {report.status !== 'reviewing' && (
              <button
                type="button"
                onClick={() => void run('reviewing')}
                disabled={Boolean(busy)}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/[0.08] px-3.5 text-[11.5px] font-bold text-sky-100 hover:bg-sky-400/[0.15] disabled:cursor-wait disabled:opacity-55"
              >
                {busy === 'reviewing' ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}
                {busy === 'reviewing' ? 'Reviewing mein...' : 'Reviewing mein daalo'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void run('resolve')}
              disabled={Boolean(busy)}
              className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] px-3.5 text-[11.5px] font-bold text-emerald-100 hover:bg-emerald-400/[0.15] disabled:cursor-wait disabled:opacity-55"
            >
              {busy === 'resolve' ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
              {busy === 'resolve' ? 'Resolve ho raha hai...' : 'Resolve karo'}
            </button>
            <button
              type="button"
              onClick={() => void run('dismiss')}
              disabled={Boolean(busy)}
              className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 text-[11.5px] font-bold text-muted hover:bg-white/[0.07] hover:text-cream disabled:cursor-wait disabled:opacity-55"
            >
              {busy === 'dismiss' ? <Loader2 className="size-3.5 animate-spin" /> : <XCircle className="size-3.5" />}
              {busy === 'dismiss' ? 'Dismiss ho raha hai...' : 'Dismiss karo'}
            </button>
            {canRemove && !confirmRemove && (
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                disabled={Boolean(busy)}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-3.5 text-[11.5px] font-bold text-rose-200 hover:bg-rose-500/[0.16] disabled:cursor-wait disabled:opacity-55"
              >
                <Trash2 className="size-3.5" /> Content remove karo
              </button>
            )}
          </div>
        )}

        {!isClosed && confirmRemove && (
          <div className="mt-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-3.5">
            <p className="flex items-start gap-2 text-[11.5px] font-extrabold text-rose-100">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-300" />
              Pakka {targetLabel.toLowerCase()} remove karna hai?
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-rose-100/80">
              Ye content hamesha ke liye delete ho jayega aur isi content ki baaki open reports bhi resolve mark ho jayengi. Ye wapas nahi aayega.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void run('remove')}
                disabled={Boolean(busy)}
                className="tap inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 text-[11.5px] font-extrabold text-white hover:bg-rose-400 disabled:cursor-wait disabled:opacity-60"
              >
                {busy === 'remove' ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                {busy === 'remove' ? 'Remove ho raha hai...' : 'Haan, remove karo'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                disabled={Boolean(busy)}
                className="tap inline-flex h-9 items-center rounded-xl border border-white/[0.09] bg-white/[0.035] px-3.5 text-[11.5px] font-bold text-cream hover:bg-white/[0.07] disabled:opacity-55"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {isClosed && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => void run('reviewing')}
              disabled={Boolean(busy)}
              className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/[0.08] px-3.5 text-[11.5px] font-bold text-sky-100 hover:bg-sky-400/[0.15] disabled:cursor-wait disabled:opacity-55"
            >
              {busy === 'reviewing' ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}
              {busy === 'reviewing' ? 'Wapas la rahe hain...' : 'Wapas reviewing mein daalo'}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export function ModerationPage() {
  const { state } = useApp();
  const [filter, setFilter] = useState<ReportFilter>('open');

  const allReports = state?.reports ?? [];

  const visibleReports = useMemo(() => {
    const order: Record<ReportStatus, number> = { open: 0, reviewing: 1, resolved: 2, dismissed: 3 };
    const sorted = [...allReports].sort(
      (a, b) => order[a.status] - order[b.status] || b.createdAt - a.createdAt,
    );
    return filter === 'all' ? sorted : sorted.filter((report) => report.status === filter);
  }, [allReports, filter]);

  if (!state) return null;

  if (!state.account.isModerator) {
    return (
      <div className="mx-auto max-w-lg py-8 sm:py-12">
        <section className="surface-card rounded-[28px] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-[22px] bg-amber-400/15 text-amber-300">
            <LockKeyhole className="size-6" />
          </span>
          <h1 className="mt-4 font-display text-xl font-extrabold tracking-tight text-cream sm:text-2xl">
            Ye queue sirf moderators ke liye hai
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-muted">
            Aapke Account ke paas moderation permission nahi hai. Agar aap moderator ho, toh Supabase mein apne Profile par{' '}
            <span className="font-bold text-cream">is_moderator = true</span> set karwao aur dobara login karo.
          </p>
          <Link
            to="/"
            className="tap mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-xs font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110"
          >
            <ArrowLeft className="size-4" /> Home par wapas jao
          </Link>
        </section>
      </div>
    );
  }

  const countFor = (status: ReportStatus) => allReports.filter((report) => report.status === status).length;
  const openCount = countFor('open');
  const reviewingCount = countFor('reviewing');
  const resolvedCount = countFor('resolved');
  const dismissedCount = countFor('dismissed');

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-br from-[#2a1d2f] via-[#151527] to-[#101c2c] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-rose-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-amber-200">
                <ShieldAlert className="size-3" /> Moderation · Sirf moderators
              </span>
            </div>
            <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-cream sm:text-[32px] balance">
              Report review <span className="text-gradient">queue.</span>
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted pretty">
              User reports yahan aati hain. Har report ke saath report ke waqt ka snapshot dikhta hai, isliye author baad mein edit ya delete kare toh bhi review ho sakta hai. Anonymous threads aur replies ki asli pehchaan moderator ko bhi nahi dikhti.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              to="/"
              className="tap inline-flex h-11 items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-4 text-xs font-bold text-cream hover:bg-white/[0.08]"
            >
              <ArrowLeft className="size-4 text-amber-300" /> Home
            </Link>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(
            [
              ['Open', openCount, 'Abhi dekhne hain', 'text-amber-200', 'bg-amber-400/15 text-amber-300'],
              ['Reviewing', reviewingCount, 'Check chal raha hai', 'text-sky-200', 'bg-sky-400/15 text-sky-300'],
              ['Resolved', resolvedCount, 'Action ho gaya', 'text-emerald-200', 'bg-emerald-400/15 text-emerald-300'],
              ['Dismissed', dismissedCount, 'Rule nahi tuta', 'text-cream', 'bg-white/[0.07] text-muted'],
            ] as const
          ).map(([label, value, hint, tone, iconTone]) => (
            <div key={label} className="rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className={cn('grid size-7 place-items-center rounded-lg', iconTone)}>
                  {label === 'Open' && <Clock className="size-3.5" />}
                  {label === 'Reviewing' && <Eye className="size-3.5" />}
                  {label === 'Resolved' && <CheckCircle2 className="size-3.5" />}
                  {label === 'Dismissed' && <XCircle className="size-3.5" />}
                </span>
                <span className={cn('font-display text-2xl font-extrabold leading-none', tone)}>{value}</span>
              </div>
              <p className="mt-2 text-[11.5px] font-extrabold text-cream">{label}</p>
              <p className="text-[10px] font-medium text-muted/75">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.025] p-1.5">
        {FILTERS.map((item) => {
          const count = item.id === 'all' ? allReports.length : countFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={cn(
                'tap inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-bold transition sm:text-xs',
                filter === item.id ? 'bg-white/[0.1] text-cream shadow-sm' : 'text-muted hover:text-cream',
              )}
            >
              {item.label}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[9px] font-extrabold',
                  filter === item.id ? 'bg-amber-400/20 text-amber-200' : 'bg-white/[0.06] text-muted',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {visibleReports.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="size-6" />}
          title={filter === 'open' ? 'Koi open report nahi hai 🎉' : 'Is filter mein koi report nahi hai'}
          text={
            filter === 'open'
              ? 'Abhi review karne ke liye koi nayi report pending nahi hai. Nayi report aate hi yahan dikhegi aur queue realtime mein update hogi.'
              : 'Doosra filter chuno ya “Sab” par click karke saari reports dekho.'
          }
          action={
            filter !== 'all' ? (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="tap inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white hover:bg-primary-strong"
              >
                Saari reports dekho
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const reporter = state.layers.find((layer) => layer.id === report.reporterLayerId);
            return (
              <ReportCard
                key={report.id}
                report={report}
                reporterName={reporter?.name ?? 'Profile'}
                reporterHandle={reporter?.handle}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
