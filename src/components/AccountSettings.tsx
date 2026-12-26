import { useState, type FormEvent } from 'react';
import { AtSign, Check, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { cn, timeAgo } from '../lib/utils';

const MIN_PASSWORD = 6;

export function AccountSettings() {
  const { state, backend, changeEmail, changePassword } = useApp();
  const [panel, setPanel] = useState<'none' | 'email' | 'password'>('none');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [currentForPassword, setCurrentForPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!state) return null;
  const isRemote = backend === 'supabase';

  const reset = () => {
    setCurrentPassword('');
    setNewEmail('');
    setCurrentForPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setBusy(false);
  };

  const togglePanel = (next: 'email' | 'password') => {
    setPanel((current) => (current === next ? 'none' : next));
    setError('');
  };

  const submitEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await changeEmail(currentPassword, newEmail);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Email change nahi hua. Dobara try karo.');
      return;
    }
    setCurrentPassword('');
    setNewEmail('');
    setPanel('none');
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (newPassword.length < MIN_PASSWORD) {
      setError(`Naya password kam se kam ${MIN_PASSWORD} characters ka rakho.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Naya password aur confirm password match nahi kar rahe.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await changePassword(currentForPassword, newPassword);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Password change nahi hua. Dobara try karo.');
      return;
    }
    setCurrentForPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPanel('none');
  };

  return (
    <section className="surface-card rounded-[26px] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-sky-400/15 text-sky-300">
          <AtSign className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-extrabold text-cream">Account &amp; Login</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            Aapka Account email aur password. Email badalne par naye address par confirm link jaata hai; password badalne ke liye current password maangta hai.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/75">Account email</span>
          <span className="min-w-0 break-all text-[13px] font-extrabold text-cream">{state.account.email || 'Email add nahi hai'}</span>
          <span className="ml-auto rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-muted">
            Joined {timeAgo(state.account.joinedAt)}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          {state.account.name} · {state.account.college || 'College add nahi kiya'}
        </p>
      </div>

      {!isRemote && (
        <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 text-[11.5px] leading-relaxed text-amber-100">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-200" />
          <p>
            Abhi aap Demo mode mein ho — ye data sirf is browser mein hai, isliye email/password change yahan nahi hota. Real Account (Supabase) login karo toh
            yahin se email aur password badal sakte ho.
          </p>
        </div>
      )}

      {isRemote && (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => togglePanel('email')}
              aria-expanded={panel === 'email'}
              className={cn(
                'tap inline-flex h-11 items-center justify-center gap-2 rounded-xl border text-[12px] font-bold transition',
                panel === 'email'
                  ? 'border-primary/55 bg-primary/12 text-cream'
                  : 'border-white/[0.08] bg-white/[0.035] text-muted hover:text-cream',
              )}
            >
              <Mail className="size-4" /> Email badlo
            </button>
            <button
              type="button"
              onClick={() => togglePanel('password')}
              aria-expanded={panel === 'password'}
              className={cn(
                'tap inline-flex h-11 items-center justify-center gap-2 rounded-xl border text-[12px] font-bold transition',
                panel === 'password'
                  ? 'border-primary/55 bg-primary/12 text-cream'
                  : 'border-white/[0.08] bg-white/[0.035] text-muted hover:text-cream',
              )}
            >
              <KeyRound className="size-4" /> Password badlo
            </button>
          </div>

          {panel === 'email' && (
            <form onSubmit={(event) => void submitEmail(event)} className="mt-3 space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Naya email</span>
                <input
                  value={newEmail}
                  onChange={(event) => {
                    setNewEmail(event.target.value);
                    setError('');
                  }}
                  type="email"
                  autoComplete="email"
                  placeholder="naya.email@college.edu"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/55 focus:border-primary/50"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Current password (confirm ke liye)</span>
                <input
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    setError('');
                  }}
                  type="password"
                  autoComplete="current-password"
                  placeholder="Current password"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/55 focus:border-primary/50"
                />
              </label>
              {error && (
                <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="tap inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[12px] font-extrabold text-white hover:bg-primary-strong disabled:cursor-wait disabled:opacity-60"
                >
                  <Check className="size-3.5" /> {busy ? 'Bhej raha hai...' : 'Confirm link bhejo'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPanel('none');
                    reset();
                  }}
                  disabled={busy}
                  className="tap h-10 rounded-xl border border-white/[0.08] px-4 text-[12px] font-bold text-muted hover:text-cream disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {panel === 'password' && (
            <form onSubmit={(event) => void submitPassword(event)} className="mt-3 space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
              <label className="block">
                <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Current password</span>
                <input
                  value={currentForPassword}
                  onChange={(event) => {
                    setCurrentForPassword(event.target.value);
                    setError('');
                  }}
                  type="password"
                  autoComplete="current-password"
                  placeholder="Current password"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/55 focus:border-primary/50"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Naya password</span>
                  <input
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value);
                      setError('');
                    }}
                    type="password"
                    autoComplete="new-password"
                    placeholder={`Min ${MIN_PASSWORD} characters`}
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/55 focus:border-primary/50"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Naya password dobara</span>
                  <input
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setError('');
                    }}
                    type="password"
                    autoComplete="new-password"
                    placeholder="Wahi password dobara"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/55 focus:border-primary/50"
                  />
                </label>
              </div>
              {error && (
                <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="tap inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[12px] font-extrabold text-white hover:bg-primary-strong disabled:cursor-wait disabled:opacity-60"
                >
                  <KeyRound className="size-3.5" /> {busy ? 'Save ho raha hai...' : 'Password badlo'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPanel('none');
                    reset();
                  }}
                  disabled={busy}
                  className="tap h-10 rounded-xl border border-white/[0.08] px-4 text-[12px] font-bold text-muted hover:text-cream disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
