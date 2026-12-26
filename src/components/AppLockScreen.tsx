import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Fingerprint, Loader2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { isPasskeySupported, isPlatformPasskeyAvailable } from '../lib/appLock';
import { cn } from '../lib/utils';

export function AppLockScreen() {
  const { state, signedIn, isLocked, activeLayer, activeMode, appLock, unlockApp, unlockAppWithPasskey } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLocked) {
      setPin('');
      setError('');
      setPasskeyBusy(false);
      setAttempts(0);
      return;
    }
    setPin('');
    setError('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isLocked]);

  useEffect(() => {
    let cancelled = false;
    if (!isLocked || !appLock?.passkeyEnabled || !isPasskeySupported()) {
      setPasskeyAvailable(false);
      return;
    }
    void isPlatformPasskeyAvailable().then((available) => {
      if (!cancelled) setPasskeyAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, [isLocked, appLock?.passkeyEnabled]);

  if (!signedIn || !state?.onboarded || !isLocked) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4,8}$/.test(pin)) {
      setError('PIN 4 se 8 digits ka hota hai.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await unlockApp(pin);
    setBusy(false);
    if (!result.ok) {
      setAttempts((count) => count + 1);
      setError(result.error ?? 'Galat PIN. Dobara try karo.');
      setPin('');
      inputRef.current?.focus();
      return;
    }
    setPin('');
    setAttempts(0);
  };

  const unlockWithPasskey = async () => {
    if (busy || passkeyBusy) return;
    setPasskeyBusy(true);
    setError('');
    const result = await unlockAppWithPasskey();
    setPasskeyBusy(false);
    if (!result.ok) {
      setAttempts((count) => count + 1);
      setError(result.error ?? 'Passkey verify nahi hui. PIN try karo.');
      return;
    }
    setPin('');
    setAttempts(0);
  };

  return (
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center bg-[#08080f]/97 px-4 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="App Lock — PIN daalo"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/4 top-0 size-[420px] rounded-full bg-primary/20 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 size-[360px] rounded-full bg-sky/10 blur-[120px]" />
      </div>

      <form
        onSubmit={(event) => void submit(event)}
        className="glass-strong relative z-10 w-full max-w-sm rounded-[30px] border border-white/10 p-6 text-center shadow-[0_40px_120px_-24px_rgba(0,0,0,0.95)] sm:p-7"
      >
        <span className="mx-auto grid size-16 place-items-center rounded-[24px] bg-gradient-to-br from-primary-strong via-primary to-fuchsia-500 text-white shadow-[0_20px_50px_-18px_rgba(139,92,246,0.95)]">
          <LockKeyhole className="size-7" />
        </span>
        <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-cream">App Locked hai 🔒</h2>
        <p className="mx-auto mt-1.5 max-w-[300px] text-[12.5px] leading-relaxed text-muted">
          {activeMode?.kind === 'secret'
            ? `Secret mode (${activeLayer?.name ?? activeLayer?.handle ?? 'gumnaam'}) kholne ke liye apna PIN daalo.`
            : 'Aapka NOVA data surakshit hai. Kholne ke liye apna PIN daalo.'}
        </p>

        <label className="mt-5 block text-left">
          <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">App Lock PIN</span>
          <input
            ref={inputRef}
            value={pin}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, '').slice(0, 8);
              setPin(next);
              setError('');
            }}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            disabled={busy || passkeyBusy}
            placeholder="••••"
            aria-label="App Lock PIN"
            className={cn(
              'h-14 w-full rounded-2xl border bg-white/[0.04] px-4 text-center font-display text-2xl font-extrabold tracking-[0.5em] text-cream placeholder:text-muted/40 transition focus:bg-white/[0.055]',
              error ? 'border-rose-400/45 focus:border-rose-400/60' : 'border-white/[0.09] focus:border-primary/55',
            )}
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-semibold text-rose-200">
            {error}
            {attempts >= 3 ? ' — Dhyan se, PIN wahi hai jo aapne App Lock settings mein set kiya tha.' : ''}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || passkeyBusy || pin.length < 4}
          className="tap mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
          {busy ? 'PIN check ho raha hai...' : 'PIN se unlock karo'}
        </button>

        {appLock?.passkeyEnabled && passkeyAvailable && (
          <>
            <div className="my-3 flex items-center gap-3 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted/60">
              <span className="h-px flex-1 bg-white/[0.07]" />
              ya phir
              <span className="h-px flex-1 bg-white/[0.07]" />
            </div>
            <button
              type="button"
              onClick={() => void unlockWithPasskey()}
              disabled={busy || passkeyBusy}
              className="tap inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] text-sm font-extrabold text-emerald-100 transition hover:bg-emerald-400/[0.14] disabled:cursor-wait disabled:opacity-55"
            >
              {passkeyBusy ? <Loader2 className="size-4 animate-spin" /> : <Fingerprint className="size-4" />}
              {passkeyBusy ? 'Passkey verify ho rahi hai...' : 'Biometric / Passkey se unlock karo'}
            </button>
          </>
        )}

        <p className="mt-4 text-[10.5px] leading-relaxed text-muted/70">
          Aapka PIN (aur passkey, agar on hai) sirf is device par rehta hai — NOVA server par kahin save nahi hota.
        </p>
      </form>
    </div>
  );
}
