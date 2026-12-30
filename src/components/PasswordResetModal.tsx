import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Modal } from './ui/Modal';

const MIN_PASSWORD = 6;

export function PasswordResetModal() {
  const { passwordRecovery, completePasswordReset, dismissPasswordRecovery } = useApp();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!passwordRecovery) {
      setPassword('');
      setConfirm('');
      setError('');
      setBusy(false);
    }
  }, [passwordRecovery]);

  if (!passwordRecovery) return null;

  const close = () => {
    if (busy) return;
    dismissPasswordRecovery();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (password.length < MIN_PASSWORD) {
      setError(`Keep your new password at least ${MIN_PASSWORD} characters long.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await completePasswordReset(password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Could not update password. Please try again.');
      return;
    }
    setPassword('');
    setConfirm('');
  };

  return (
    <Modal
      open={passwordRecovery}
      onClose={close}
      title="Set a new password"
      subtitle="You have opened a password reset link. Now enter a new strong password for this Account — after that you will be logged in directly."
      size="sm"
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-4 px-5 py-5 sm:px-6">
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] p-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
            <ShieldCheck className="size-4" />
          </span>
          <p className="text-[11.5px] leading-relaxed text-muted">
            The reset link is valid only once and for a short time. Keep your new password at least {MIN_PASSWORD} characters long.
          </p>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">New password</span>
          <input
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError('');
            }}
            type="password"
            autoComplete="new-password"
            autoFocus
            placeholder="New password"
            className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Confirm password</span>
          <input
            value={confirm}
            onChange={(event) => {
              setConfirm(event.target.value);
              setError('');
            }}
            type="password"
            autoComplete="new-password"
            placeholder="Enter the same password again"
            className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="tap inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
        >
          <KeyRound className="size-4" />
          {busy ? 'Saving password...' : 'Save password'}
        </button>
        <button
          type="button"
          onClick={close}
          disabled={busy}
          className="tap h-10 w-full rounded-xl text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
        >
          Not now — later
        </button>
      </form>
    </Modal>
  );
}
