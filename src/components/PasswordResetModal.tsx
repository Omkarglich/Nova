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
      setError(`Naya password kam se kam ${MIN_PASSWORD} characters ka rakho.`);
      return;
    }
    if (password !== confirm) {
      setError('Dono passwords match nahi kar rahe.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await completePasswordReset(password);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Password update nahi hua. Dobara try karo.');
      return;
    }
    setPassword('');
    setConfirm('');
  };

  return (
    <Modal
      open={passwordRecovery}
      onClose={close}
      title="Naya password set karo"
      subtitle="Aapne password reset link khola hai. Ab is Account ke liye ek naya strong password daalo — iske baad aap seedha login ho jaoge."
      size="sm"
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-4 px-5 py-5 sm:px-6">
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.07] p-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
            <ShieldCheck className="size-4" />
          </span>
          <p className="text-[11.5px] leading-relaxed text-muted">
            Reset link sirf ek baar aur thodi der ke liye valid hota hai. Naya password kam se kam {MIN_PASSWORD} characters ka rakho.
          </p>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Naya password</span>
          <input
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError('');
            }}
            type="password"
            autoComplete="new-password"
            autoFocus
            placeholder="Naya password"
            className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Password dobara</span>
          <input
            value={confirm}
            onChange={(event) => {
              setConfirm(event.target.value);
              setError('');
            }}
            type="password"
            autoComplete="new-password"
            placeholder="Wahi password dobara"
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
          {busy ? 'Password save ho raha hai...' : 'Password save karo'}
        </button>
        <button
          type="button"
          onClick={close}
          disabled={busy}
          className="tap h-10 w-full rounded-xl text-xs font-bold text-muted hover:text-cream disabled:opacity-50"
        >
          Abhi nahi — baad mein
        </button>
      </form>
    </Modal>
  );
}
