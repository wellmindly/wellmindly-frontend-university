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
 * `POLICY_VERSIONS.university_staff_notice` in wellmindly-backend in the same release: the server
 * refuses (409) an acceptance of any other version, so an old portal cannot accept new text.
 *
 * Dialog pattern: role="dialog", aria-modal, labelled and described, focus moves in, Tab stays
 * inside, focus returns afterwards. Escape does not close it: the notice has to be accepted.
 */
export const NOTICE_VERSION = '2026-12-22';

export const NOTICE_TITLE = 'Before you start';
export const NOTICE_BODY =
  "This portal shows campus figures for groups of 10 or more students. It never shows individual students. Please keep these figures within your university's student-support work, do not try to identify any student from them, and do not share your sign-in with anyone. Questions: Runita@wellmindly.com.";
export const NOTICE_BUTTON = 'I understand';

type Status = { state: 'checking' } | { state: 'open' } | { state: 'closed' };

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
        // Shown unless this exact text was accepted. A newer server version than this portal knows
        // still shows this text; accepting it then gets a 409 that asks for a reload.
        setStatus({ state: data.accepted && data.version === NOTICE_VERSION ? 'closed' : 'open' });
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

  if (!open) return null;

  const accept = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.post('/university/me/notice', { version: NOTICE_VERSION });
      setStatus({ state: 'closed' });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setError('This notice has been updated. Please reload the page and read it again.');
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
        role="dialog"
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
        <div className="flex justify-end">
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
