import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  EyeOff,
  Globe2,
  Heart,
  LockKeyhole,
  LogIn,
  MailCheck,
  MessageCircle,
  Play,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Onboarding } from './Onboarding';
import { GlossaryModal } from '../components/GlossaryModal';
import { Modal } from '../components/ui/Modal';
import { isSupabaseConfigured } from '../lib/supabase';
import { Logo } from '../components/ui/Logo';
import { Avatar } from '../components/ui/Avatar';
import { ImageWithFallback } from '../components/ui/ImageWithFallback';
import { IMAGES } from '../data/seed';
import { EMAIL_VERIFICATION_ENABLED } from '../lib/signupVerification';
import { cn } from '../lib/utils';

const FEATURES = [
  { icon: UserRound, name: 'Profile', english: 'One Profile per Account', text: 'Naam, handle, bio aur privacy — sab ek hi Profile mein. Posts, Stories aur Chats isi se judte hain.', tone: 'from-violet-500/25 to-fuchsia-500/10 text-violet-200' },
  { icon: LockKeyhole, name: 'Circles', english: 'Private Circles', text: 'Sirf invite se judne wale bharosemand log. Circle ke Posts aur Chat bahar kabhi nahi jaate.', tone: 'from-pink-500/25 to-rose-500/10 text-pink-200' },
  { icon: Sparkles, name: 'Stories', english: '24-hour updates', text: '24 ghante ke moments. View receipts default off — aap dekho, unhe pata na chale.', tone: 'from-amber-400/25 to-orange-500/10 text-amber-200' },
  { icon: EyeOff, name: 'Anonymous', english: 'Anonymous Discussions', text: 'Bina naam ke khule discussions. Har thread mein naya Anonymous Name, koi pehchaan nahi.', tone: 'from-emerald-400/25 to-teal-500/10 text-emerald-200' },
  { icon: ShieldCheck, name: 'Privacy', english: 'Privacy Center', text: 'Settings, Consent History, data export aur devices — aapke data ka poora control room.', tone: 'from-teal-400/25 to-emerald-500/10 text-teal-200' },
  { icon: MessageCircle, name: 'Chat', english: 'Private Messages', text: 'Dost, Circle ya group — private chat with Message Requests aur block-first safety.', tone: 'from-indigo-400/25 to-violet-500/10 text-indigo-200' },
  { icon: Compass, name: 'Discover', english: 'Search & Interests', text: 'Apni Interests chuno aur naye Profiles, Posts aur Anonymous threads dhoondo. Sirf public content.', tone: 'from-cyan-400/25 to-sky-500/10 text-cyan-200' },
];

