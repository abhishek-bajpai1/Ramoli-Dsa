import type { AppProps } from 'next/app';
import Head from 'next/head';
import { useEffect } from 'react';
import { PortalProvider } from '@/lib/store';
import '@/styles/globals.css';

export default function App({ Component, pageProps }: AppProps) {
  // Sync aria-invalid and aria-describedby with CSS :user-invalid + polite live region
  useEffect(() => {
    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.classList.add('visually-hidden');
    document.body.append(announcer);

    let announceTimer: ReturnType<typeof setTimeout> | undefined;
    let announcedField: Element | undefined;
    const flagged = new WeakSet<Element>();
    const announced = new WeakSet<Element>();
    const supportsUserInvalid =
      typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');

    const syncAria = (target: EventTarget | null, announce = false) => {
      if (!(target instanceof HTMLElement)) return;
      if (!target.matches('input, select, textarea')) return;

      let invalid = false;
      if (supportsUserInvalid) {
        invalid = target.matches(':user-invalid');
      } else if ('validity' in target) {
        invalid = !(target as HTMLInputElement).validity.valid;
        target.classList.toggle('user-invalid-fallback', invalid);
      }

      if (invalid) {
        if (announce && !announced.has(target)) {
          const errorId = target.dataset.error;
          const errorEl = errorId ? document.getElementById(errorId) : null;
          if (errorEl) {
            clearTimeout(announceTimer);
            announcer.textContent = '';
            announcedField = target;
            announceTimer = setTimeout(() => {
              announcer.textContent = errorEl.textContent?.trim() || '';
            }, 450);
          }
          announced.add(target);
        }
        target.setAttribute('aria-invalid', 'true');
        linkError(target, true);
        flagged.add(target);
      } else if (flagged.has(target) || target.getAttribute('aria-invalid') !== 'true') {
        target.setAttribute('aria-invalid', 'false');
        linkError(target, false);
        flagged.delete(target);
        announced.delete(target);
        if (announcedField === target) {
          clearTimeout(announceTimer);
          announcer.textContent = '';
        }
      }
    };

    const onBlur = (e: Event) => syncAria(e.target, true);
    const onInput = (e: Event) => {
      if (e.target instanceof HTMLElement && e.target.hasAttribute('aria-invalid')) {
        syncAria(e.target);
      }
    };
    const onChange = (e: Event) => syncAria(e.target, true);
    const onInvalid = (e: Event) => {
      if (e.target instanceof Element) announced.add(e.target);
      syncAria(e.target);
    };

    document.addEventListener('blur', onBlur, true);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange, true);
    document.addEventListener('invalid', onInvalid, true);

    return () => {
      clearTimeout(announceTimer);
      announcer.remove();
      document.removeEventListener('blur', onBlur, true);
      document.removeEventListener('input', onInput);
      document.removeEventListener('change', onChange, true);
      document.removeEventListener('invalid', onInvalid, true);
    };
  }, []);

  return (
    <PortalProvider>
      <Head>
        <title>Ramoli Finance — Your Trusted Financial Partner in India</title>
        <meta
          name="description"
          content="Ramoli Finance Direct Selling Agent Registration & Onboarding Management Portal"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&display=swap"
          rel="stylesheet"
        />
      </Head>
      <Component {...pageProps} />
    </PortalProvider>
  );
}
