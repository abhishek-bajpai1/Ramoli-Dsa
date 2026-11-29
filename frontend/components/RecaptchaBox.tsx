import React, { useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '';

function ensureRecaptchaV3Script(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !SITE_KEY) {
      resolve();
      return;
    }
    if (window.grecaptcha && typeof window.grecaptcha.execute === 'function') {
      resolve();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="google.com/recaptcha/api.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load reCAPTCHA')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(SITE_KEY)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google reCAPTCHA script.'));
    document.head.appendChild(script);
  });
}

export async function executeRecaptcha(action: string): Promise<string | null> {
  if (!SITE_KEY || typeof window === 'undefined') return null;
  await ensureRecaptchaV3Script();
  return new Promise((resolve, reject) => {
    if (!window.grecaptcha) {
      reject(new Error('Google reCAPTCHA unavailable.'));
      return;
    }
    window.grecaptcha.ready(() => {
      window.grecaptcha!
        .execute(SITE_KEY, { action })
        .then((token) => resolve(token))
        .catch((err) => reject(err));
    });
  });
}

export default function RecaptchaBox() {
  useEffect(() => {
    ensureRecaptchaV3Script().catch(() => {});
  }, []);

  if (!SITE_KEY) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        fontSize: '0.76rem',
        color: 'var(--text-muted)',
        padding: '0.45rem 0.65rem',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border-color)',
      }}
    >
      <ShieldCheck size={14} color="#0f766e" style={{ flexShrink: 0 }} />
      <span>Protected by Google reCAPTCHA v3 bot security.</span>
    </div>
  );
}
