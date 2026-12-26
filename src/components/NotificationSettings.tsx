import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, BellRing, CheckCircle2, Loader2, Smartphone } from 'lucide-react';
import { useApp } from '../store/AppContext';
import {
  disableDeviceNotifications,
  enableDeviceNotifications,
  getPushStatus,
  type PushStatus,
} from '../lib/push';
import { cn } from '../lib/utils';

export function NotificationSettings() {
  const { activeLayer, showToast } = useApp();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getPushStatus().then((next) => {
      if (!cancelled) setStatus(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    const next = await getPushStatus();
    setStatus(next);
  };

  const enable = async () => {
    if (!activeLayer || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const result = await enableDeviceNotifications();
    setBusy(false);
    await refresh();
    if (!result.ok) {
      setError(result.error ?? 'Device notifications on nahi ho payi. Dobara try karo.');
      return;
    }
    if (result.warning) {
      setNotice(result.warning);
      showToast(result.warning, 'info');
      return;
    }
    showToast(
      result.serverPush
        ? 'Device notifications on ho gayi — app band ho tab bhi push aayegi.'
        : 'Device notifications on ho gayi — NOVA khula ho tab alert milega.',
      'success',
    );
  };

  const disable = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const result = await disableDeviceNotifications();
    setBusy(false);
    await refresh();
    if (!result.ok) {
      setError(result.error ?? 'Device notifications off nahi hui. Dobara try karo.');
      return;
    }
    showToast('Device notifications off ho gayi.', 'info');
  };

  const enabled = Boolean(status && (status.localAlertsEnabled || status.subscribed));
  const permissionLabel =
    status?.permission === 'granted'
      ? 'Allowed hai'
      : status?.permission === 'denied'
        ? 'Blocked hai'
        : status?.permission === 'default'
          ? 'Abhi poochha nahi'
          : 'Support nahi hai';
  const serverLabel = !status
    ? ''
    : !status.serverPushConfigured
      ? 'Setup baaki hai'
      : status.subscribed
        ? 'Subscribed hai'
        : 'Configured, subscribe nahi hua';
  const showEnable = Boolean(
    status &&
      status.supported &&
      (!enabled ||
        status.permission !== 'granted' ||
        (status.serverPushConfigured && !status.subscribed)),
  );
  const primaryLabel =
    status?.permission === 'denied'
      ? 'Permission check karke dobara try karo'
      : status?.serverPushConfigured && status.permission === 'granted' && !status.subscribed
        ? 'Push subscription dobara save karo'
        : 'Device notifications on karo';

  return (
    <section className="surface-card rounded-[26px] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-400/15 text-amber-300">
          <BellRing className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-extrabold text-cream">Device Notifications</h3>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em]',
                enabled ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/[0.06] text-muted',
              )}
            >
              {!status ? 'Check ho raha' : enabled ? 'On hai' : 'Off hai'}
            </span>
            {status && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-[9.5px] font-bold text-muted">
                <Smartphone className="size-3" />
                {status.standalone ? 'Installed PWA' : 'Browser tab'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            NOVA khula ho tab is device par nayi notifications ke alerts pao. Server push setup hone par app band ho tab bhi notifications aa sakti hain.
          </p>
        </div>
      </div>

      {!status ? (
        <div className="mt-4 flex items-center gap-2 text-[11.5px] font-semibold text-muted">
          <Loader2 className="size-4 animate-spin" /> Device status check ho raha hai...
        </div>
      ) : !status.supported ? (
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 text-[11.5px] leading-relaxed text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <span>Is browser mein notifications support nahi hain. Chrome, Edge, Firefox ya installed PWA mein try karo.</span>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/70">Browser permission</p>
              <p
                className={cn(
                  'mt-1 text-[12px] font-extrabold',
                  status.permission === 'granted'
                    ? 'text-emerald-200'
                    : status.permission === 'denied'
                      ? 'text-rose-200'
                      : 'text-cream',
                )}
              >
                {permissionLabel}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/70">Is device par alerts</p>
              <p className={cn('mt-1 text-[12px] font-extrabold', status.localAlertsEnabled ? 'text-emerald-200' : 'text-muted')}>
                {status.localAlertsEnabled ? 'On hain' : 'Off hain'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/70">Server push</p>
              <p className={cn('mt-1 text-[12px] font-extrabold', status.subscribed ? 'text-emerald-200' : 'text-muted')}>
                {serverLabel}
              </p>
            </div>
          </div>

          {status.permission === 'denied' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 text-[11.5px] leading-relaxed text-amber-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <span>Notifications browser settings mein blocked hain. Address bar ke lock icon ya browser settings se is site ko Allow karo, phir neeche button dabao.</span>
            </div>
          )}

          {!status.serverPushConfigured && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-[11.5px] leading-relaxed text-muted">
              <Bell className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <span>
                Server push abhi configure nahi hua — abhi alerts sirf tab dikhenge jab NOVA khula ho. App band ho tab push ke liye <span className="font-bold text-cream">VITE_VAPID_PUBLIC_KEY</span> aur <span className="font-bold text-cream">push-notify</span> function setup karna hoga (Supabase README dekho).
              </span>
            </div>
          )}

          {status.serverPushConfigured && status.permission === 'granted' && !status.subscribed && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] p-3.5 text-[11.5px] leading-relaxed text-sky-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-sky-300" />
              <span>Permission mili hai par server push subscription save nahi hui. Neeche button se dobara try karo.</span>
            </div>
          )}

          {notice && (
            <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-[11.5px] font-medium leading-relaxed text-amber-100">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11.5px] font-medium leading-relaxed text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {showEnable && (
              <button
                type="button"
                onClick={() => void enable()}
                disabled={busy || !activeLayer}
                className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-[11.5px] font-extrabold text-amber-950 shadow-[0_12px_28px_-14px_rgba(251,191,36,0.8)] hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <BellRing className="size-3.5" />}
                {busy ? 'Permission check ho rahi hai...' : primaryLabel}
              </button>
            )}
            {enabled && (
              <button
                type="button"
                onClick={() => void disable()}
                disabled={busy}
                className="tap inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.035] px-4 text-[11.5px] font-bold text-muted hover:bg-white/[0.07] hover:text-cream disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                {busy ? 'Save ho raha hai...' : 'Notifications off karo'}
              </button>
            )}
          </div>

          <p className="text-[10.5px] leading-relaxed text-muted/70">
            Lock screen aur notification preview aapki Privacy setting <span className="font-bold text-muted">“Notification preview”</span> follow karta hai — off ho toh sirf itna dikhega ki nayi notification aayi hai. Permission aur subscription kabhi bhi yahan se off kar sakte ho.
          </p>
        </div>
      )}
    </section>
  );
}
