import { useState, useEffect, useRef } from 'react';
import { Shield, Cookie, X, SlidersHorizontal, ExternalLink } from 'lucide-react';
import {
  getConsent,
  saveConsent,
  acceptAllConsent,
  rejectAllConsent,
  type ConsentRecord,
} from '../lib/analytics';

export function CookieConsentBanner() {
  const [, setConsent] = useState<ConsentRecord | null>(null);
  // Read the stored choice during the first render rather than in an effect.
  const [showBanner, setShowBanner] = useState(() => !getConsent());
  const [showModal, setShowModal] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(
    () => getConsent()?.categories.analytics ?? false
  );

  const modalRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLElement | null>(null);
  const bannerVisible = showBanner && !showModal;

  // The bar is fixed to the bottom, so reserve its height at the foot of the page:
  // the last form action (Sign In) and the last dashboard card can always be
  // scrolled clear of it.
  useEffect(() => {
    const el = bannerRef.current;
    if (!bannerVisible || !el) return;
    const apply = () => {
      document.body.style.paddingBottom = `${Math.ceil(el.getBoundingClientRect().height) + 24}px`;
    };
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, [bannerVisible]);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const handleOpenPreferences = () => {
      const current = getConsent();
      if (current) {
        setAnalyticsEnabled(current.categories.analytics);
      } else {
        setAnalyticsEnabled(false);
      }
      setShowModal(true);
    };

    window.addEventListener('wellmindly_open_consent_preferences', handleOpenPreferences);
    return () => {
      window.removeEventListener('wellmindly_open_consent_preferences', handleOpenPreferences);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showModal) {
        setShowModal(false);
        triggerRef.current?.focus();
      }
    };

    if (showModal) {
      window.addEventListener('keydown', handleKeyDown);
      modalRef.current?.focus();
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModal]);

  const handleAcceptAll = () => {
    const rec = acceptAllConsent();
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  const handleRejectAll = () => {
    const rec = rejectAllConsent();
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  const handleSavePreferences = () => {
    const rec = saveConsent('customized', {
      analytics: analyticsEnabled,
      marketing: false,
    });
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  return (
    <>
      {bannerVisible && (
        <aside
          ref={bannerRef}
          role="region"
          aria-label="Cookie and Privacy Consent"
          className="print:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto max-w-4xl sm:bottom-4 sm:left-4 sm:right-4"
        >
          {/* Compact on phones: it used to cover half the screen. Full wording from sm up. */}
          <div className="rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-md sm:p-6">
            <div className="flex flex-col gap-2 sm:gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:flex">
                  <Cookie className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="sm:space-y-1">
                  <h2 className="sr-only text-sm font-semibold text-slate-900 sm:not-sr-only">
                    Cookies on the University Portal
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-600 max-w-2xl">
                    <span className="sm:hidden">Sign-in storage is needed. Google Analytics is optional.</span>
                    <span className="hidden sm:inline">
                      The portal stores your sign-in in this browser so you stay signed in. If you allow it, Google Analytics counts which pages are opened, so we can see what to improve. It is never sent your campus figures or reports.
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 md:flex md:shrink-0 md:items-center">
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="min-h-11 sm:pointer-fine:min-h-0 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer sm:border sm:border-slate-200 sm:bg-white"
                >
                  <span className="flex items-center justify-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Options
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="min-h-11 sm:pointer-fine:min-h-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
                >
                  Essentials<span className="sr-only"> only, reject optional analytics</span>
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="min-h-11 sm:pointer-fine:min-h-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
                >
                  Accept all
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="uni-cookie-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl focus:outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Shield className="h-5 w-5 text-teal-700" />
                <h3 id="uni-cookie-modal-title" className="text-base font-bold text-slate-900">
                  Your privacy choices
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close preferences"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 py-4 text-xs">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Needed to sign in</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-bold text-emerald-800">
                    Always Active
                  </span>
                </div>
                <p className="mt-1 text-slate-600">
                  Keeps you signed in on this browser. The portal does not work without it.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-slate-900">Google Analytics</span>
                    <p className="mt-0.5 text-slate-600">
                      Counts which pages are opened, so we can see what to improve. Off unless you turn it on.
                    </p>
                  </div>
                  <label className="relative ml-4 inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={analyticsEnabled}
                      onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                      className="sr-only peer"
                      aria-label="Enable analytics cookies"
                    />
                    <div className="w-10 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
                  </label>
                </div>
                <div className="mt-2 text-2xs text-slate-500 border-t border-slate-200/60 pt-2">
                  Never sent: your campus figures or reports. No screen recording is used on this portal.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <a
                href="https://wellmindly.com/privacy"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-2xs font-medium text-teal-700 hover:underline"
              >
                Privacy Notice <ExternalLink className="h-3 w-3" />
              </a>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="min-h-11 sm:pointer-fine:min-h-0 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  Reject Optional
                </button>
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="min-h-11 sm:pointer-fine:min-h-0 rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-800 cursor-pointer"
                >
                  Save Choices
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
