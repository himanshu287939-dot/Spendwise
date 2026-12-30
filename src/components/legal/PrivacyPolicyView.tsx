import { ArrowLeft, Database, Lock, Mail, ShieldCheck, Trash2, UserCheck } from 'lucide-react'

interface PrivacyPolicyViewProps {
  onBackToHub: () => void
  onOpenCreator?: () => void
}

export function PrivacyPolicyView({ onBackToHub, onOpenCreator }: PrivacyPolicyViewProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--emerald)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Savings Challenges
        </button>
        <span className="text-xs font-mono-num text-[var(--ink-muted)]">
          Last Updated: December 30, 2026
        </span>
      </div>

      {/* Header */}
      <section className="sw-card p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-3 py-1 text-xs font-semibold text-[var(--emerald-ink)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          SpendWise Privacy &amp; Data Protection
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--ink)]">Privacy Policy</h1>
        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
          SpendWise — Savings Challenge Hub (&ldquo;SpendWise&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;)
          is built by{' '}
          {onOpenCreator ? (
            <button
              type="button"
              onClick={onOpenCreator}
              className="font-semibold text-[var(--emerald)] hover:underline"
            >
              Himanshu
            </button>
          ) : (
            <strong>Himanshu</strong>
          )}
          . We respect your financial privacy. This policy explains what data SpendWise collects,
          how it is stored and protected, and how you stay in full control of your records.
        </p>
      </section>

      {/* Core Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="sw-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <UserCheck className="h-4 w-4 text-[var(--emerald)]" />
            1. Account &amp; Authentication Data
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            When you sign in using <strong>Google OAuth</strong>, <strong>Email</strong>, or{' '}
            <strong>Mobile Number (OTP)</strong> via Supabase Auth, we receive only the basic
            identity fields needed to create and sync your account: your unique user ID, email
            address or phone number, display name, and profile avatar URL (if provided by Google).
          </p>
        </section>

        <section className="sw-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <Database className="h-4 w-4 text-[var(--emerald)]" />
            2. Savings &amp; Financial Records
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            We store only the savings plans you create (challenges, contribution schedules,
            confirmed deposit amounts, deposit dates, optional notes, and reminder preferences).
            SpendWise does <strong>not</strong> connect to your bank account, collect UPI PINs, or
            store credit/debit card numbers.
          </p>
        </section>

        <section className="sw-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <Lock className="h-4 w-4 text-[var(--emerald)]" />
            3. Row Level Security &amp; Storage
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            Cloud data is stored in <strong>Supabase PostgreSQL</strong> over HTTPS/TLS and
            protected by strict <strong>Row Level Security (RLS)</strong> policies scoped to{' '}
            <code className="font-mono-num">auth.uid()</code>. No other user can read, modify, or
            delete your savings records. In Local Mode (when signed out), data remains strictly in
            your browser&apos;s <code className="font-mono-num">localStorage</code> and is never
            uploaded without your explicit action.
          </p>
        </section>

        <section className="sw-card p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
            <Trash2 className="h-4 w-4 text-[var(--emerald)]" />
            4. Data Export &amp; Deletion
          </div>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            You can export your complete contribution ledger as a CSV file anytime from{' '}
            <strong>Analytics &amp; Reports</strong>, delete individual challenges or deposit entries
            directly inside the app, or request full account deletion by contacting us below. We
            never sell, rent, or share your personal or financial data with third-party advertisers.
          </p>
        </section>
      </div>

      {/* Contact */}
      <section className="sw-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-[var(--ink)]">Questions or Data Requests?</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Contact the creator directly for privacy questions, data export help, or account removal.
          </p>
        </div>
        <a
          href="mailto:himanshu287939@gmail.com?subject=SpendWise%20Privacy%20Inquiry"
          className="sw-btn-secondary text-xs shrink-0"
        >
          <Mail className="h-3.5 w-3.5 text-[var(--emerald)]" />
          himanshu287939@gmail.com
        </a>
      </section>
    </div>
  )
}
