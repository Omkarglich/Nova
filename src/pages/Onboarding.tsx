import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  EyeOff,
  Globe2,
  GraduationCap,
  LockKeyhole,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { Avatar } from '../components/ui/Avatar';
import { useApp } from '../store/AppContext';
import { GRADIENTS, INTERESTS, PRIVACY_COLLEGES } from '../lib/brand';
import { SEED_PUBLIC_LAYERS } from '../data/seed';
import { isSupabaseConfigured } from '../lib/supabase';
import { cn, initialsOf, normalizeHandle } from '../lib/utils';
import type { LayerPrivacy } from '../types';
import {
  EMAIL_VERIFICATION_ENABLED,
  type SignupDraft,
  type VerificationMethod,
} from '../lib/signupVerification';

const STEPS = [
  { id: 1, title: 'Account', hint: 'Aap kaun ho' },
  { id: 2, title: 'Aapka Profile', hint: 'Duniya kya dekhegi' },
  { id: 3, title: 'Interests & Privacy', hint: 'Kya pasand, kitni privacy' },
  { id: 4, title: 'Email Verify', hint: 'Inbox check karo' },
];

const CUSTOM_COLLEGE = '__custom_college__';

export function Onboarding({ onBack }: { onBack: () => void }) {
  const {
    completeOnboarding,
    pendingSignup,
    resendVerificationEmail,
    completePendingOnboarding,
    cancelPendingSignup,
  } = useApp();
  const initialDraft = pendingSignup?.draft;
  const initialCollegeIsCustom = Boolean(initialDraft?.college && !PRIVACY_COLLEGES.includes(initialDraft.college));
  const [step, setStep] = useState(pendingSignup ? 4 : 1);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [verification, setVerification] = useState<{ email: string; method: VerificationMethod } | null>(null);

  const [name, setName] = useState(initialDraft?.name ?? '');
  const [email, setEmail] = useState(initialDraft?.email ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [collegeChoice, setCollegeChoice] = useState(
    initialCollegeIsCustom ? CUSTOM_COLLEGE : initialDraft?.college || PRIVACY_COLLEGES[0],
  );
  const [customCollege, setCustomCollege] = useState(initialCollegeIsCustom ? initialDraft?.college ?? '' : '');

  const [layerName, setLayerName] = useState(initialDraft?.layerName ?? '');
  const [handle, setHandle] = useState(initialDraft?.handle?.replace(/^@/, '') ?? '');
  const [handleTouched, setHandleTouched] = useState(Boolean(initialDraft));
  const [bio, setBio] = useState(initialDraft?.bio ?? '');
  const [privacy, setPrivacy] = useState<LayerPrivacy>(initialDraft?.privacy ?? 'niji');

  const [interests, setInterests] = useState<string[]>(
    initialDraft?.interests?.length ? initialDraft.interests : ['Campus', 'Chai', 'Music'],
  );

  const editingPending = Boolean(pendingSignup);
  const visibleSteps = EMAIL_VERIFICATION_ENABLED ? STEPS : STEPS.slice(0, 3);
  const college = collegeChoice === CUSTOM_COLLEGE ? customCollege.trim() : collegeChoice;
  const effectiveHandle = useMemo(() => {
    const source = handleTouched ? handle : layerName || name.split(' ')[0] || 'mera.profile';
    return normalizeHandle(source) || '@mera.profile';
  }, [handle, handleTouched, layerName, name]);
  const pendingVerified = Boolean(pendingSignup?.verified);
  const verifyEmail = pendingSignup?.draft.email ?? verification?.email ?? email.trim();
  const verificationMethod: VerificationMethod = pendingSignup?.method ?? verification?.method ?? 'confirm';

  const buildDraft = (): SignupDraft => ({
    name: name.trim(),
    email: pendingSignup?.draft.email ?? email.trim(),
    college,
    handle: effectiveHandle,
    bio: bio.trim(),
    privacy,
    interests: [...interests],
    layerName: layerName.trim() || undefined,
  });

  const goNext = async () => {
    if (submitting) return;
    setError('');
    setInfo('');
    if (step === 1) {
      if (name.trim().length < 2) return setError('Apna naam likho (kam se kam 2 letters).');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Sahi email address likho — jaise aarav@college.edu.');
      if (isSupabaseConfigured && !editingPending) {
        if (password.length < 6) return setError('Password kam se kam 6 characters ka rakho.');
        if (password !== confirmPassword) return setError('Dono passwords match nahi kar rahe. Dobara check karo.');
      }
      if (collegeChoice === CUSTOM_COLLEGE) {
        if (customCollege.trim().length < 2) return setError('Custom college ka naam likho (kam se kam 2 letters).');
        if (customCollege.trim().length > 120) return setError('College ka naam 120 characters se chhota rakho.');
      } else if (!collegeChoice) {
        return setError('Apna college chuno.');
      }
      if (!layerName.trim()) setLayerName(name.trim().split(/\s+/)[0]);
      setStep(2);
      return;
    }
    if (step === 2) {
      if (layerName.trim().length < 2) return setError('Profile name kam se kam 2 letters ka ho.');
      if (effectiveHandle.length < 4) return setError('Handle kam se kam 3 characters ka ho.');
      if (SEED_PUBLIC_LAYERS.some((layer) => layer.handle.toLowerCase() === effectiveHandle.toLowerCase())) {
        return setError('Ye handle pehle se kisi ke paas hai. Kuch aur try karo — jaise @aarav.me.');
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      if (interests.length < 3) return setError('Kam se kam 3 Interests chuno — isse Discover better lagega.');
      setSubmitting(true);
      if (pendingSignup) {
        const result = await completePendingOnboarding(buildDraft(), password);
        if (!result.ok) {
          setError(result.error ?? 'Profile complete nahi hua. Dobara try karo.');
          setSubmitting(false);
          return;
        }
        setStep(4);
        setSubmitting(false);
        return;
      }
      const result = await completeOnboarding({
        name: name.trim(),
        email: email.trim(),
        college,
        handle: effectiveHandle,
        bio: bio.trim(),
        privacy,
        interests,
        layerName: layerName.trim(),
        password,
      });
      if (!result.ok) {
        setError(result.error ?? 'Account nahi ban paya. Dobara try karo.');
        setSubmitting(false);
        return;
      }
      if (result.verificationRequired) {
        setVerification({ email: result.email ?? email.trim(), method: result.method ?? 'confirm' });
        setError('');
        setInfo('');
        setStep(4);
      }
      setSubmitting(false);
    }
  };

  const handleCompletePending = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    setInfo('');
    const result = await completePendingOnboarding(pendingSignup ? buildDraft() : undefined, password);
    if (!result.ok) {
      setError(result.error ?? 'Profile complete nahi hua. Dobara try karo.');
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    setError('');
    setInfo('');
    const result = await resendVerificationEmail();
    setResending(false);
    if (!result.ok) {
      setError(result.error ?? 'Verification email nahi bhej paye. Dobara try karo.');
      return;
    }
    setInfo('Naya verification link bhej diya — inbox (aur Spam) check karo.');
  };

  const handleCancelPending = async () => {
    if (cancelling || submitting) return;
    setCancelling(true);
    setError('');
    setInfo('');
    await cancelPendingSignup();
    setCancelling(false);
    setVerification(null);
    setPassword('');
    setConfirmPassword('');
    setStep(1);
  };

  const goBack = () => {
    if (submitting) return;
    setError('');
    if (step === 1) onBack();
    else setStep((value) => value - 1);
  };

  const toggleInterest = (interest: string) => {
    setInterests((previous) => {
      if (previous.includes(interest)) return previous.filter((item) => item !== interest);
      if (previous.length >= 6) return previous;
      return [...previous, interest];
    });
  };

  return (
    <div className="mesh-bg relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-0 dot-grid opacity-40" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-24 top-1/3 size-80 rounded-full bg-primary/20 blur-[120px]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-16 top-10 size-72 rounded-full bg-sky/10 blur-[110px]" aria-hidden="true" />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <Logo />
          <button
            type="button"
            onClick={onBack}
            className="tap inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-muted hover:text-cream"
          >
            <ArrowLeft className="size-3.5" /> Wapas
          </button>
        </header>

        <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 py-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
          <aside className="hidden lg:block">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.18em] text-primary-soft">
              <Sparkles className="size-3" /> Shuruaat
            </span>
            <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-cream balance">
              Do minute mein apna <span className="text-gradient">NOVA</span> taiyaar karo.
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted pretty">
              Ek Account, apna Profile. Duniya ko sirf wahi dikhega jo aap chunoge — baaki sab aapke control mein.
            </p>

            <div className="mt-8 space-y-3">
              {visibleSteps.map((item) => {
                const active = step === item.id;
                const done = step > item.id;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition',
                      active ? 'border-primary/40 bg-primary/10' : done ? 'border-emerald-400/20 bg-emerald-400/[0.05]' : 'border-white/[0.06] bg-white/[0.02]',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-8 shrink-0 place-items-center rounded-full text-xs font-extrabold',
                        active ? 'bg-primary text-white' : done ? 'bg-emerald-400 text-emerald-950' : 'bg-white/[0.06] text-muted',
                      )}
                    >
                      {done ? <Check className="size-4" strokeWidth={3} /> : item.id}
                    </span>
                    <div>
                      <p className={cn('text-sm font-bold', active || done ? 'text-cream' : 'text-muted')}>{item.title}</p>
                      <p className="text-[11px] text-muted/80">{item.hint}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex items-start gap-2.5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
              <p className="text-[11.5px] leading-relaxed text-muted">
                <span className="font-bold text-cream">Privacy pehle se on.</span> Private Profile default hai, read receipts off, online status off, aur contact sync kabhi automatic nahi.
              </p>
            </div>
          </aside>

          <section className="glass-strong relative mx-auto w-full max-w-xl overflow-hidden rounded-[30px] border border-white/10 p-5 shadow-[0_36px_100px_-30px_rgba(0,0,0,0.9)] sm:p-7">
            <div className="mb-5 flex items-center gap-2 lg:hidden">
              {visibleSteps.map((item) => (
                <span key={item.id} className={cn('h-1.5 flex-1 rounded-full', step >= item.id ? 'bg-primary' : 'bg-white/10')} />
              ))}
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              {visibleSteps.map((item) => (
                <span key={item.id} className={cn('h-1.5 flex-1 rounded-full', step >= item.id ? 'bg-primary' : 'bg-white/10')} />
              ))}
            </div>

            <div className="mt-6">
              {step === 1 && (
                <div className="animate-fade-up">
                  <StepTitle eyebrow="Step 1 · Account" title="Aap kaun ho?" text="Account bilkul private rehta hai. Isse sirf aapka login aur Privacy settings judte hain." />
                  <div className="mt-5 space-y-4">
                    <Field label="Aapka naam">
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Jaise: Ananya Sharma"
                        autoComplete="name"
                        className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                      />
                    </Field>
                    <Field label="Email address">
                      <input
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="ananya@college.edu"
                        type="email"
                        autoComplete="email"
                        disabled={editingPending}
                        className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50 disabled:cursor-not-allowed disabled:opacity-65"
                      />
                      <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
                        <GraduationCap className="mt-0.5 size-3.5 shrink-0 text-sky-300" />
                        {editingPending
                          ? 'Email verification se juda hai, isliye abhi badal nahi sakte. Badalna ho to “Email galat hai? Wapas badlo” dabao.'
                          : isSupabaseConfigured
                            ? EMAIL_VERIFICATION_ENABLED
                              ? 'Isi email par verification link aayega. College email se baad mein “Campus Verified” badge mil sakta hai.'
                              : 'Isi email se NOVA login hoga. Email verification abhi off hai — profile turant ban jayega.'
                            : 'College email se baad mein “Campus Verified” badge mil sakta hai. Demo mode mein email verify nahi hota.'}
                      </p>
                    </Field>
                    {isSupabaseConfigured && !editingPending && (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Password">
                            <input
                              value={password}
                              onChange={(event) => setPassword(event.target.value)}
                              placeholder="Kam se kam 6 characters"
                              type="password"
                              autoComplete="new-password"
                              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                            />
                          </Field>
                          <Field label="Password dobara">
                            <input
                              value={confirmPassword}
                              onChange={(event) => setConfirmPassword(event.target.value)}
                              placeholder="Wahi password phir se"
                              type="password"
                              autoComplete="new-password"
                              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                            />
                          </Field>
                        </div>
                        <p className="flex items-center gap-1.5 text-[11px] text-muted">
                          <ShieldCheck className="size-3.5 text-emerald-300" />{' '}
                          {EMAIL_VERIFICATION_ENABLED
                            ? 'Signup ke baad isi email par verification link aayega.'
                            : 'Email verification abhi off hai — signup ke turant baad Profile ban jayega.'}{' '}
                          Password sirf Supabase Auth ke paas safe rehta hai.
                        </p>
                      </>
                    )}
                    <Field label="Aapka college">
                      <select
                        value={collegeChoice}
                        onChange={(event) => {
                          setCollegeChoice(event.target.value);
                          setError('');
                        }}
                        className="h-12 w-full appearance-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream transition focus:border-primary/50"
                      >
                        {PRIVACY_COLLEGES.map((item) => (
                          <option key={item} value={item} className="bg-[#1B1B2B]">
                            {item}
                          </option>
                        ))}
                        <option value={CUSTOM_COLLEGE} className="bg-[#1B1B2B]">
                          Other — apna college likho
                        </option>
                      </select>
                      {collegeChoice === CUSTOM_COLLEGE && (
                        <div className="mt-2.5 animate-fade-up">
                          <input
                            value={customCollege}
                            onChange={(event) => {
                              setCustomCollege(event.target.value);
                              setError('');
                            }}
                            placeholder="Apne college ka naam likho — jaise IIT Bombay"
                            aria-label="Custom college ka naam"
                            maxLength={120}
                            autoFocus
                            className="h-12 w-full rounded-xl border border-primary/35 bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/60"
                          />
                          <p className="mt-1.5 text-[11px] text-muted">List mein nahi mila? Apne college ka poora naam yahan likho.</p>
                        </div>
                      )}
                      <p className="mt-1.5 text-[11px] text-muted">College aapke public Profile par tabhi dikhega jab aap khud batayenge.</p>
                    </Field>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="animate-fade-up">
                  <StepTitle eyebrow="Step 2 · Aapka Profile" title="Duniya aapko kaise dekhe?" text="Profile aapki public pehchaan hai. Har Account ka ek hi Profile hota hai — naam, handle aur privacy kabhi bhi badal sakte ho." />
                  <div className="mt-5 space-y-4">
                    <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                      <Avatar name={layerName || name || 'NOVA'} gradient={GRADIENTS.violet} initials={initialsOf(layerName || name || 'N')} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-base font-bold text-cream">{layerName.trim() || 'Aapka Profile'}</p>
                        <p className="truncate text-xs text-muted">{effectiveHandle}</p>
                      </div>
                      <span className="rounded-full bg-white/[0.06] px-2 py-1 text-[10px] font-bold text-muted">Preview</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Profile name">
                        <input
                          value={layerName}
                          onChange={(event) => setLayerName(event.target.value)}
                          placeholder="Jaise: Ananya"
                          className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                        />
                      </Field>
                      <Field label="Handle">
                        <div className="relative">
                          <input
                            value={handleTouched ? handle : effectiveHandle.replace(/^@/, '')}
                            onChange={(event) => {
                              setHandleTouched(true);
                              setHandle(event.target.value);
                            }}
                            placeholder="ananya"
                            className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] pl-8 pr-3 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                          />
                          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">@</span>
                        </div>
                      </Field>
                    </div>
                    <Field label="Bio (optional)">
                      <textarea
                        value={bio}
                        onChange={(event) => setBio(event.target.value)}
                        rows={2}
                        maxLength={140}
                        placeholder="Ek line mein apne baare mein..."
                        className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                      />
                    </Field>

                    <div>
                      <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Profile privacy</span>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setPrivacy('niji')}
                          aria-pressed={privacy === 'niji'}
                          className={cn(
                            'tap rounded-2xl border p-3.5 text-left transition',
                            privacy === 'niji' ? 'border-primary/55 bg-primary/12' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15]',
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="grid size-8 place-items-center rounded-xl bg-primary/15 text-primary-soft"><LockKeyhole className="size-4" /></span>
                            {privacy === 'niji' && <Check className="size-4 text-primary-soft" />}
                          </div>
                          <p className="mt-2.5 text-sm font-bold text-cream">Private Profile</p>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">Sirf approved followers. Discover mein nahi dikhega. Nayi follow request aap approve karoge.</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrivacy('khula')}
                          aria-pressed={privacy === 'khula'}
                          className={cn(
                            'tap rounded-2xl border p-3.5 text-left transition',
                            privacy === 'khula' ? 'border-sky-400/55 bg-sky-400/10' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15]',
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="grid size-8 place-items-center rounded-xl bg-sky-400/15 text-sky-300"><Globe2 className="size-4" /></span>
                            {privacy === 'khula' && <Check className="size-4 text-sky-300" />}
                          </div>
                          <p className="mt-2.5 text-sm font-bold text-cream">Public Profile</p>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">Discover mein dikh sakta hai aur koi bhi follow request bhej sakta hai. Aap kabhi bhi Private kar sakte ho.</p>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="animate-fade-up">
                  <StepTitle eyebrow="Step 3 · Interests & Privacy" title="Kya pasand hai, aur kitni privacy?" text="Kam se kam 3 Interests chuno. Isse Discover ke Profiles aur Posts aapke liye better honge." />
                  <div className="mt-5">
                    <div className="flex flex-wrap gap-1.5">
                      {INTERESTS.map((interest) => {
                        const active = interests.includes(interest.name);
                        return (
                          <button
                            key={interest.name}
                            type="button"
                            onClick={() => toggleInterest(interest.name)}
                            aria-pressed={active}
                            className={cn(
                              'tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                              active
                                ? 'border-primary/55 bg-primary/20 text-cream'
                                : 'border-white/[0.08] bg-white/[0.03] text-muted hover:border-white/[0.16] hover:text-cream',
                            )}
                          >
                            <span aria-hidden="true">{interest.emoji}</span> {interest.name}
                            {active && <Check className="size-3 text-primary-soft" />}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2.5 text-[11px] text-muted">{interests.length}/6 chuni hui · kam se kam 3 zaroori</p>

                    <div className="mt-5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="size-4 text-emerald-300" />
                        <p className="text-xs font-bold text-cream">Aapki shuruaati Privacy</p>
                        <span className="ml-auto rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">Safe defaults</span>
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {[
                          { icon: EyeOff, text: 'Read receipts off' },
                          { icon: EyeOff, text: 'Online status off' },
                          { icon: UserRound, text: 'DM sirf followers se' },
                          { icon: Sparkles, text: 'Personalized ads off' },
                        ].map((item) => (
                          <div key={item.text} className="flex items-center gap-2 rounded-xl bg-black/15 px-2.5 py-2 text-[11.5px] font-medium text-cream/85">
                            <item.icon className="size-3.5 text-emerald-300" /> {item.text}
                          </div>
                        ))}
                      </div>
                      <p className="mt-3 text-[11px] leading-relaxed text-muted">
                        Sab kuch baad mein <span className="font-bold text-emerald-200">Privacy</span> se badal sakte ho — aur har badlav ka <span className="font-semibold text-cream">Consent History</span> banta rahega.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {EMAIL_VERIFICATION_ENABLED && step === 4 && (
                <div className="animate-fade-up">
                  {pendingVerified ? (
                    <>
                      <div className="flex items-start gap-3">
                        <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
                          <MailCheck className="size-7" />
                        </span>
                        <StepTitle
                          eyebrow="Step 4 · Email verified"
                          title="Email verify ho gaya! ✓"
                          text={`${verifyEmail} verify ho gaya. Bas ek click — aapki NOVA Profile aur chaaron Life Modes ban jayenge.`}
                        />
                      </div>
                      <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-200">Profile preview</p>
                        <div className="mt-3 flex items-center gap-3">
                          <Avatar
                            name={layerName || name || 'NOVA'}
                            gradient={GRADIENTS.violet}
                            initials={initialsOf(layerName || name || 'N')}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-base font-bold text-cream">{layerName.trim() || name || 'Aapka Profile'}</p>
                            <p className="truncate text-xs text-muted">{effectiveHandle} · {college}</p>
                            <p className="mt-1 truncate text-[11px] text-muted">{verifyEmail}</p>
                          </div>
                        </div>
                      </div>
                      {verificationMethod === 'confirm' && (
                        <div className="mt-4">
                          <Field label="Password (agar link dusre device pe khola ho)">
                            <input
                              value={password}
                              onChange={(event) => setPassword(event.target.value)}
                              placeholder="Apna signup password"
                              type="password"
                              autoComplete="current-password"
                              className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 text-sm text-cream placeholder:text-muted/55 transition focus:border-primary/50"
                            />
                            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                              Isi browser mein link khola tha to password ki zaroorat nahi. Dusre device se verify kiya ho to yahan password daal ke Profile complete karo.
                            </p>
                          </Field>
                        </div>
                      )}
                      {error && (
                        <div role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                          {error}
                        </div>
                      )}
                      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={() => void handleCompletePending()}
                          disabled={submitting}
                          className="tap inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
                        >
                          {submitting ? 'Profile ban raha hai…' : 'Profile complete karo'} {!submitting && <ArrowRight className="size-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStep(2);
                            setError('');
                            setInfo('');
                          }}
                          disabled={submitting}
                          className="tap inline-flex h-12 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 text-xs font-bold text-muted hover:bg-white/[0.06] hover:text-cream disabled:opacity-60"
                        >
                          Details edit karo
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start gap-3">
                        <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-sky-400/25 bg-sky-400/10 text-sky-300">
                          <MailCheck className="size-7" />
                        </span>
                        <StepTitle
                          eyebrow="Step 4 · Email verification"
                          title="Apna email verify karo"
                          text={`Humne ${verifyEmail} par verification link bheja hai. Inbox (aur Spam) kholo, link par click karo — phir yahin se Profile complete ho jayega.`}
                        />
                      </div>
                      <div className="mt-5 space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
                        {[
                          'Email inbox kholo — subject “Confirm your signup” ya “Magic Link” ho sakta hai.',
                          'Email ke andar diye link par click karo. Link isi browser mein kholna sabse aasaan hai.',
                          'Wapas yahan aao aur “Maine email verify kar liya” dabao — Profile turant ban jayega.',
                        ].map((line, index) => (
                          <div key={line} className="flex items-start gap-2.5 text-[12px] leading-relaxed text-muted">
                            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-sky-400/15 text-[10px] font-extrabold text-sky-200">
                              {index + 1}
                            </span>
                            <span>{line}</span>
                          </div>
                        ))}
                        <p className="flex items-start gap-2 border-t border-white/[0.06] pt-2.5 text-[11px] leading-relaxed text-muted/85">
                          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-300" />
                          Verification ke bina aapka NOVA Profile nahi banta — isse spam aur galat email se account banne se bachav hota hai.
                        </p>
                      </div>
                      {info && (
                        <div role="status" className="mt-4 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3.5 py-2.5 text-xs font-medium text-sky-100">
                          {info}
                        </div>
                      )}
                      {error && (
                        <div role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                          {error}
                        </div>
                      )}
                      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          onClick={() => void handleCompletePending()}
                          disabled={submitting || resending}
                          className="tap inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
                        >
                          {submitting ? 'Check ho raha hai…' : 'Maine email verify kar liya'} {!submitting && <Check className="size-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResend()}
                          disabled={resending || submitting}
                          className="tap inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 text-xs font-bold text-cream hover:bg-white/[0.07] disabled:opacity-60"
                        >
                          <RefreshCw className={cn('size-3.5', resending && 'animate-spin')} />
                          {resending ? 'Bhej rahe hain…' : 'Email dobara bhejo'}
                        </button>
                      </div>
                      <div className="mt-4 flex flex-col items-center gap-1 text-center">
                        <button
                          type="button"
                          onClick={() => void handleCancelPending()}
                          disabled={cancelling || submitting || resending}
                          className="tap text-[11.5px] font-bold text-muted underline decoration-white/20 underline-offset-2 hover:text-cream disabled:opacity-50"
                        >
                          {cancelling ? 'Cancel ho raha hai…' : 'Email galat hai? Wapas badlo'}
                        </button>
                        <p className="text-[10.5px] text-muted/65">Email badalne par purana adhoora signup cancel ho jayega.</p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {step !== 4 && error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                {error}
              </div>
            )}

            {step !== 4 && (
              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={submitting}
                  className="tap inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-muted hover:bg-white/[0.05] hover:text-cream disabled:opacity-50"
                >
                  <ArrowLeft className="size-4" /> {step === 1 ? 'Wapas' : 'Peeche'}
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  disabled={submitting}
                  className="tap inline-flex h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-primary-strong via-primary to-fuchsia-500 px-5 text-sm font-extrabold text-white shadow-[0_14px_36px_-14px_rgba(139,92,246,0.95)] hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
                >
                  {step === 3 ? (submitting ? 'Profile ban raha hai…' : 'NOVA kholo') : 'Aage badho'} {!submitting && <ArrowRight className="size-4" />}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function StepTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary-soft">{eyebrow}</p>
      <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-cream">{title}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted pretty">{text}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{label}</span>
      {children}
    </label>
  );
}
