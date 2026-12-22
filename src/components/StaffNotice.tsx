import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import axios from 'axios';
import api, { apiErrorMessage } from '../services/api';

/**
 * Staff acceptable-use and confidentiality notice. Shown after a university user signs in until
 * they accept it, and again whenever its version changes. Acceptance is stored on the server
 * (`GET/POST /university/me/notice`, a ConsentRecord with document 'university_staff_notice').
 *
 * NOTICE_VERSION identifies the text below. Change both together, and change
 * `POLICY_VERSIONS.university_staff_notice` in wellmindly-backend in the same release.
 * The backend and the portal deploy separately (and either can be rolled back), so a version
 * mismatch must never lock staff out:
 *  - if the server's version is not NOTICE_VERSION, the notice is not shown at all (this portal
 *    has no text the server would accept); it is shown once both sides match again;
 *  - if accepting still gets a 409 (the server changed in between), the notice closes for this
 *    session and a short hint asks for a reload;
 *  - after any other failed save, "Continue for now" closes it for this session without recording
 *    anything, so it is asked again at the next sign-in.
 *
 * Dialog pattern: role="alertdialog", aria-modal, labelled and described, focus moves in, Tab
 * stays inside, focus returns afterwards. Escape does not close it: the notice has to be accepted.
 */
export const NOTICE_VERSION = '2026-12-22';

export const NOTICE_TITLE = 'Before you start';
export const NOTICE_BODY =
  "This portal shows campus figures for groups of 10 or more students. It never shows individual students. Please keep these figures within your university's student-support work, do not try to identify any student from them, and do not share your sign-in with anyone. Questions: Runita@wellmindly.com.";
export const NOTICE_BUTTON = 'I understand';

type Status = { state: 'checking' } | { state: 'open' } | { state: 'closed' } | { state: 'stale' };

export function StaffNotice() {
  const [status, setStatus] = useState<Status>({ state: 'checking' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ version: string; accepted: boolean }>('/university/me/notice')
      .then(({ data }) => {
        if (cancelled) return;
        // Shown only when the server asks for exactly this text and it has not been accepted. Any
        // other version (a newer or rolled-back backend) shows nothing rather than a notice that
        // could never be accepted.
        setStatus({ state: data.version === NOTICE_VERSION && !data.accepted ? 'open' : 'closed' });
      })
      .catch(() => {
        if (cancelled) return;
        // An older API without the route (404) cannot store an answer, so nothing is asked. Any
        // other failure (offline, server fault) does not block the portal; it is asked next time.
        setStatus({ state: 'closed' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const open = status.state === 'open';

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault(); // stays open until accepted
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'));
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      } else if (!panelRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      returnFocus.current?.focus?.();
    };
  }, [open]);

  if (status.state === 'stale') {
    return (
      <div role="status" className="fixed bottom-4 inset-x-4 z-[60] mx-auto max-w-lg flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 shadow-lg">
        <p className="flex-1 text-xs font-semibold text-amber-900">This notice has been updated. Please reload the page to read the new version.</p>
        <button
          type="button"
          onClick={() => setStatus({ state: 'closed' })}
          className="min-h-11 px-3 rounded-lg text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    );
  }

  if (!open) return null;

  const accept = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.post('/university/me/notice', { version: NOTICE_VERSION });
      setStatus({ state: 'closed' });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        // The server's version changed after the check: never trap the user behind a notice
        // that cannot be accepted. Close it for this session and ask for a reload.
        setStatus({ state: 'stale' });
      } else {
        setError(apiErrorMessage(err, 'Could not save your answer. Please try again.'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="staff-notice-title"
        aria-describedby="staff-notice-body"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl focus:outline-none space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h2 id="staff-notice-title" className="text-lg font-black text-slate-900">
            {NOTICE_TITLE}
          </h2>
        </div>
        <p id="staff-notice-body" className="text-sm font-medium text-slate-700 leading-relaxed">
          {NOTICE_BODY}
        </p>
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {error && (
            // A save that keeps failing (5xx, 429, offline) must not trap staff. This closes the
            // notice for this session only and records nothing, so it comes back next sign-in.
            <button
              type="button"
              onClick={() => setStatus({ state: 'closed' })}
              disabled={saving}
              className="min-h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Continue for now
            </button>
          )}
          <button
            type="button"
            onClick={accept}
            disabled={saving}
            className="min-h-11 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {saving ? 'Saving…' : NOTICE_BUTTON}
          </button>
        </div>
      </div>
    </div>
  );
}