export function Landing() {
  const { state, startDemo, resumeSession, login, backend, pendingSignup, requestPasswordReset } = useApp();
  const [onboarding, setOnboarding] = useState(() => EMAIL_VERIFICATION_ENABLED && Boolean(pendingSignup));
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const hasSavedAccount = Boolean(state?.onboarded);
  const remoteReady = isSupabaseConfigured;

  useEffect(() => {
    if (EMAIL_VERIFICATION_ENABLED && pendingSignup) setOnboarding(true);
  }, [pendingSignup]);

  const openLogin = () => {
    setLoginError('');
    setForgotMode(false);
    setResetError('');
    setResetSent(false);
    setResetBusy(false);
    setLoginOpen(true);
  };

  const closeLogin = () => {
    if (loggingIn || resetBusy) return;
    setLoginOpen(false);
    setLoginError('');
    setForgotMode(false);
    setResetError('');
    setResetSent(false);
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loggingIn) return;
    setLoginError('');
    setLoggingIn(true);
    const result = await login(loginEmail, loginPassword);
    setLoggingIn(false);
    if (!result.ok) {
      setLoginError(result.error ?? 'Login nahi hua. Dobara try karo.');
      return;
    }
    setLoginOpen(false);
    setLoginPassword('');
  };

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (resetBusy) return;
    setResetError('');
    setResetBusy(true);
    const result = await requestPasswordReset(resetEmail.trim() || loginEmail.trim());
    setResetBusy(false);
    if (!result.ok) {
      setResetError(result.error ?? 'Reset email nahi bhej paye. Dobara try karo.');
      return;
    }
    setResetSent(true);
  };

  if (onboarding) return <Onboarding onBack={() => setOnboarding(false)} />;

  return (
    <div className="mesh-bg relative min-h-dvh overflow-hidden text-cream">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[720px] dot-grid opacity-50" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-32 top-24 size-[420px] rounded-full bg-primary/20 blur-[130px]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-24 top-10 size-[360px] rounded-full bg-sky/10 blur-[120px]" aria-hidden="true" />

      <header className="glass sticky top-0 z-40 border-b border-white/[0.06]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-xs font-semibold text-muted md:flex">
            <a href="#features" className="transition hover:text-cream">Features</a>
            <a href="#kyun" className="transition hover:text-cream">Kyun NOVA</a>
            <a href="#nijta" className="transition hover:text-cream">Privacy</a>
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGlossaryOpen(true)}
              className="tap hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-xs font-semibold text-muted hover:text-cream sm:inline-flex"
            >
              <BookOpen className="size-3.5" /> Feature Guide
            </button>
            {remoteReady && !hasSavedAccount && (
              <button
                type="button"
                onClick={openLogin}
                className="tap hidden items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-bold text-cream hover:bg-white/[0.08] sm:inline-flex"
              >
                <LogIn className="size-3.5" /> Login
              </button>
            )}
            {hasSavedAccount ? (
              <button
                type="button"
                onClick={resumeSession}
                className="tap inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary-strong to-primary px-4 py-2 text-xs font-extrabold text-white shadow-glow hover:brightness-110"
              >
                Wapas Aao <ArrowRight className="size-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOnboarding(true)}
                className="tap inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary-strong to-primary px-4 py-2 text-xs font-extrabold text-white shadow-glow hover:brightness-110"
              >
                Shuru Karo <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative">
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-primary-soft">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-soft opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-primary-soft" />
              </span>
              Bharat ka privacy-first social · Gen Z ke liye
            </span>
            <h1 className="mt-5 font-display text-[42px] font-extrabold leading-[1.03] tracking-[-0.04em] text-cream sm:text-6xl lg:text-[68px] balance">
              Apni pehchaan.
              <br />
              Apne log.
              <br />
              <span className="text-gradient">Apni marzi.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base pretty">
              Instagram jaisa aasaan, par pehchaan aur privacy aapke haath mein. Ek Account, ek <span className="font-semibold text-cream">Profile</span> — apne{' '}
              <span className="font-semibold text-cream">Followers</span> aur <span className="font-semibold text-cream">Circles</span> ke saath share karo, aur{' '}
              <span className="font-semibold text-emerald-200">Privacy Center</span> se har cheez control karo.
            </p>

            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              {hasSavedAccount ? (
                <>
                  <button
                    type="button"
                    onClick={resumeSession}
                    className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-6 text-sm font-extrabold text-white shadow-[0_18px_44px_-16px_rgba(139,92,246,0.95)] hover:brightness-110"
                  >
                    Wapas Aao <ArrowRight className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnboarding(true)}
                    className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-bold text-cream hover:bg-white/[0.08]"
                  >
                    Naya Account banao
                  </button>
                  {remoteReady && (
                    <button
                      type="button"
                      onClick={openLogin}
                      className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-bold text-cream hover:bg-white/[0.08]"
                    >
                      <LogIn className="size-4" /> Login
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setOnboarding(true)}
                    className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-6 text-sm font-extrabold text-white shadow-[0_18px_44px_-16px_rgba(139,92,246,0.95)] hover:brightness-110"
                  >
                    Shuru Karo — 2 min <ArrowRight className="size-4" />
                  </button>
                  {remoteReady && (
                    <button
                      type="button"
                      onClick={openLogin}
                      className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-bold text-cream hover:bg-white/[0.08]"
                    >
                      <LogIn className="size-4" /> Login
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startDemo}
                    className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 text-sm font-bold text-cream hover:bg-white/[0.08]"
                  >
                    <Play className="size-4 fill-current text-primary-soft" /> Demo dekho
                  </button>
                </>
              )}
            </div>
            <p className="mt-3 text-[11.5px] text-muted/75">
              {hasSavedAccount
                ? 'Aapka pichhla session is browser mein safe hai.'
                : remoteReady && backend === 'supabase'
                  ? EMAIL_VERIFICATION_ENABLED
                    ? 'Naya account Supabase par banta hai — pehle email verify karo, phir data sirf aapke private account ka.'
                    : 'Naya account Supabase par banta hai — data sirf aapke private account ka.'
                  : 'Demo mein sab kuch aapke browser mein hi rehta hai. Koi signup nahi, koi data upload nahi.'}
            </p>
            {EMAIL_VERIFICATION_ENABLED && pendingSignup && !onboarding && (
              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <MailCheck className="mt-0.5 size-4 shrink-0 text-sky-300" />
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    <span className="font-bold text-cream">Email verification pending hai.</span>{' '}
                    {pendingSignup.draft.email} par bheja link kholo, phir yahin se Profile complete karo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOnboarding(true)}
                  className="tap shrink-0 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3.5 py-2 text-[11.5px] font-extrabold text-sky-200 hover:bg-sky-400/20 hover:text-white"
                >
                  Verification complete karo
                </button>
              </div>
            )}

            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-emerald-300" /> No ads by default</span>
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-emerald-300" /> No contact upload</span>
              <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-emerald-300" /> Read receipts off</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[520px] animate-fade-up [animation-delay:120ms]">
            <div className="relative mx-auto h-[560px] w-full max-w-[500px]">
              <div className="absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-primary/25 via-fuchsia-500/10 to-sky/20 blur-3xl" aria-hidden="true" />

              <div className="absolute left-1/2 top-1/2 w-[292px] -translate-x-1/2 -translate-y-1/2 rotate-[-2deg] rounded-[38px] border border-white/12 bg-[#0d0d17] p-2.5 shadow-[0_50px_120px_-30px_rgba(0,0,0,0.95)] sm:w-[310px]">
                <div className="overflow-hidden rounded-[30px] border border-white/[0.06] bg-ink">
                  <div className="flex items-center justify-between px-4 pb-3 pt-4">
                    <Logo compact className="scale-90 origin-left" />
                    <div className="flex items-center gap-2">
                      <Heart className="size-4 text-pink-300" />
                      <MessageCircle className="size-4 text-sky-300" />
                      <Avatar name="Aarav" gradient="from-violet-500 via-fuchsia-500 to-pink-500" initials="A" size="xs" />
                    </div>
                  </div>
                  <div className="flex gap-3 px-4 pb-3">
                    {[
                      { name: 'Priya', gradient: 'from-pink-500 via-rose-500 to-orange-400', initials: 'P' },
                      { name: 'Kabir', gradient: 'from-amber-400 via-orange-500 to-rose-500', initials: 'K' },
                      { name: 'Meera', gradient: 'from-purple-500 via-violet-500 to-indigo-500', initials: 'M' },
                      { name: 'Zoya', gradient: 'from-fuchsia-500 via-pink-500 to-rose-500', initials: 'Z' },
                    ].map((item) => (
                      <div key={item.name} className="flex flex-col items-center gap-1">
                        <div className="rounded-full p-[2px] story-ring">
                          <div className="rounded-full bg-ink p-[2px]">
                            <Avatar name={item.name} gradient={item.gradient} initials={item.initials} size="sm" />
                          </div>
                        </div>
                        <span className="text-[8.5px] font-semibold text-muted">{item.name}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-white/[0.05]">
                    <div className="flex items-center gap-2 px-4 py-3">
                      <Avatar name="Aarav" gradient="from-violet-500 via-fuchsia-500 to-pink-500" initials="A" size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-cream">Aarav <span className="ml-1 rounded-full bg-sky-400/15 px-1.5 py-0.5 text-[7.5px] text-sky-200">Campus Verified</span></p>
                        <p className="text-[9px] text-muted">@aarav · 2h pehle</p>
                      </div>
                      <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[8px] font-semibold text-amber-200">Public Profile</span>
                    </div>
                    <ImageWithFallback src={IMAGES.campus} alt="Campus ki shaam" className="aspect-[4/3] w-full" eager />
                    <div className="px-4 pb-4 pt-3">
                      <div className="flex items-center gap-3 text-[10px] font-bold text-muted">
                        <span className="inline-flex items-center gap-1 text-pink-300"><Heart className="size-3.5 fill-pink-400 text-pink-400" /> 124</span>
                        <span className="inline-flex items-center gap-1"><MessageCircle className="size-3.5" /> 18</span>
                        <span className="ml-auto inline-flex items-center gap-1"><LockKeyhole className="size-3 text-emerald-300" /> Followers</span>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-cream/90">
                        <span className="font-bold">Aarav</span> Hostel ke terrace se aaj ka sunset. Campus, tum bahut sundar ho. 🧡
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass-strong absolute left-0 top-10 w-[186px] rounded-[22px] border border-white/10 p-3 shadow-2xl animate-float sm:left-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Aapka Profile</p>
                <div className="mt-2 space-y-1.5">
                  <MiniLayer name="Aarav" handle="@aarav" gradient="from-violet-500 via-fuchsia-500 to-pink-500" initials="A" active icon={<LockKeyhole className="size-3 text-primary-soft" />} />
                </div>
                <p className="mt-2.5 text-[8.5px] leading-relaxed text-muted">Ek Account, ek Profile — posts, comments aur chats sab isi se.</p>
              </div>

              <div className="glass-strong absolute bottom-8 right-0 w-[190px] rounded-[22px] border border-emerald-400/20 p-3.5 shadow-2xl animate-float [animation-delay:1.4s] sm:right-2">
                <div className="flex items-center gap-2.5">
                  <div className="relative grid size-12 shrink-0 place-items-center">
                    <svg viewBox="0 0 44 44" className="absolute inset-0 size-12 -rotate-90">
                      <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
                      <circle cx="22" cy="22" r="18" fill="none" stroke="#34D399" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="103 113" />
                    </svg>
                    <span className="text-[11px] font-extrabold text-emerald-200">91</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-200/80">Privacy Center</p>
                    <p className="text-xs font-extrabold text-cream">Strong Privacy</p>
                    <p className="text-[9px] text-muted">Sab control aapke paas</p>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 border-t border-white/[0.07] pt-2.5 text-[9.5px] font-semibold text-muted">
                  <p className="flex items-center justify-between"><span>Read receipts</span><span className="text-emerald-300">Off</span></p>
                  <p className="flex items-center justify-between"><span>Online status</span><span className="text-emerald-300">Off</span></p>
                  <p className="flex items-center justify-between"><span>DM sirf followers se</span><span className="text-emerald-300">On</span></p>
                </div>
              </div>

              <div className="glass-strong absolute bottom-24 left-0 hidden w-[160px] rounded-[20px] border border-pink-400/20 p-3 shadow-2xl animate-float [animation-delay:0.7s] sm:block">
                <div className="flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-sm">☕</span>
                  <div>
                    <p className="text-[10.5px] font-extrabold text-cream">Circles</p>
                    <p className="text-[8.5px] text-muted">Chai Squad · 7 followers</p>
                  </div>
                </div>
                <p className="mt-2 rounded-lg bg-black/20 px-2 py-1.5 text-[9px] leading-snug text-cream/80">“2 AM maggi. Kaun kaun?”</p>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-primary-soft">Feature Guide</span>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-cream sm:text-4xl balance">
              Naam aasaan, matlab <span className="text-gradient-warm">seedha.</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted pretty">
              Har feature ka wahi common naam jo aap pehle se jaante ho — aur saath mein simple Hinglish matlab bhi, taaki pehli baar mein hi samajh aa jaye. Koi confusion ho toh{' '}
              <button type="button" onClick={() => setGlossaryOpen(true)} className="font-bold text-primary-soft underline decoration-primary/40 underline-offset-2 hover:text-cream">
                Feature Guide
              </button>{' '}
              kholo.
            </p>
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <article key={feature.name} className="surface-card group rounded-[24px] p-4 transition duration-300 hover:-translate-y-0.5 hover:border-white/[0.14]">
                <span className={cn('grid size-11 place-items-center rounded-2xl bg-gradient-to-br', feature.tone)}>
                  <feature.icon className="size-5" />
                </span>
                <h3 className="mt-3.5 font-display text-lg font-extrabold text-cream">{feature.name}</h3>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted/70">{feature.english}</p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="kyun" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
          <div className="surface-card overflow-hidden rounded-[32px] p-5 sm:p-8 lg:p-10">
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-sky-300">Kyun NOVA</span>
                <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-cream sm:text-4xl balance">
                  Ek app, apni pehchaan. <br />
                  <span className="text-gradient">Zero confusion.</span>
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted pretty">
                  Aapke college ke dost, family aur photography clients — sab ek hi jagah, par ek hi Profile ke andar. Jo dikhana chahte ho, sirf wahi dikhta hai.
                </p>
              </div>
              <div className="space-y-3">
                {[
                  { step: '01', title: 'Apna Profile banao', text: 'Ek Account, ek Profile — apna naam, handle aur bio. Har jagah yahi pehchaan dikhti hai.' },
                  { step: '02', title: 'Audience chuno', text: 'Followers = log jo aapko follow karte hain. Circles = sirf trusted log. Private Profile Discover mein nahi aata.' },
                  { step: '03', title: 'Share karo, control rakho', text: 'Privacy Center se audience, receipts aur data kabhi bhi badlo. Purana content turant access se hat jaata hai.' },
                ].map((item) => (
                  <div key={item.step} className="flex items-start gap-3.5 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5">
                    <span className="font-display text-xl font-extrabold text-primary/70">{item.step}</span>
                    <div>
                      <h3 className="text-sm font-bold text-cream">{item.title}</h3>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{item.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="nijta" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <span className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-emerald-300">Privacy Center</span>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-cream sm:text-4xl balance">
                Privacy settings nahi — <span className="text-gradient">privacy system.</span>
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted pretty">
                NOVA mein privacy ek chhupa hua settings page nahi hai. Har feature ke saath audience dikhta hai, aur Privacy Center mein aapka poora data control ek jagah hai.
              </p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {[
                  'Private Profile default — Discover mein nahi',
                  'Read receipts aur online status off',
                  'Circle aur Private Profile kabhi discover nahi',
                  'Anonymous Name har thread mein naya',
                  'Contact sync kabhi automatic nahi',
                  'Download Data aur Delete Account — ek click',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 text-[12.5px] font-medium text-cream/85">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" /> {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="gradient-border relative overflow-hidden rounded-[30px] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-10 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300"><ShieldCheck className="size-5" /></span>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-cream">Privacy Center</h3>
                    <p className="text-[11px] text-muted">Aapka data, aapki marzi</p>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">91 / 100</span>
              </div>
              <div className="mt-5 space-y-2">
                {[
                  { label: 'Show in Discover', value: 'Sirf Public Profile', on: true },
                  { label: 'Read receipts', value: 'Off', on: false },
                  { label: 'Online status', value: 'Off', on: false },
                  { label: 'Personalized recommendations', value: 'Off', on: false },
                  { label: 'Consent History', value: '4 receipts', on: true },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 rounded-2xl bg-black/20 px-3.5 py-3">
                    <div>
                      <p className="text-xs font-bold text-cream">{item.label}</p>
                      <p className="text-[10.5px] text-muted">{item.value}</p>
                    </div>
                    <span className={cn('flex h-6 w-11 items-center rounded-full p-0.5 transition', item.on ? 'justify-end bg-emerald-400' : 'justify-start bg-white/12')}>
                      <span className="size-5 rounded-full bg-white shadow" />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24">
          <div className="relative overflow-hidden rounded-[32px] border border-primary/25 bg-gradient-to-br from-[#231946] via-[#18152d] to-[#101b2d] px-5 py-10 text-center sm:px-10 sm:py-14">
            <div className="pointer-events-none absolute -left-16 -top-24 size-64 rounded-full bg-primary/30 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-24 -right-10 size-64 rounded-full bg-sky/20 blur-3xl" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl">
              <Logo className="justify-center" />
              <h2 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-cream sm:text-4xl balance">
                Apni marzi se social, <span className="text-gradient">aaj se.</span>
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted pretty">
                Apna Profile banao, apne log jodo, aur dekho ki privacy-first social bhi kitna maza aata hai.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
                {hasSavedAccount ? (
                  <button type="button" onClick={resumeSession} className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm font-extrabold text-[#15121f] hover:bg-white/90">
                    Wapas Aao <ArrowRight className="size-4" />
                  </button>
                ) : (
                  <button type="button" onClick={() => setOnboarding(true)} className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm font-extrabold text-[#15121f] hover:bg-white/90">
                    Shuru Karo <ArrowRight className="size-4" />
                  </button>
                )}
                {!hasSavedAccount && (
                  <button type="button" onClick={startDemo} className="tap inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-6 text-sm font-bold text-cream hover:bg-white/[0.12]">
                    <Play className="size-4 fill-current" /> Demo dekho
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative border-t border-white/[0.06] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-center text-[11px] text-muted sm:flex-row sm:text-left">
          <p>
            © 2026 NOVA · Apni marzi se social.{' '}
            {backend === 'supabase' && remoteReady
              ? 'Supabase-backed account — data aapke private account mein RLS ke saath safe rehta hai.'
              : 'Demo experience — data aapke browser mein rehta hai.'}
          </p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setGlossaryOpen(true)} className="font-semibold hover:text-cream">Feature Guide</button>
            <span>Made in India, for India 🇮🇳</span>
          </div>
        </div>
      </footer>

      <Modal
        open={loginOpen}
        onClose={closeLogin}
        title={forgotMode ? 'Password bhool gaye?' : 'Wapas aao'}
        subtitle={
          forgotMode
            ? 'Apna Account email daalo — hum reset link bhej denge. Link kholne par naya password set kar sakte ho.'
            : 'Apne email aur password se login karo — aapka Profile, Posts aur Chats wahin milenge.'
        }
        size="sm"
      >
        {forgotMode ? (
          resetSent ? (
            <div className="space-y-4 px-5 py-5 sm:px-6">
              <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-4 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300">
                  <MailCheck className="size-5" />
                </span>
                <p className="mt-3 text-sm font-extrabold text-cream">Reset link bhej diya!</p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  <span className="font-bold text-cream">{resetEmail.trim() || loginEmail.trim()}</span> par password reset link bheja hai. Inbox (aur spam) check karo —
                  link kholne par yahin naya password set karne ka screen khulega.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setResetSent(false);
                  setResetError('');
                }}
                className="tap inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-extrabold text-white hover:bg-primary-strong"
              >
                Login par wapas jao
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4 px-5 py-5 sm:px-6">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Account email</span>
                <input
                  value={resetEmail}
                  onChange={(event) => {
                    setResetEmail(event.target.value);
                    setResetError('');
                  }}
                  type="email"
                  autoComplete="email"
                  placeholder="ananya@college.edu"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                />
              </label>
              {resetError && (
                <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                  {resetError}
                </div>
              )}
              <button
                type="submit"
                disabled={resetBusy || !(resetEmail.trim() || loginEmail.trim())}
                className="tap inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MailCheck className="size-4" /> {resetBusy ? 'Reset link bhej rahe hain…' : 'Reset link bhejo'}
              </button>
              <p className="text-center text-xs text-muted">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetError('');
                  }}
                  className="font-bold text-primary-soft underline decoration-primary/40 underline-offset-2 hover:text-cream"
                >
                  Login par wapas jao
                </button>
              </p>
            </form>
          )
        ) : (
        <form onSubmit={handleLogin} className="space-y-4 px-5 py-5 sm:px-6">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Email</span>
            <input
              value={loginEmail}
              onChange={(event) => setLoginEmail(event.target.value)}
              type="email"
              autoComplete="email"
              placeholder="ananya@college.edu"
              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Password</span>
            <input
              value={loginPassword}
              onChange={(event) => setLoginPassword(event.target.value)}
              type="password"
              autoComplete="current-password"
              placeholder="Aapka password"
              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
            />
          </label>
          {loginError && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {loginError}
            </div>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="tap inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
          >
            <LogIn className="size-4" /> {loggingIn ? 'Login ho raha hai…' : 'Login karo'}
          </button>
          <p className="text-center text-xs text-muted">
            <button
              type="button"
              onClick={() => {
                setForgotMode(true);
                setResetEmail(loginEmail);
                setResetSent(false);
                setResetError('');
              }}
              className="font-bold text-primary-soft underline decoration-primary/40 underline-offset-2 hover:text-cream"
            >
              Password bhool gaye?
            </button>
          </p>
          <p className="text-center text-xs text-muted">
            Naye ho?{' '}
            <button
              type="button"
              onClick={() => {
                setLoginOpen(false);
                setOnboarding(true);
              }}
              className="font-bold text-primary-soft underline decoration-primary/40 underline-offset-2 hover:text-cream"
            >
              Naya Account banao
            </button>
          </p>
        </form>
        )}
      </Modal>

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}

function MiniLayer({ name, handle, gradient, initials, active, icon }: { name: string; handle: string; gradient: string; initials: string; active?: boolean; icon: React.ReactNode }) {
  return (
    <div className={cn('flex items-center gap-2 rounded-xl px-1.5 py-1.5', active ? 'bg-primary/15' : 'bg-white/[0.025]')}>
      <Avatar name={name} gradient={gradient} initials={initials} size="xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-bold text-cream">{name}</p>
        <p className="truncate text-[8px] text-muted">{handle}</p>
      </div>
      {icon}
    </div>
  );
}
