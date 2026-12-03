"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { refreshSiteAccount } from "@/components/site/site-account";
import type { CustomerLite } from "@/components/booking/CheckoutAccount";

export type ArtistCheck = { reason?: string; email?: string | null; phone?: string | null };

export type AuthSuccessPayload = {
  role: "artist" | "customer";
  redirect?: string;
  customer?: CustomerLite;
  artistCheck?: ArtistCheck;
};

export type AuthMode = "signin" | "signup" | "otp_request" | "reset_request" | "verify";
type Mode = AuthMode;
type VerifyPurpose = "signup" | "signin" | "reset";

export interface AuthPanelProps {
  redirectTo?: string;
  as?: "auto" | "customer";
  artistMode?: boolean;
  googleEnabled?: boolean;
  compact?: boolean;
  findBookingHref?: string;
  hideModeHeading?: boolean;
  initialError?: string;
  onModeChange?: (mode: AuthMode) => void;
  onBeforeGoogleRedirect?: () => void;
  onAuthenticated: (res: AuthSuccessPayload) => void | Promise<void>;
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none" aria-hidden>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  showPass,
  onTogglePass,
  autoComplete,
  minLength,
  placeholder,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  showPass: boolean;
  onTogglePass: () => void;
  autoComplete: string;
  minLength?: number;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        type={showPass ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="input pr-10"
        placeholder={placeholder}
      />
      <button
        type="button"
        onClick={onTogglePass}
        aria-label={showPass ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-2.5 flex items-center text-muted hover:text-plum"
      >
        <EyeIcon open={showPass} />
      </button>
    </div>
  );
}

export function AuthPanel({
  redirectTo = "/account",
  as = "auto",
  artistMode = false,
  googleEnabled = true,
  compact = false,
  findBookingHref,
  hideModeHeading = false,
  initialError = "",
  onModeChange,
  onBeforeGoogleRedirect,
  onAuthenticated,
}: AuthPanelProps) {
  const [mode, setMode] = useState<Mode>(artistMode ? "otp_request" : "signin");
  const [verifyPurpose, setVerifyPurpose] = useState<VerifyPurpose>("signup");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [maskedEmail, setMaskedEmail] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; code?: string; message: string } | null>(null);
  const [dismissedInitial, setDismissedInitial] = useState<string>("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const clearError = () => {
    setError(null);
    if (initialError) setDismissedInitial(initialError);
  };

  const updateMode = (next: Mode) => {
    setMode(next);
    onModeChange?.(next);
  };

  const switchTab = (next: Mode) => {
    updateMode(next);
    clearError();
    setInfo("");
    setCode("");
  };

  const handleGoogle = () => {
    setGoogleBusy(true);
    clearError();
    onBeforeGoogleRedirect?.();
    const u = new URL("/api/auth/google", window.location.origin);
    u.searchParams.set("next", redirectTo);
    if (as === "customer") u.searchParams.set("as", "customer");
    if (artistMode) u.searchParams.set("artist", "1");
    window.location.assign(u.toString());
  };

  async function completeResponse(res: Response) {
    const json = (await res.json().catch(() => ({}))) as Partial<AuthSuccessPayload> & {
      error?: string;
      field?: string;
      code?: string;
    };
    if (!res.ok) {
      setError({ field: json.field, code: json.code, message: json.error ?? "Authentication failed. Please try again." });
      return;
    }
    await refreshSiteAccount();
    await onAuthenticated(json as AuthSuccessPayload);
  }

