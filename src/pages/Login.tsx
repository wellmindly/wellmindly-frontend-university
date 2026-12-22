import React, { useCallback, useEffect, useRef, useState, type FormEvent, type CSSProperties } from "react";
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, Loader2, X, Building2, KeyRound } from "lucide-react";
import api, { apiErrorMessage, clearSessionExpired, loginErrorMessage, sessionExpiredFlagged, SESSION_EXPIRED_MESSAGE } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { Navigate, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { usePageTitle } from '../lib/usePageTitle';

const ACCENT = "var(--accent-university)";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Login() {
  usePageTitle('Sign in');
  const [mode, setMode] = useState<'login' | 'forgot-password'>('login');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; otp?: string }>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Shown once after an expired or rejected session sent the user here.
  const [sessionExpired, setSessionExpired] = useState(sessionExpiredFlagged);
  useEffect(() => {
    clearSessionExpired();
  }, []);

  const { loginSuccess, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();

  const clearGlobal = () => globalError && setGlobalError(null);
  // On a short phone the form is scrolled down to the button when the answer arrives;
  // bring the banner above the card into view once its entrance has settled (instant,
  // so reduced motion is respected).
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const revealBanner = useCallback(() => bannerRef.current?.scrollIntoView({ block: "nearest" }), []);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Password is required.";
    else if (password.length < 8) next.password = "Password must be at least 8 characters.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSendResetOtp = async () => {
    setGlobalError(null);
    const next: { email?: string } = {};
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setResetOtpSent(true);
    } catch (err) {
      setGlobalError(apiErrorMessage(err, "Failed to send reset code. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setGlobalError(null);
    const next: { email?: string; password?: string; otp?: string } = {};
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";
    
    if (!password) next.password = "New password is required.";
    else if (password.length < 8) next.password = "Password must be at least 8 characters.";
    
    if (!otp.trim()) next.otp = "Verification code is required.";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await api.post("/auth/reset-password", { 
        email, 
        otp, 
        newPassword: password, 
        role: 'UNIVERSITY'
      });
      setGlobalError(null);
      setGlobalSuccess("Your password has been reset. Sign in with your new password.");
      setMode('login');
      setResetOtpSent(false);
      setOtp("");
      setPassword("");
    } catch (err) {
      setGlobalError(apiErrorMessage(err, "Failed to reset password. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setSessionExpired(false);
    setGlobalError(null);
    setGlobalSuccess(null);
    
    if (mode === 'forgot-password') {
      if (!resetOtpSent) {
        await handleSendResetOtp();
      } else {
        await handleResetPassword();
      }
      return;
    }

    if (!validate()) return;
    
    setSubmitting(true);
    try {
      const response = await api.post("/auth/login", {
        email,
        password,
        role: 'UNIVERSITY'
      });
      
      const { token, user } = response.data;
      loginSuccess(token, user);
      navigate('/dashboard'); // redirect on success
    } catch (err) {
      setGlobalError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // "/" redirects here, so a signed-in admin opening the portal root would
  // otherwise be asked to sign in again despite holding a valid session.
  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const accentColor = ACCENT;
  const accentStyle = { "--accent": accentColor } as CSSProperties;

  return (
    <main className="relative flex min-h-screen items-start justify-center bg-slate-50 px-4 pt-6 pb-12 overflow-hidden font-sans [@media(min-height:700px)]:items-center [@media(min-height:700px)]:py-12">
      
      {/* Premium Floating Ambient Light Circles */}
      <motion.div 
        animate={{ 
          scale: [1, 1.2, 1], 
          x: [0, 30, 0], 
          y: [0, -40, 0] 
        }} 
        transition={{ 
          duration: 12, 
          repeat: Infinity, 
          ease: "easeInOut" 
        }}
        className="pointer-events-none absolute -top-40 -left-40 w-96 h-96 rounded-full bg-indigo-100 blur-3xl opacity-60"
      />
      <motion.div 
        animate={{ 
          scale: [1, 1.15, 1], 
          x: [0, -30, 0], 
          y: [0, 40, 0] 
        }} 
        transition={{ 
          duration: 15, 
          repeat: Infinity, 
          ease: "easeInOut" 
        }}
        className="pointer-events-none absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-teal-100 blur-3xl opacity-60"
      />

      {/* Decorative center light path */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(99,102,241,0.04),transparent_50%)]"
      />

      <div className="relative w-full max-w-md">
        
        {sessionExpired && !globalError && (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
          >
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>{SESSION_EXPIRED_MESSAGE}</span>
          </div>
        )}

        {/* Global Error Banner: in the flow above the card, so it stays on screen on short phones
            (it used to sit absolutely above the card and was clipped off the top). */}
        <AnimatePresence>
          {globalError && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              ref={bannerRef}
              onAnimationComplete={revealBanner}
              role="alert"
              className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 py-1 pl-4 pr-1 text-sm font-semibold text-red-800 shadow-lg shadow-red-100"
            >
              <div className="flex items-center gap-2 py-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{globalError}</span>
              </div>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                aria-label="Dismiss error"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Global Success Banner */}
        <AnimatePresence>
          {globalSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              ref={bannerRef}
              onAnimationComplete={revealBanner}
              role="alert"
              className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 py-1 pl-4 pr-1 text-sm font-semibold text-emerald-800 shadow-lg shadow-emerald-100"
            >
              <div className="flex items-center gap-2 py-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{globalSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setGlobalSuccess(null)}
                aria-label="Dismiss message"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Card Container */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          style={accentStyle}
          className="relative rounded-3xl border border-slate-200/80 bg-white/90 p-8 [@media(max-height:699px)]:p-5 shadow-2xl shadow-slate-200/80 backdrop-blur-md overflow-hidden"
        >
          {/* Subtle gradient glowing corner */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-indigo-500/5 to-teal-500/5 blur-xl pointer-events-none rounded-full" />

          {/* Header */}
          <div className="mb-8 [@media(max-height:699px)]:mb-4 flex items-center gap-4">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ type: "spring", stiffness: 100, damping: 15 }}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50 shadow-inner"
              style={{ 
                borderColor: `color-mix(in oklch, ${accentColor} 30%, rgb(226, 232, 240))`,
                boxShadow: `0 8px 20px -8px color-mix(in oklch, ${accentColor} 40%, transparent)`
              }}
            >
              <Building2 className="h-6 w-6 text-slate-800" style={{ color: accentColor }} />
            </motion.div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900 leading-none">
                University portal
              </h1>
              <p className="text-xs text-slate-500 mt-1.5 font-medium [@media(max-height:699px)]:hidden">Sign in with your university email</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5 [@media(max-height:699px)]:space-y-3">
            
            {/* Email Field */}
            <Field
              id="email"
              label="University email"
              icon={<Mail className="h-4.5 w-4.5" />}
              error={errors.email}
              accentColor={accentColor}
            >
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="name@your-campus-domain"
                value={email}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                  clearGlobal();
                }}
                className="w-full bg-transparent py-3 pl-11 pr-4 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </Field>

            {/* OTP Field (Shown during forgot-password reset stage) */}
            {mode === 'forgot-password' && resetOtpSent && (
              <Field
                id="otp"
                label="Verification code (6 digits, from the email)"
                icon={<KeyRound className="h-4.5 w-4.5" />}
                error={errors.otp}
                accentColor={accentColor}
              >
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  aria-invalid={!!errors.otp}
                  aria-describedby={errors.otp ? "otp-error" : undefined}
                  onChange={(e) => {
                    setOtp(e.target.value);
                    if (errors.otp) setErrors((p) => ({ ...p, otp: undefined }));
                    clearGlobal();
                  }}
                  className="w-full bg-transparent py-3 pl-11 pr-4 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </Field>
            )}

            {/* Password Field */}
            {(mode !== 'forgot-password' || resetOtpSent) && (
              <Field
                id="password"
                label={mode === 'forgot-password' ? "New password" : "Password"}
                icon={<Lock className="h-4.5 w-4.5" />}
                error={errors.password}
                accentColor={accentColor}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-2xl text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                }
              >
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === 'forgot-password' ? "new-password" : "current-password"}
                  required
                  placeholder={mode === 'forgot-password' ? "Enter new password" : "Enter your password"}
                  value={password}
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
                    clearGlobal();
                  }}
                  className="w-full bg-transparent py-3 pl-11 pr-11 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </Field>
            )}

            {/* Submit Button with Hover scale and pulse shadow */}
            <motion.button
              type="submit"
              disabled={submitting}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="cursor-pointer mt-4 flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-extrabold text-white bg-teal-700 hover:bg-teal-800 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-not-allowed disabled:opacity-60 shadow-lg"
              // teal-700, not the accent: white on the accent was 3.4:1, under the 4.5:1 text minimum.
              style={{ boxShadow: `0 10px 25px -8px ${accentColor}` }}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  Processing…
                </>
              ) : (
                mode === 'login' 
                  ? "Sign in"
                  : (resetOtpSent ? "Reset password" : "Send reset code")
              )}
            </motion.button>

            {/* Bottom Links */}
            <div className="flex items-center justify-between pt-2 text-xs font-semibold text-slate-600">
              {mode === 'forgot-password' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setResetOtpSent(false);
                    setOtp("");
                    setErrors({});
                    setGlobalError(null);
                  }}
                  className="inline-flex min-h-11 items-center transition-colors hover:text-slate-900 cursor-pointer border-none bg-transparent"
                >
                  Back to sign in
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot-password');
                      setResetOtpSent(false);
                      setOtp("");
                      setPassword("");
                      setErrors({});
                      setGlobalError(null);
                    }}
                    className="inline-flex min-h-11 items-center transition-colors hover:text-slate-900 cursor-pointer border-none bg-transparent"
                  >
                    Forgot password?
                  </button>
                  {/* Institutions request access through the partner form on the public site
                      (frontend-student /university → POST /contacts/university). */}
                  <a
                    href="https://wellmindly.com/university"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center transition-colors hover:text-slate-900"
                  >
                    Request access
                  </a>
                </>
              )}
            </div>
          </form>
        </motion.div>
      </div>
    </main>
  );
}

interface FieldProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  error?: string;
  accentColor: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}

function Field({
  id,
  label,
  icon,
  error,
  accentColor,
  trailing,
  children,
}: FieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  const borderColor = error 
    ? "rgb(239 68 68)" 
    : isFocused 
      ? accentColor 
      : "rgb(226, 232, 240)";

  const ringColor = error
    ? "rgb(239 68 68 / 0.15)"
    : `color-mix(in oklch, ${accentColor} 12%, transparent)`;

  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-2 block text-xs font-bold text-slate-500 tracking-wide uppercase">
        {label}
      </label>
      <div
        className="group relative rounded-2xl border transition-all duration-200"
        style={{ 
          borderColor, 
          boxShadow: isFocused || error ? `0 0 0 4px ${ringColor}` : "none",
          backgroundColor: isFocused ? "white" : "rgb(248, 250, 252)"
        }}
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={() => setIsFocused(false)}
      >
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 group-focus-within:text-slate-600 transition-colors">
          {icon}
        </div>
        {children}
        {trailing}
      </div>

      {error && (
        <motion.p
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-center gap-1 text-xs font-bold text-red-700"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </motion.p>
      )}
    </div>
  );
}
