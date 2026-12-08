import { isPublicReviewContext } from './urlHelper';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let pwaListenersAttached = false;

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  if (isPublicReviewContext()) return null;
  return capturedDeferredPrompt;
}

export function clearDeferredInstallPrompt() {
  capturedDeferredPrompt = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pwa_install_prompt_changed'));
  }
}

export function isRunningAsStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/**
 * Manages PWA strictly:
 * - On public evaluation routes (?b=slug, /r/slug, /qr/code) and custom domains (avalie.*):
 *   completely disables manifest, unregisters service worker, and blocks beforeinstallprompt.
 * - On Merchant Login and CRM routes:
 *   enables manifest, service worker, and captures beforeinstallprompt for in-app install controls.
 */
export function initConditionalPWA() {
  if (typeof window === 'undefined') return;

  const isPublicReview = isPublicReviewContext();

  if (isPublicReview) {
    capturedDeferredPrompt = null;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const registration of registrations) {
            registration.unregister();
          }
        })
        .catch(() => {});
    }

    // Remove any manifest link so browsers do not show ambient install banners on public review pages
    document.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove());

    if (!pwaListenersAttached) {
      pwaListenersAttached = true;
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        capturedDeferredPrompt = null;
      });
    }

    return;
  }

  // On main CRM / login / admin app, ensure manifest is present
  if (!document.querySelector('link[rel="manifest"]')) {
    const link = document.createElement('link');
    link.id = 'pwa-manifest-link';
    link.rel = 'manifest';
    link.href = '/manifest.json';
    document.head.appendChild(link);
  }

  if (!pwaListenersAttached) {
    pwaListenersAttached = true;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      if (isPublicReviewContext()) {
        capturedDeferredPrompt = null;
        return;
      }
      capturedDeferredPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new CustomEvent('pwa_install_prompt_changed'));
    });

    window.addEventListener('appinstalled', () => {
      capturedDeferredPrompt = null;
      window.dispatchEvent(new CustomEvent('pwa_install_prompt_changed'));
    });
  }

  // Register service worker for installed PWA support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  }
}
