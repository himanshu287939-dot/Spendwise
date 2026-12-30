import { useState } from 'react'
import {
  ArrowLeft,
  Award,
  Code2,
  Cpu,
  Database,
  Gauge,
  Globe,
  Layers,
  Lock,
  Mail,
  MessageCircle,
  Palette,
  Phone,
  Rocket,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

interface CreatorViewProps {
  onBackToHub?: () => void
  onOpenPrivacy?: () => void
}

const ROLES = [
  {
    icon: Palette,
    label: 'DESIGNED BY',
    name: 'Himanshu',
    detail: 'UI / UX • Visual Direction • Fintech Experience',
  },
  {
    icon: Code2,
    label: 'DEVELOPED BY',
    name: 'Himanshu',
    detail: 'React • TypeScript • Supabase • Financial Engine',
  },
  {
    icon: Settings,
    label: 'MANAGED BY',
    name: 'Himanshu',
    detail: 'Maintenance • Security • Realtime Sync • Updates',
  },
]

const JOURNEY_STEPS = [
  {
    stage: 'STAGE 01',
    title: 'IDEA',
    desc: 'Understanding real personal-finance habits and turning consistent saving into an intuitive daily, weekly, and monthly system.',
  },
  {
    stage: 'STAGE 02',
    title: 'DESIGN',
    desc: 'Crafting a calm, high-contrast dark navy & emerald fintech interface built for clarity on both mobile and desktop.',
  },
  {
    stage: 'STAGE 03',
    title: 'DEVELOPMENT',
    desc: 'Engineering fixed-precision minor-unit math, Smart Affordability Checks, interactive calendars, and live Supabase sync.',
  },
  {
    stage: 'STAGE 04',
    title: 'TESTING',
    desc: 'Verifying leap years, timezone safety, duplicate prevention, Row Level Security, and cross-device persistence.',
  },
  {
    stage: 'STAGE 05',
    title: 'DEPLOYMENT',
    desc: 'Shipping to production on Vercel with edge caching rules, security headers, and zero-downtime releases.',
  },
  {
    stage: 'STAGE 06',
    title: 'MANAGEMENT',
    desc: 'Continuously refining user experience, monitoring reliability, and shipping thoughtful improvements.',
  },
]

const TECH_STACK = [
  { icon: Code2, label: 'React 19 + TypeScript' },
  { icon: Sparkles, label: 'Tailwind CSS v4' },
  { icon: Cpu, label: 'Vite 6 Production Build' },
  { icon: Database, label: 'Supabase PostgreSQL' },
  { icon: ShieldCheck, label: 'Row Level Security (RLS)' },
  { icon: Globe, label: 'Supabase Realtime Sync' },
  { icon: Lock, label: 'PKCE OAuth & Auth' },
  { icon: Layers, label: 'Recharts + Zod + Vitest' },
]

const RESPONSIBILITIES = [
  {
    icon: Palette,
    title: 'DESIGN',
    desc: 'UI / UX architecture and refined visual hierarchy',
  },
  {
    icon: Code2,
    title: 'DEVELOPMENT',
    desc: 'Full-stack frontend, database schema, and business logic',
  },
  {
    icon: Gauge,
    title: 'PERFORMANCE',
    desc: 'Fast load times, responsive mobile-first layouts, and smooth interactions',
  },
  {
    icon: ShieldCheck,
    title: 'SECURITY',
    desc: 'Strict RLS policies, input validation, and zero exposed secrets',
  },
  {
    icon: Rocket,
    title: 'DEPLOYMENT',
    desc: 'Automated GitHub workflows, Vercel production releases, and headers',
  },
  {
    icon: Award,
    title: 'EXPERIENCE',
    desc: 'Building a trustworthy product that feels effortless to use daily',
  },
]

export function CreatorView({ onBackToHub, onOpenPrivacy }: CreatorViewProps) {
  const [imgSrc, setImgSrc] = useState('./images/himanshu-full.jpg')

  return (
    <div className="space-y-10 pb-8 animate-fade-in">
      {onBackToHub && (
        <div>
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--emerald)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Savings Challenges
          </button>
        </div>
      )}

      {/* 1. Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[#081226] text-slate-100 px-6 py-12 sm:px-10 sm:py-16 text-center shadow-2xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-96 rounded-full bg-emerald-500/12 blur-3xl"
        />

        <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            This Experience Was Crafted By
          </span>

          <div className="mt-7 relative">
            <div className="absolute -inset-1.5 rounded-full bg-gradient-to-tr from-emerald-500/40 via-teal-400/20 to-emerald-300/40 blur-md" />
            <div className="relative h-52 w-52 sm:h-60 sm:w-60 rounded-full overflow-hidden border-2 border-emerald-400/80 bg-[#0d1930] shadow-2xl flex items-center justify-center">
              <img
                src={imgSrc}
                alt="Himanshu — Creator, Designer & Full-Stack Developer"
                onError={() => {
                  if (imgSrc !== './images/himanshu-portrait.jpg') {
                    setImgSrc('./images/himanshu-portrait.jpg')
                  }
                }}
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          <h1 className="mt-6 text-4xl sm:text-6xl font-extrabold tracking-[0.14em] text-white">
            HIMANSHU
          </h1>

          <p className="mt-3 text-xs sm:text-sm font-semibold uppercase tracking-[0.28em] text-emerald-300">
            Design • Code • Experience
          </p>

          <p className="mt-4 max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
            Full-stack builder behind <strong className="text-white">SpendWise</strong> — crafting
            calm, reliable financial tools and digital products engineered from first pixel to
            production deployment.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href="https://wa.me/919586479121?text=Hi%20Himanshu,%20I%20saw%20SpendWise%20and%20want%20to%20connect!"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Me
            </a>
            <a
              href="mailto:himanshu287939@gmail.com?subject=Inquiry%20for%20Himanshu%20(SpendWise)"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-5 py-2.5 text-sm font-semibold text-slate-100 hover:border-emerald-400/50 transition-colors"
            >
              <Mail className="h-4 w-4 text-emerald-400" />
              Email Me
            </a>
          </div>
        </div>
      </section>

      {/* 2. Behind The Experience */}
      <section className="space-y-5">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--emerald)]">
            Behind The Experience
          </div>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            More than just a web app.
          </h2>
          <p className="mt-2 text-sm text-[var(--ink-muted)] leading-relaxed">
            Every interaction, every calculation, and every screen has been thoughtfully designed,
            engineered, and maintained to deliver a seamless financial experience.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ROLES.map((role) => {
            const Icon = role.icon
            return (
              <div key={role.label} className="sw-card sw-card-interactive p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald-border)]">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--emerald)]">
                  {role.label}
                </div>
                <h3 className="mt-1 text-xl font-bold text-[var(--ink)]">{role.name}</h3>
                <p className="mt-2 text-xs text-[var(--ink-muted)] leading-relaxed">
                  {role.detail}
                </p>
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. Development Journey */}
      <section className="space-y-5">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--emerald)]">
            Workflow & Process
          </div>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            The Development Journey
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {JOURNEY_STEPS.map((step) => (
            <div key={step.stage} className="sw-card p-5 space-y-2">
              <span className="inline-block text-[11px] font-bold font-mono-num tracking-wider text-[var(--emerald)]">
                {step.stage}
              </span>
              <h3 className="text-lg font-bold text-[var(--ink)]">{step.title}</h3>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Built With Technology */}
      <section className="sw-card p-6 sm:p-8 text-center space-y-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--emerald)]">
            Technical Architecture
          </div>
          <h2 className="mt-1.5 text-2xl font-bold text-[var(--ink)]">Built With Modern Stack</h2>
        </div>

        <div className="flex flex-wrap justify-center gap-2.5">
          {TECH_STACK.map((tech) => {
            const Icon = tech.icon
            return (
              <div
                key={tech.label}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2 text-xs sm:text-sm font-medium text-[var(--ink)]"
              >
                <Icon className="h-4 w-4 text-[var(--emerald)]" />
                {tech.label}
              </div>
            )
          })}
        </div>
      </section>

      {/* 5. What I Handle */}
      <section className="space-y-5">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--emerald)]">
            Responsibilities
          </div>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-[var(--ink)]">
            What I Handle
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {RESPONSIBILITIES.map((item) => {
            const Icon = item.icon
            return (
              <div key={item.title} className="sw-card p-5 flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald-border)]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-wide text-[var(--ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 6. Creator Statement */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] px-6 py-12 text-center space-y-3">
        <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink)]">
          I DON&apos;T JUST BUILD WEBSITES.
        </h2>
        <p className="text-xl sm:text-3xl font-bold text-[var(--emerald)]">
          I BUILD EXPERIENCES PEOPLE REMEMBER.
        </p>
        <p className="max-w-xl mx-auto text-sm text-[var(--ink-muted)] leading-relaxed pt-1">
          From the first line of code to every security update and feature release that follows,
          SpendWise is built and maintained with precision and care.
        </p>
      </section>

      {/* 7. Work With Me CTA */}
      <section className="rounded-3xl border border-[var(--emerald-border)] bg-[#081226] text-slate-100 p-6 sm:p-10 text-center space-y-5 shadow-xl">
        <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-300">
          Want a Premium Website or Web App?
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-white">
          Let&apos;s Build Your Digital Experience
        </h2>
        <p className="max-w-2xl mx-auto text-sm text-slate-300 leading-relaxed">
          Whether you need a fintech dashboard, e-commerce storefront, or custom full-stack SaaS
          platform — I design, develop, deploy, and maintain complete high-converting products.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="https://wa.me/919586479121?text=Hi%20Himanshu,%20I%20want%20a%20website%20built%20for%20my%20business!"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#20bd5a] px-6 py-3 text-sm font-bold text-slate-950 transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp (+91 9586479121)
          </a>

          <a
            href="tel:+919586479121"
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 px-6 py-3 text-sm font-bold text-slate-950 transition-colors"
          >
            <Phone className="h-4 w-4" />
            Call Direct (+91 9586479121)
          </a>

          <a
            href="mailto:himanshu287939@gmail.com?subject=Website%20Inquiry%20for%20Himanshu"
            className="inline-flex items-center gap-2 rounded-full border border-slate-600 bg-slate-900/80 hover:border-emerald-400 px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            <Mail className="h-4 w-4 text-emerald-400" />
            himanshu287939@gmail.com
          </a>
        </div>
      </section>

      {/* 8. Signature Footer */}
      <footer className="pt-4 text-center space-y-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--emerald)]">
          Crafted With Code • Maintained With Passion
        </p>
        <div className="text-2xl font-extrabold tracking-[0.18em] text-[var(--ink)]">HIMANSHU</div>
        <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ink-muted)]">
          Developer • Designer • Creator
        </div>
        <div className="mx-auto h-px w-24 bg-[var(--border-strong)] my-3" />
        <p className="text-xs text-[var(--ink-muted)]">
          © 2026 HIMANSHU — ALL RIGHTS RESERVED
          {onOpenPrivacy && (
            <>
              {' · '}
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="text-[var(--emerald)] hover:underline font-medium"
              >
                Privacy Policy
              </button>
            </>
          )}
        </p>
      </footer>
    </div>
  )
}