  async function submitPasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearError();
    try {
      const res = await fetch("/api/auth/email/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, as, artistMode }),
      });
      await completeResponse(res);
    } catch {
      setError({ message: "Network error. Please check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearError();
    try {
      const res = await fetch("/api/auth/email/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ field: json.field, code: json.code, message: json.error ?? "Could not start signup." });
        return;
      }
      setMaskedEmail(json.maskedEmail || email);
      setVerifyPurpose("signup");
      setCode("");
      setCooldown(20);
      setInfo(`We sent a 6-digit verification code to ${json.maskedEmail || email}.`);
      updateMode("verify");
    } catch {
      setError({ message: "Network error. Please check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  async function requestCode(purpose: "signin" | "reset", targetEmail = email) {
    setBusy(true);
    clearError();
    try {
      const res = await fetch("/api/auth/email/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, purpose }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ field: json.field, code: json.code, message: json.error ?? "Could not send verification code." });
        return;
      }
      setMaskedEmail(json.maskedEmail || targetEmail);
      setVerifyPurpose(purpose);
      setCode("");
      setCooldown(20);
      setInfo(
        purpose === "reset"
          ? `If an account exists for ${json.maskedEmail || targetEmail}, we sent a 6-digit password reset code.`
          : `We sent a 6-digit sign-in code to ${json.maskedEmail || targetEmail}.`,
      );
      updateMode("verify");
    } catch {
      setError({ message: "Network error. Please check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (cooldown > 0 || busy) return;
    if (verifyPurpose === "signup") {
      setBusy(true);
      clearError();
      try {
        const res = await fetch("/api/auth/email/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError({ message: json.error ?? "Could not resend code." });
        } else {
          setCooldown(20);
          setInfo(`A fresh 6-digit code was sent to ${json.maskedEmail || email}.`);
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    await requestCode(verifyPurpose);
  }

  async function submitVerify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    clearError();
    try {
      const res = await fetch("/api/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          purpose: verifyPurpose,
          code: code.trim(),
          ...(verifyPurpose === "reset" ? { newPassword } : {}),
          ...(name.trim() ? { name: name.trim() } : {}),
          as,
          artistMode,
        }),
      });
      await completeResponse(res);
    } catch {
      setError({ message: "Network error. Please check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  const activeError = error ?? (initialError && initialError !== dismissedInitial ? { message: initialError } : null);
  const fieldErr = (f: string) => (activeError?.field === f ? activeError.message : "");
  const btnOutlineClass =
    "flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] border border-[rgb(75_29_63/0.22)] bg-white text-sm font-semibold text-plum-ink shadow-2xs transition-all hover:border-plum/45 hover:bg-blush/35 active:scale-[0.99]";

  const renderGoogleAndFindRow = (showFindBooking: boolean) => {
    if (!googleEnabled && !showFindBooking) return null;
    if (googleEnabled && showFindBooking && findBookingHref) {
      return (
        <div className="flex items-stretch gap-2.5 sm:grid sm:grid-cols-2 sm:gap-3">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleBusy || busy}
            aria-label="Continue with Google"
            title="Sign in or sign up with Google"
            className={`${btnOutlineClass} flex-none gap-2 px-4 py-2 disabled:opacity-60 sm:w-full`}
          >
            <GoogleLogo />
            <span>{googleBusy ? "Connecting…" : "Google"}</span>
          </button>
          <Link
            href={findBookingHref}
            className={`${btnOutlineClass} flex-1 gap-1.5 px-3 py-2 text-[13px] text-plum whitespace-nowrap sm:w-full sm:gap-2 sm:px-4 sm:text-sm`}
          >
            <SearchIcon />
            <span>Find my booking</span>
          </Link>
        </div>
      );
    }
    if (googleEnabled) {
      return (
        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleBusy || busy}
          className={`${btnOutlineClass} w-full gap-2.5 px-4 py-2.5 disabled:opacity-60`}
        >
          <GoogleLogo />
          <span>{googleBusy ? "Connecting to Google…" : "Continue with Google"}</span>
        </button>
      );
    }
    if (showFindBooking && findBookingHref) {
      return (
        <Link href={findBookingHref} className={`${btnOutlineClass} w-full gap-2 px-4 py-2.5 text-plum`}>
          <SearchIcon />
          <span>Find my booking</span>
        </Link>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Simple Email ID + Password Sign In */}
      {mode === "signin" && (
        <form onSubmit={submitPasswordLogin} className="space-y-3.5 animate-fade-slide-up" noValidate>
          <div className="field">
            <label htmlFor="auth-email">Email ID</label>
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!fieldErr("email")}
              className="input"
              placeholder="you@example.com"
            />
            {fieldErr("email") && <p className="field-error">{fieldErr("email")}</p>}
          </div>

          <div className="field">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password">Password</label>
              <button
                type="button"
                onClick={() => switchTab("reset_request")}
                className="text-xs font-medium text-plum hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <PasswordInput
              id="auth-password"
              value={password}
              onChange={setPassword}
              showPass={showPass}
              onTogglePass={() => setShowPass((s) => !s)}
              autoComplete="current-password"
              invalid={!!fieldErr("password")}
            />
            {fieldErr("password") && <p className="field-error">{fieldErr("password")}</p>}
            {activeError?.code === "no_password" && (
              <button
                type="button"
                onClick={() => switchTab("otp_request")}
                className="justify-self-start text-xs font-semibold text-plum hover:underline"
              >
                Sign in with email code instead →
              </button>
            )}
          </div>

          {activeError && !activeError.field && (
            <p className="field-error" role="alert">
              {activeError.message}
            </p>
          )}

          <button type="submit" disabled={busy || googleBusy} className="btn btn-primary w-full min-h-11 font-semibold">
            {busy ? "Signing in…" : "Sign in"}
          </button>

          {renderGoogleAndFindRow(!!findBookingHref)}

          {!artistMode ? (
            <div className="flex items-center justify-between gap-3 border-t hairline pt-3.5">
              <span className="text-sm text-muted">Don&rsquo;t have an account?</span>
              <button
                type="button"
                onClick={() => switchTab("signup")}
                className="btn btn-secondary btn-sm px-4 font-semibold"
              >
                Sign up
              </button>
            </div>
          ) : (
            <p className="text-center text-xs text-muted">
              No password yet?{" "}
              <button type="button" onClick={() => switchTab("otp_request")} className="link font-semibold text-plum">
                Sign in with email code
              </button>
            </p>
          )}
        </form>
      )}

      {/* Email + Password Sign Up (shown when user clicks Sign up) */}
      {mode === "signup" && (
        <form onSubmit={submitSignup} className="space-y-3.5 animate-fade-slide-up" noValidate>
          {!hideModeHeading && (
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl text-plum">Create account</h2>
              <button type="button" onClick={() => switchTab("signin")} className="text-xs font-semibold text-plum hover:underline">
                Back to Sign in
              </button>
            </div>
          )}

          <div className="field">
            <label htmlFor="signup-name">Full name</label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              autoCapitalize="words"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!fieldErr("name")}
              className="input"
              placeholder="Asha Reddy"
            />
            {fieldErr("name") && <p className="field-error">{fieldErr("name")}</p>}
          </div>

          <div className="field">
            <label htmlFor="signup-email">Email ID</label>
            <input
              id="signup-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!fieldErr("email")}
              className="input"
              placeholder="you@example.com"
            />
            {fieldErr("email") && <p className="field-error">{fieldErr("email")}</p>}
          </div>

          <div className="field">
            <label htmlFor="signup-password">Create a password</label>
            <PasswordInput
              id="signup-password"
              value={password}
              onChange={setPassword}
              showPass={showPass}
              onTogglePass={() => setShowPass((s) => !s)}
              autoComplete="new-password"
              minLength={8}
              placeholder="At least 8 characters"
              invalid={!!fieldErr("password")}
            />
            {fieldErr("password") && <p className="field-error">{fieldErr("password")}</p>}
          </div>

          {activeError && !activeError.field && (
            <p className="field-error" role="alert">
              {activeError.message}
            </p>
          )}

          <button type="submit" disabled={busy || googleBusy} className="btn btn-primary w-full min-h-11 font-semibold">
            {busy ? "Sending verification code…" : compact ? "Sign up & continue" : "Sign up"}
          </button>
          <p className="text-center text-xs text-muted">We&rsquo;ll email you a 6-digit code to verify your email address.</p>

          {renderGoogleAndFindRow(false)}

          <div className="flex items-center justify-between gap-3 border-t hairline pt-3.5">
            <span className="text-sm text-muted">Already have an account?</span>
            <button
              type="button"
              onClick={() => switchTab("signin")}
              className="btn btn-secondary btn-sm px-4 font-semibold"
            >
              Sign in
            </button>
          </div>
        </form>
      )}

      {/* Passwordless Email Code Request (artist portal or forgot password) */}
      {(mode === "otp_request" || mode === "reset_request") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void requestCode(mode === "reset_request" ? "reset" : "signin");
          }}
          className="space-y-3.5 animate-fade-slide-up"
          noValidate
        >
          <p className="text-xs text-muted leading-relaxed">
            {mode === "reset_request"
              ? "Enter your email ID and we'll send you a 6-digit code to set a new password."
              : artistMode
                ? "Enter the email from your artist application. We'll send a 6-digit verification code to open your portal."
                : "Enter your email ID to receive a 6-digit sign-in code — no password needed."}
          </p>

          <div className="field">
            <label htmlFor="otp-email">Email ID</label>
            <input
              id="otp-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!fieldErr("email")}
              className="input"
              placeholder="you@example.com"
            />
            {fieldErr("email") && <p className="field-error">{fieldErr("email")}</p>}
          </div>

          {activeError && !activeError.field && (
            <p className="field-error" role="alert">
              {activeError.message}
            </p>
          )}

          <button type="submit" disabled={busy || googleBusy} className="btn btn-primary w-full min-h-11 font-semibold">
            {busy ? "Sending code…" : mode === "reset_request" ? "Send reset code" : "Send sign-in code"}
          </button>

          {artistMode && renderGoogleAndFindRow(false)}

          <p className="text-center text-xs text-muted">
            Have a password?{" "}
            <button type="button" onClick={() => switchTab("signin")} className="link font-semibold text-plum">
              Sign in with password
            </button>
          </p>
        </form>
      )}

      {/* Verify 6-digit Code */}
      {mode === "verify" && (
        <form onSubmit={submitVerify} className="space-y-3.5 animate-fade-slide-up" noValidate>
          <div className="rounded-[var(--radius-sm)] border hairline bg-blush/50 p-3 text-xs text-plum-ink">
            <p>{info || `Enter the 6-digit code sent to ${maskedEmail || email}.`}</p>
            <button
              type="button"
              onClick={() => switchTab(verifyPurpose === "signup" ? "signup" : verifyPurpose === "reset" ? "reset_request" : "otp_request")}
              className="mt-1 font-semibold text-plum hover:underline"
            >
              Change email
            </button>
          </div>

          <div className="field">
            <label htmlFor="otp-code">6-digit verification code</label>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              aria-invalid={!!fieldErr("code")}
              className="input text-center font-mono text-lg tracking-[0.4em]"
              placeholder="000000"
            />
            {fieldErr("code") && <p className="field-error">{fieldErr("code")}</p>}
          </div>

          {verifyPurpose === "reset" && (
            <div className="field">
              <label htmlFor="reset-new-password">New password</label>
              <PasswordInput
                id="reset-new-password"
                value={newPassword}
                onChange={setNewPassword}
                showPass={showPass}
                onTogglePass={() => setShowPass((s) => !s)}
                autoComplete="new-password"
                minLength={8}
                placeholder="At least 8 characters"
                invalid={!!fieldErr("newPassword")}
              />
              {fieldErr("newPassword") && <p className="field-error">{fieldErr("newPassword")}</p>}
            </div>
          )}

          {activeError && !activeError.field && (
            <p className="field-error" role="alert">
              {activeError.message}
            </p>
          )}

          <button type="submit" disabled={busy || code.length < 6} className="btn btn-primary w-full min-h-11 font-semibold">
            {busy
              ? "Verifying…"
              : verifyPurpose === "signup"
                ? "Verify & create account"
                : verifyPurpose === "reset"
                  ? "Update password & sign in"
                  : "Verify & sign in"}
          </button>

          <div className="flex items-center justify-between text-xs text-muted">
            <button
              type="button"
              onClick={resendCode}
              disabled={cooldown > 0 || busy}
              className="link disabled:opacity-50 disabled:no-underline"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
            </button>
            <span>Expires in 15 min</span>
          </div>
        </form>
      )}
    </div>
  );
}
