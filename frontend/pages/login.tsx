import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  AlertCircle,
  LogIn,
  UserPlus,
  CheckCircle2,
  ShieldCheck,
  Users,
  ArrowRight,
} from 'lucide-react';
import NativeModal from '@/components/NativeModal';
import RecaptchaBox, { executeRecaptcha } from '@/components/RecaptchaBox';
import { usePortal } from '@/lib/store';
import { UserRole } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { hydrated, user, login, loginWithGoogle, signup, resetPassword, verifyCaptcha } =
    usePortal();

  const [portal, setPortal] = useState<UserRole>('DSA');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState('');

  useEffect(() => {
    if (hydrated && user) {
      router.replace('/');
    }
  }, [hydrated, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    if (process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY) {
      try {
        const token = await executeRecaptcha(mode === 'signup' ? 'signup' : 'login');
        if (!token) {
          setSubmitting(false);
          setError('Could not complete Google reCAPTCHA check. Please try again.');
          return;
        }
        const capCheck = await verifyCaptcha(token);
        if (!capCheck.ok) {
          setSubmitting(false);
          setError(capCheck.error || 'reCAPTCHA verification failed. Please try again.');
          return;
        }
      } catch {
        setSubmitting(false);
        setError('Google reCAPTCHA check failed. Please refresh and try again.');
        return;
      }
    }

    const result =
      portal === 'ADMIN'
        ? await login(email, password, 'ADMIN')
        : mode === 'signin'
        ? await login(email, password, 'DSA')
        : await signup(name, email, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error || 'Authentication failed.');
      return;
    }
    router.push('/');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetError('');
    const res = await resetPassword(resetEmail);
    if (!res.ok) {
      setResetError(res.error || 'Could not send reset email.');
      return;
    }
    setResetSent(true);
  };

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="brand-mark" aria-hidden="true">
            RF
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.08rem', color: 'var(--brand-navy)' }}>
              Ramoli Finance
            </div>
            <div style={{ fontSize: '0.75rem', color: '#8c6e45' }}>
              DSA Partner Network Portal
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Link href="/register" className="btn btn-gold-outline btn-sm">
            Register as DSA
          </Link>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setPortal('ADMIN');
              setMode('signin');
              setError('');
              document.getElementById('email')?.focus();
            }}
          >
            <ShieldCheck size={14} /> Admin Login
          </button>
        </div>
      </header>

      <div className="landing-grid">
        {/* Left: Ramoli Finance Brand Hero */}
        <section aria-label="About Ramoli Finance">
          <div className="trust-pill">
            <span className="trust-dot" aria-hidden="true" />
            <span>RBI Registered NBFC | Trusted by 50,000+ Borrowers</span>
          </div>

          <h1 className="hero-heading">
            Your Trusted
            <br />
            Financial
            <br />
            Partner in India
          </h1>

          <p className="hero-subtitle">
            Ramoli Finance offers fast, transparent, and flexible loan solutions for individuals and
            businesses. From personal loans to MSME and gold financing — partner with us to grow
            your DSA network.
          </p>

          <ul className="hero-checklist">
            <li>
              <CheckCircle2 size={20} color="#16a34a" style={{ flexShrink: 0 }} />
              <span>Loans from ₹50,000 to ₹5 Crore</span>
            </li>
            <li>
              <CheckCircle2 size={20} color="#16a34a" style={{ flexShrink: 0 }} />
              <span>Quick disbursal in 48 hours</span>
            </li>
            <li>
              <CheckCircle2 size={20} color="#16a34a" style={{ flexShrink: 0 }} />
              <span>Minimal documentation &amp; digital onboarding</span>
            </li>
            <li>
              <CheckCircle2 size={20} color="#16a34a" style={{ flexShrink: 0 }} />
              <span>Competitive interest rates &amp; transparent DSA tracking</span>
            </li>
          </ul>

          <div className="hero-products" aria-label="Loan categories">
            <span className="product-chip">Personal Loan</span>
            <span className="product-chip">MSME Loan</span>
            <span className="product-chip">Gold Loan</span>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link href="/register" className="btn btn-gold" style={{ minHeight: 46, padding: '0.65rem 1.35rem' }}>
              Become a DSA Partner <ArrowRight size={16} />
            </Link>
            <button
              type="button"
              className="btn btn-gold-outline"
              style={{ minHeight: 46, padding: '0.65rem 1.25rem' }}
              onClick={() => {
                setPortal('DSA');
                setMode('signup');
                setError('');
                document.getElementById('fullname')?.focus();
              }}
            >
              Create Partner Account
            </button>
          </div>
        </section>

        {/* Right: Sign-In / Create Account Card */}
        <main className="auth-card" aria-label="Portal Sign In">
          <div className="auth-brand">
            <div className="brand-mark" aria-hidden="true">
              RF
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--brand-navy)' }}>
                Ramoli Finance
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                DSA Network Portal
              </div>
            </div>
          </div>

          {/* Portal Switcher: DSA Partner vs Admin Login */}
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.85rem' }}>
            <button
              type="button"
              className={portal === 'DSA' ? 'btn btn-teal btn-sm' : 'btn btn-outline btn-sm'}
              style={{ flex: 1 }}
              onClick={() => {
                setPortal('DSA');
                setError('');
              }}
            >
              <Users size={14} /> DSA Partner
            </button>
            <button
              type="button"
              className={portal === 'ADMIN' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
              style={{ flex: 1 }}
              onClick={() => {
                setPortal('ADMIN');
                setMode('signin');
                setError('');
              }}
            >
              <ShieldCheck size={14} /> Admin Login
            </button>
          </div>

          {/* Sign In / Create Account sub-tabs (DSA Partner only) */}
          {portal === 'DSA' && (
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <button
                type="button"
                className={mode === 'signin' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                style={{ flex: 1 }}
                onClick={() => {
                  setMode('signin');
                  setError('');
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={mode === 'signup' ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                style={{ flex: 1 }}
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
              >
                Create Account
              </button>
            </div>
          )}

          <h2 style={{ margin: '0 0 0.2rem', fontSize: '1.22rem', color: 'var(--text-primary)' }}>
            {portal === 'ADMIN'
              ? 'Admin Portal Sign In'
              : mode === 'signin'
              ? 'DSA Partner Sign In'
              : 'Create DSA Partner Account'}
          </h2>
          <p className="muted" style={{ margin: '0 0 1.15rem', fontSize: '0.84rem' }}>
            {portal === 'ADMIN'
              ? 'Sign in with an authorized Admin account to manage the DSA network.'
              : mode === 'signin'
              ? 'Sign in to view your DSA status, code, and customer leads.'
              : 'Create a DSA Partner account to register and track your onboarding status.'}
          </p>

          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            {portal === 'DSA' && mode === 'signup' && (
              <div className="field">
                <label htmlFor="fullname">
                  Full Name <span className="req">*</span>
                </label>
                <input
                  id="fullname"
                  name="fullname"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="email">
                {portal === 'ADMIN' ? 'Admin Email Address' : 'Email Address'}{' '}
                <span className="req">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                data-error="login-email-error"
              />
              <div id="login-email-error" className="error-msg">
                <span role="img" aria-label="Error">❌</span> Enter a valid email address.
              </div>
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="current-password">
                  Password <span className="req">*</span>
                </label>
                {(portal === 'ADMIN' || mode === 'signin') && (
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: 'var(--brand-teal)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      setResetEmail(email);
                      setResetSent(false);
                      setResetError('');
                      setForgotOpen(true);
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="password-wrap">
                <input
                  id="current-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={portal === 'DSA' && mode === 'signup' ? 'new-password' : 'current-password'}
                  enterKeyHint="done"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  data-error="login-password-error"
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <div id="login-password-error" className="error-msg">
                <span role="img" aria-label="Error">❌</span> Enter a password (at least 6 characters).
              </div>
            </div>

            <RecaptchaBox />

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', minHeight: 44 }}
              disabled={submitting}
            >
              {portal === 'ADMIN' ? (
                <>
                  <ShieldCheck size={16} /> {submitting ? 'Signing In...' : 'Sign In as Admin'}
                </>
              ) : mode === 'signin' ? (
                <>
                  <LogIn size={16} /> {submitting ? 'Signing In...' : 'Sign In'}
                </>
              ) : (
                <>
                  <UserPlus size={16} /> {submitting ? 'Creating Account...' : 'Create Account'}
                </>
              )}
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              margin: '0.9rem 0',
              color: 'var(--text-muted)',
              fontSize: '0.78rem',
            }}
          >
            <span style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
            <span>or</span>
            <span style={{ flex: 1, height: 1, background: 'var(--border-color)' }} />
          </div>

          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', minHeight: 42 }}
            disabled={submitting}
            onClick={async () => {
              setError('');
              setSubmitting(true);
              const res = await loginWithGoogle(portal);
              setSubmitting(false);
              if (!res.ok) {
                setError(res.error || 'Google sign-in failed.');
                return;
              }
              router.push('/');
            }}
          >
            {portal === 'ADMIN' ? 'Continue with Google (Admin)' : 'Continue with Google'}
          </button>

          {portal === 'DSA' && (
            <p style={{ textAlign: 'center', fontSize: '0.84rem', margin: '1.1rem 0 0', color: 'var(--text-secondary)' }}>
              Submitting a DSA application directly?{' '}
              <Link href="/register" style={{ color: 'var(--brand-teal)', fontWeight: 600 }}>
                Open DSA Registration
              </Link>
            </p>
          )}
        </main>
      </div>

      <NativeModal
        open={forgotOpen}
        title="Reset your password"
        onClose={() => setForgotOpen(false)}
        footer={
          resetSent ? (
            <button
              type="button"
              className="btn btn-primary"
              autoFocus
              onClick={() => setForgotOpen(false)}
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-outline"
                autoFocus
                onClick={() => setForgotOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" form="forgot-form" className="btn btn-teal">
                Send Reset Link
              </button>
            </>
          )
        }
      >
        {resetSent ? (
          <div className="alert alert-success" style={{ marginBottom: 0 }}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              If an account exists for <strong>{resetEmail}</strong>, a password reset link has been sent.
            </span>
          </div>
        ) : (
          <form id="forgot-form" onSubmit={handleResetSubmit}>
            {resetError && (
              <div className="alert alert-danger" role="alert">
                <span>{resetError}</span>
              </div>
            )}
            <p style={{ marginTop: 0, fontSize: '0.88rem' }}>
              Enter your registered email address and we&apos;ll send password recovery instructions.
            </p>
            <div className="field">
              <label htmlFor="reset-email">
                Email Address <span className="req">*</span>
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>
          </form>
        )}
      </NativeModal>
    </div>
  );
}
