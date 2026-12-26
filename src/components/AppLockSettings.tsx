import { useEffect, useState, type FormEvent } from 'react';
import { Fingerprint, Hash, KeyRound, Loader2, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { isPasskeySupported, isPlatformPasskeyAvailable } from '../lib/appLock';
import { cn } from '../lib/utils';

const AUTO_LOCK_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Band' },
  { value: 1, label: '1 min' },
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
];

function validPin(pin: string) {
  return /^\d{4,8}$/.test(pin);
}

export function AppLockSettings() {
  const {
    appLock,
    activeMode,
    lockApp,
    enableAppLock,
    updateAppLockOptions,
    disableAppLock,
    enableAppLockPasskey,
    disableAppLockPasskey,
  } = useApp();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [lockOnSecret, setLockOnSecret] = useState(true);
  const [autoLockMinutes, setAutoLockMinutes] = useState(5);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [disablePin, setDisablePin] = useState('');
  const [disableError, setDisableError] = useState('');
  const [disableBusy, setDisableBusy] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeNewPin, setChangeNewPin] = useState('');
  const [changeConfirm, setChangeConfirm] = useState('');
  const [changeError, setChangeError] = useState('');
  const [changeBusy, setChangeBusy] = useState(false);
  const [passkeyAvailable, setPasskeyAvailable] = useState<boolean | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState('');

  const handleDigits = (value: string) => value.replace(/\D/g, '').slice(0, 8);

  useEffect(() => {
    let cancelled = false;
    if (!appLock) {
      setPasskeyAvailable(null);
      setPasskeyError('');
      return;
    }
    if (!isPasskeySupported()) {
      setPasskeyAvailable(false);
      return;
    }
    setPasskeyAvailable(null);
    void isPlatformPasskeyAvailable().then((available) => {
      if (!cancelled) setPasskeyAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, [appLock?.enabled, appLock?.passkeyEnabled]);

  const enablePasskey = async () => {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyError('');
    const result = await enableAppLockPasskey();
    setPasskeyBusy(false);
    if (!result.ok) setPasskeyError(result.error ?? 'Passkey setup nahi hui.');
  };

  const disablePasskey = async () => {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyError('');
    const result = await disableAppLockPasskey();
    setPasskeyBusy(false);
    if (!result.ok) setPasskeyError(result.error ?? 'Passkey hat nahi payi.');
  };

  const setup = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!validPin(pin)) {
      setError('PIN 4 se 8 digits ka hona chahiye.');
      return;
    }
    if (pin !== confirmPin) {
      setError('PIN aur confirm PIN match nahi kar rahe.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await enableAppLock(pin, { lockOnSecret, autoLockMinutes });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'App Lock setup nahi hua.');
      return;
    }
    setPin('');
    setConfirmPin('');
  };

  const patchOptions = async (next: { lockOnSecret: boolean; autoLockMinutes: number }) => {
    setError('');
    const result = await updateAppLockOptions(next);
    if (!result.ok) setError(result.error ?? 'App Lock setting save nahi hui.');
  };

  const disable = async (event: FormEvent) => {
    event.preventDefault();
    if (disableBusy) return;
    if (!disablePin) {
      setDisableError('App Lock off karne ke liye PIN daalo.');
      return;
    }
    setDisableBusy(true);
    setDisableError('');
    const result = await disableAppLock(disablePin);
    setDisableBusy(false);
    if (!result.ok) {
      setDisableError(result.error ?? 'App Lock off nahi hua.');
      return;
    }
    setDisablePin('');
    setChangeOpen(false);
  };

  const handleChangePin = async (event: FormEvent) => {
    event.preventDefault();
    if (changeBusy || !appLock) return;
    if (!validPin(changeNewPin)) {
      setChangeError('Naya PIN 4 se 8 digits ka hona chahiye.');
      return;
    }
    if (changeNewPin !== changeConfirm) {
      setChangeError('Naya PIN aur confirm PIN match nahi kar rahe.');
      return;
    }
    setChangeBusy(true);
    setChangeError('');
    const result = await enableAppLock(changeNewPin, {
      lockOnSecret: appLock.lockOnSecret,
      autoLockMinutes: appLock.autoLockMinutes,
    });
    setChangeBusy(false);
    if (!result.ok) {
      setChangeError(result.error ?? 'PIN change nahi hua.');
      return;
    }
    setChangeNewPin('');
    setChangeConfirm('');
    setChangeOpen(false);
  };

  return (
    <section className="surface-card rounded-[26px] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
          <LockKeyhole className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-extrabold text-cream">App Lock</h3>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em]',
                appLock ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/[0.06] text-muted',
              )}
            >
              {appLock ? 'On hai' : 'Off hai'}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            PIN se App lock karo — Secret mode kholne par ya kuch der idle rehne par NOVA lock ho jaayega. PIN sirf is device par hash hokar rehta hai, server par kahin save nahi hota.
          </p>
        </div>
      </div>

      {!appLock ? (
        <form onSubmit={(event) => void setup(event)} className="mt-4 space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Naya PIN (4–8 digits)</span>
              <input
                value={pin}
                onChange={(event) => {
                  setPin(handleDigits(event.target.value));
                  setError('');
                }}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                placeholder="••••"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm tracking-[0.3em] text-cream placeholder:text-muted/50 focus:border-primary/50"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">PIN dobara</span>
              <input
                value={confirmPin}
                onChange={(event) => {
                  setConfirmPin(handleDigits(event.target.value));
                  setError('');
                }}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                placeholder="••••"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm tracking-[0.3em] text-cream placeholder:text-muted/50 focus:border-primary/50"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setLockOnSecret((value) => !value)}
              aria-pressed={lockOnSecret}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition',
                lockOnSecret ? 'border-emerald-400/35 bg-emerald-400/[0.08]' : 'border-white/[0.07] bg-white/[0.03]',
              )}
            >
              <span
                className={cn(
                  'relative h-5 w-9 shrink-0 rounded-full transition',
                  lockOnSecret ? 'bg-emerald-400' : 'bg-white/15',
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 size-4 rounded-full bg-white shadow transition-all',
                    lockOnSecret ? 'left-[18px]' : 'left-0.5',
                  )}
                />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-extrabold text-cream">Secret mode par lock karo</span>
                <span className="block text-[10.5px] leading-snug text-muted">Secret mode kholte hi PIN maangega</span>
              </span>
            </button>

            <label className="block rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
              <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Auto-lock (idle)</span>
              <select
                value={autoLockMinutes}
                onChange={(event) => setAutoLockMinutes(Number(event.target.value))}
                className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#1B1B2B] px-2 text-[12px] font-bold text-cream focus:border-primary/50"
              >
                {AUTO_LOCK_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="tap inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-xs font-extrabold text-emerald-950 shadow-[0_12px_30px_-14px_rgba(52,211,153,0.8)] hover:brightness-110 disabled:cursor-wait disabled:opacity-60 sm:w-auto sm:px-5"
          >
            <ShieldCheck className="size-4" /> {busy ? 'Setup ho raha hai...' : 'App Lock on karo'}
          </button>
          <p className="text-[10.5px] leading-relaxed text-muted/70">
            Dhyan rahe: PIN bhoolne par is device ka local data reset karna padega. Hash PBKDF2-SHA256 se banega.
          </p>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void patchOptions({ lockOnSecret: !appLock.lockOnSecret, autoLockMinutes: appLock.autoLockMinutes })}
              aria-pressed={appLock.lockOnSecret}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition',
                appLock.lockOnSecret ? 'border-emerald-400/35 bg-emerald-400/[0.08]' : 'border-white/[0.07] bg-white/[0.03]',
              )}
            >
              <span className={cn('relative h-5 w-9 shrink-0 rounded-full transition', appLock.lockOnSecret ? 'bg-emerald-400' : 'bg-white/15')}>
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', appLock.lockOnSecret ? 'left-[18px]' : 'left-0.5')} />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-extrabold text-cream">Secret mode par lock</span>
                <span className="block text-[10.5px] leading-snug text-muted">
                  {activeMode?.kind === 'secret' && appLock.lockOnSecret
                    ? 'Abhi Secret mode on hai — lock turant lagega'
                    : 'Secret mode kholte hi PIN maangega'}
                </span>
              </span>
            </button>

            <label className="block rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
              <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Auto-lock (idle)</span>
              <select
                value={appLock.autoLockMinutes}
                onChange={(event) =>
                  void patchOptions({ lockOnSecret: appLock.lockOnSecret, autoLockMinutes: Number(event.target.value) })
                }
                className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#1B1B2B] px-2 text-[12px] font-bold text-cream focus:border-primary/50"
              >
                {AUTO_LOCK_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
              {error}
            </p>
          )}

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
                <Fingerprint className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[12.5px] font-extrabold text-cream">Biometric / Passkey unlock</p>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em]',
                      appLock.passkeyEnabled ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/[0.06] text-muted',
                    )}
                  >
                    {appLock.passkeyEnabled ? 'On hai' : 'Off hai'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  PIN ke saath fingerprint, face ya screen lock se bhi unlock karo. Passkey sirf is device mein rehti hai — NOVA server par nahi jaati, aur PIN hamesha fallback rahega.
                </p>

                <div className="mt-2.5">
                  {appLock.passkeyEnabled ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void disablePasskey()}
                        disabled={passkeyBusy}
                        className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 text-[11.5px] font-bold text-rose-200 hover:bg-rose-500/20 disabled:cursor-wait disabled:opacity-60"
                      >
                        {passkeyBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Fingerprint className="size-3.5" />}
                        {passkeyBusy ? 'Hata rahe hain...' : 'Passkey hatao'}
                      </button>
                      {passkeyAvailable === false && (
                        <span className="text-[10.5px] font-semibold text-amber-200/90">
                          Is browser par passkey verify support nahi — PIN se unlock karo.
                        </span>
                      )}
                    </div>
                  ) : passkeyAvailable === null ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                      <Loader2 className="size-3.5 animate-spin" /> Device passkey check ho rahi hai...
                    </span>
                  ) : passkeyAvailable ? (
                    <button
                      type="button"
                      onClick={() => void enablePasskey()}
                      disabled={passkeyBusy}
                      className="tap inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-[11.5px] font-extrabold text-emerald-950 hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
                    >
                      {passkeyBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Fingerprint className="size-3.5" />}
                      {passkeyBusy ? 'Passkey register ho rahi hai...' : 'Passkey on karo'}
                    </button>
                  ) : (
                    <p className="text-[10.5px] leading-relaxed text-muted/80">
                      Is browser/device par biometric passkey available nahi hai (ya site HTTPS/localhost par nahi hai). PIN se App Lock waise hi chalega.
                    </p>
                  )}
                </div>

                {passkeyError && (
                  <p role="alert" className="mt-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
                    {passkeyError}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={lockApp}
              className="tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-[11.5px] font-extrabold text-white hover:bg-primary-strong"
            >
              <LockKeyhole className="size-3.5" /> Abhi lock karo
            </button>
            <button
              type="button"
              onClick={() => {
                setChangeOpen((value) => !value);
                setChangeError('');
              }}
              aria-expanded={changeOpen}
              className="tap inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-4 text-[11.5px] font-bold text-muted hover:text-cream"
            >
              <RefreshCw className="size-3.5" /> PIN badlo
            </button>
          </div>

          {changeOpen && (
            <form onSubmit={(event) => void handleChangePin(event)} className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">
                    <KeyRound className="size-3" /> Naya PIN
                  </span>
                  <input
                    value={changeNewPin}
                    onChange={(event) => {
                      setChangeNewPin(handleDigits(event.target.value));
                      setChangeError('');
                    }}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    placeholder="4–8 digits"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/50 focus:border-primary/50"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">
                    <Hash className="size-3" /> Naya PIN dobara
                  </span>
                  <input
                    value={changeConfirm}
                    onChange={(event) => {
                      setChangeConfirm(handleDigits(event.target.value));
                      setChangeError('');
                    }}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    placeholder="Wahi PIN dobara"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm text-cream placeholder:text-muted/50 focus:border-primary/50"
                  />
                </label>
              </div>
              {changeError && (
                <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
                  {changeError}
                </p>
              )}
              <button
                type="submit"
                disabled={changeBusy}
                className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[11.5px] font-extrabold text-white hover:bg-primary-strong disabled:cursor-wait disabled:opacity-60"
              >
                <KeyRound className="size-3.5" /> {changeBusy ? 'Save ho raha hai...' : 'Naya PIN save karo'}
              </button>
            </form>
          )}

          <form onSubmit={(event) => void disable(event)} className="rounded-2xl border border-rose-400/15 bg-rose-500/[0.04] p-3.5">
            <p className="text-[11.5px] font-extrabold text-cream">App Lock off karna hai?</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">Pehle apna current PIN daalo — galat PIN par lock on hi rahega.</p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                value={disablePin}
                onChange={(event) => {
                  setDisablePin(handleDigits(event.target.value));
                  setDisableError('');
                }}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                placeholder="Current PIN"
                aria-label="App Lock off karne ke liye PIN"
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-sm tracking-[0.25em] text-cream placeholder:tracking-normal placeholder:text-muted/50 focus:border-rose-400/45"
              />
              <button
                type="submit"
                disabled={disableBusy}
                className="tap inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 text-[11.5px] font-bold text-rose-200 hover:bg-rose-500/20 disabled:cursor-wait disabled:opacity-60"
              >
                {disableBusy ? 'Off ho raha hai...' : 'App Lock off karo'}
              </button>
            </div>
            {disableError && (
              <p role="alert" className="mt-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium text-rose-200">
                {disableError}
              </p>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
