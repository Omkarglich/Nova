import { useEffect, useMemo, useState } from 'react';
import { Check, Flag, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from './ui/Modal';
import { cn } from '../lib/utils';
import type { ReportTargetType } from '../types';

const REASON_OPTIONS = [
  'Harassment or bullying',
  'Fake Profile or impersonation',
  'Spam or scam',
  'False or misleading information',
  'Personal info shared without permission',
  'Wrong / NSFW content',
  'Threats or hate speech',
];

const TARGET_LABEL: Record<ReportTargetType, string> = {
  post: 'Post',
  comment: 'Comment',
  story: 'Story',
  layer: 'Profile',
  thread: 'Anonymous thread',
  reply: 'Anonymous reply',
  message: 'Chat message',
};

const MAX_NOTE = 1000;

export function ReportModal() {
  const { state, activeLayer, reportTarget, closeReport, createReport } = useApp();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const targetKey = reportTarget ? `${reportTarget.targetType}:${reportTarget.targetId}` : '';

  useEffect(() => {
    if (!reportTarget) return;
    setReason('');
    setNote('');
    setError('');
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  const alreadyReported = useMemo(() => {
    if (!state || !activeLayer || !reportTarget) return false;
    return (state.reports ?? []).some(
      (item) =>
        item.reporterLayerId === activeLayer.id &&
        item.targetType === reportTarget.targetType &&
        item.targetId === reportTarget.targetId &&
        item.status !== 'dismissed',
    );
  }, [state, activeLayer, reportTarget]);

  if (!reportTarget) return null;

  const close = () => {
    if (busy) return;
    closeReport();
  };

  const submit = async () => {
    if (busy || alreadyReported) return;
    if (!reason.trim() && !note.trim()) {
      setError('Choose a reason for the report or write details below.');
      return;
    }
    const finalReason = (reason.trim() || note.trim()).slice(0, 80);
    setBusy(true);
    setError('');
    const result = await createReport({ target: reportTarget, reason: finalReason, note });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Could not send the report. Please try again.');
      return;
    }
    closeReport();
  };

  return (
    <Modal
      open={Boolean(reportTarget)}
      onClose={close}
      title="Send report"
      subtitle="Moderators and the NOVA team will review this content. Your identity is visible with the report, but the person whose content you reported will not be told your name."
      size="md"
    >
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
        <div className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-400/15 text-rose-200">
            <Flag className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted/75">
              {TARGET_LABEL[reportTarget.targetType]} is being reported
            </p>
            <p className="mt-1 break-words text-[13px] font-extrabold text-cream">
              {reportTarget.label || `${TARGET_LABEL[reportTarget.targetType]} content`}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted">
              <ShieldCheck className="size-3 text-emerald-300" />
              Reporter identity: {activeLayer?.name ?? 'Your active Profile'} ({activeLayer?.handle ?? ''})
            </p>
          </div>
        </div>

        {alreadyReported ? (
          <>
            <div className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] p-3.5 text-[12px] leading-relaxed text-amber-100">
              <p className="font-extrabold">You have already reported this content</p>
              <p className="mt-1">A moderator is reviewing it. You do not need to send the report again.</p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={close}
                className="tap inline-flex h-10 items-center justify-center rounded-xl bg-white/[0.06] px-4 text-[12.5px] font-bold text-cream hover:bg-white/[0.1]"
              >
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">What is the problem?</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {REASON_OPTIONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setReason(item);
                        setError('');
                      }}
                      aria-pressed={selected}
                      className={cn(
                        'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold transition',
                        selected
                          ? 'border-primary/55 bg-primary/12 text-cream'
                          : 'border-white/[0.07] bg-white/[0.03] text-muted hover:border-white/[0.14] hover:text-cream',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-4 shrink-0 place-items-center rounded-full border',
                          selected ? 'border-primary bg-primary text-white' : 'border-white/20',
                        )}
                      >
                        {selected && <Check className="size-2.5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                <span>More details (optional)</span>
                <span className="font-medium normal-case tracking-normal text-muted/65">
                  {note.length}/{MAX_NOTE}
                </span>
              </span>
              <textarea
                value={note}
                onChange={(event) => {
                  setNote(event.target.value.slice(0, MAX_NOTE));
                  setError('');
                }}
                rows={3}
                maxLength={MAX_NOTE}
                placeholder="What happened, where and how — write briefly (screenshots/links not required)..."
                className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-[13px] leading-relaxed text-cream placeholder:text-muted/55 transition focus:border-primary/50 focus:bg-white/[0.055]"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
              >
                {error}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={close}
                disabled={busy}
                className="tap h-11 rounded-xl border border-white/[0.08] px-4 text-[12.5px] font-bold text-muted hover:text-cream disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy}
                className="tap inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 text-[12.5px] font-extrabold text-white shadow-[0_14px_34px_-14px_rgba(244,63,94,0.9)] hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
              >
                <Flag className="size-4" />
                {busy ? 'Sending report...' : 'Send report'}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
