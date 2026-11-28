import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AlertCircle, LogIn, UserPlus, CheckCircle2, ShieldCheck, Users } from 'lucide-react';
import NativeModal from '@/components/NativeModal';
import { usePortal } from '@/lib/store';
import { UserRole } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { hydrated, user, login, loginWithGoogle, signup, resetPassword } = usePortal();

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
    <div className="auth-shell">
      <main className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            RF
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--brand-navy)' }}>
              Ramoli Finance
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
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
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.1rem' }}>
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

        <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.3rem', color: 'var(--text-primary)' }}>
          {portal === 'ADMIN'
            ? 'Admin Portal Sign In'
            : mode === 'signin'
            ? 'DSA Partner Sign In'
            : 'Create DSA Partner Account'}
        </h1>
        <p className="muted" style={{ margin: '0 0 1.25rem', fontSize: '0.85rem' }}>
          {portal === 'ADMIN'
            ? 'Sign in with an authorized Admin account to manage the DSA network.'
            : mode === 'signin'
            ? 'Sign in to view your DSA status and unique DSA code.'
            : 'Create a DSA Partner account to register and track your onboarding status.'}
        </p>

        {error && (
          <div className="alert alert-danger" role="alert">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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
            margin: '1rem 0',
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
          <p style={{ textAlign: 'center', fontSize: '0.85rem', margin: '1.25rem 0 0', color: 'var(--text-secondary)' }}>
            Submitting a DSA application directly?{' '}
            <Link href="/register" style={{ color: 'var(--brand-teal)', fontWeight: 600 }}>
              Open DSA Registration
            </Link>
          </p>
        )}
      </main>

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
