"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthPanel, type ArtistCheck, type AuthMode, type AuthSuccessPayload } from "@/components/auth/AuthPanel";
import { refreshSiteAccount } from "@/components/site/site-account";
import { artistPortalHref } from "@/lib/urls";

function artistHint(c: ArtistCheck | undefined): string {
  const who = [c?.email, c?.phone].filter(Boolean).join(" / ");
  switch (c?.reason) {
    case "no_contact":
      return "Your account did not share an email or phone number with us, so we could not find your artist application. Sign in with the email from your application.";
    case "bound_elsewhere":
      return `The artist application for ${who} is already linked to a different Google account. Sign in with that account, or use your verified application email.`;
    case "not_found":
      return `You signed in as ${who || "an account without an email"}, but no artist application uses that email. Sign in with the email from your “Become an artist” form, or apply first.`;
    default:
      return "You are signed in, but this account is not linked to an artist application. Use the email from your “Become an artist” form, or apply first.";
  }
}

export function AccountAuthCard({
  artistMode = false,
  applied = false,
  devLogin = false,
  googleEnabled = true,
  redirectTo = "/account",
  initialAuthError,
  initialArtistError,
}: {
  artistMode?: boolean;
  applied?: boolean;
  devLogin?: boolean;
  googleEnabled?: boolean;
  redirectTo?: string;
  initialAuthError?: string;
  initialArtistError?: ArtistCheck;
}) {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<AuthMode>(artistMode ? "otp_request" : "signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    initialArtistError
      ? artistHint(initialArtistError)
      : initialAuthError === "cancelled"
        ? "Google sign-in was cancelled. You can try again or use email below."
        : initialAuthError === "session_expired"
          ? "Your sign-in session expired. Please try again."
          : initialAuthError === "unavailable"
            ? "Google sign-in is not available right now. Please sign in or sign up with email below."
            : initialAuthError
              ? initialAuthError
              : "",
  );
  const [devEmail, setDevEmail] = useState("");

  async function handleAuthenticated(payload: AuthSuccessPayload) {
    if (payload.role === "artist") {
      window.location.assign(payload.redirect ?? artistPortalHref());
      return;
    }
    if (artistMode) {
      setError(artistHint(payload.artistCheck));
    }
    await refreshSiteAccount();
    if (!artistMode && redirectTo && redirectTo !== "/account") {
      router.push(redirectTo);
    }
    router.refresh();
  }

  async function devSignIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/artist-dev", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: devEmail }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Sign-in could not be completed.");
      window.location.assign(json.redirect ?? artistPortalHref());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pageHeading =
    artistMode
      ? "Sign in"
      : authMode === "signup"
        ? "Create account"
        : authMode === "reset_request"
          ? "Reset password"
          : authMode === "verify"
            ? "Verify email"
            : "Sign in";

  return (
    <div className="space-y-5">
      <h1 className="text-[2.25rem] md:text-5xl">{pageHeading}</h1>
      {applied && (
        <div className="rounded-[var(--radius-md)] border border-success/30 bg-[#eef6f1] p-4 text-sm" role="status">
          <p className="font-semibold text-success">Application received</p>
          <p className="mt-1">
            Sign in with Google or email verification using the same email you applied with. Your artist portal will show your verification status while you set up your profile.
          </p>
        </div>
      )}

      <div className="card p-5 sm:p-7">
        {artistMode && (
          <div className="mb-5 flex items-center gap-3 border-b hairline pb-5">
            <div className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-blush text-plum">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <div>
              <h2 className="font-display text-2xl text-plum">Sign in to your artist portal</h2>
              <p className="text-sm text-muted">Use Google or the email address from your artist application.</p>
            </div>
          </div>
        )}

        <AuthPanel
          redirectTo={artistMode ? "/account?artist=1" : redirectTo}
          as="auto"
          artistMode={artistMode}
          googleEnabled={googleEnabled}
          findBookingHref={!artistMode ? "/booking/find" : undefined}
          hideModeHeading={!artistMode}
          initialError={error}
          onModeChange={setAuthMode}
          onAuthenticated={handleAuthenticated}
        />

        {devLogin && (
          <form onSubmit={devSignIn} className="mt-6 rounded-[var(--radius-sm)] border border-dashed border-gold p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Local development only — artist sign-in by email</p>
            <div className="mt-2 flex gap-2">
              <label className="sr-only" htmlFor="dev-email">
                Artist email
              </label>
              <input id="dev-email" type="email" required value={devEmail} onChange={(e) => setDevEmail(e.target.value)} className="input" autoComplete="email" />
              <button className="btn btn-secondary flex-none" disabled={busy}>
                Go
              </button>
            </div>
          </form>
        )}

        {artistMode && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t hairline pt-4 text-sm text-muted">
            <span>Not an artist with us yet?</span>
            <Link href="/become-an-artist" className="link font-medium text-plum">
              Apply to join VAISHORA →
            </Link>
          </div>
        )}
      </div>

      {!artistMode && (
        <p className="text-center text-sm text-muted">
          Don&rsquo;t have a booking yet?{" "}
          <Link href="/designs" className="link font-medium text-plum">
            Browse designs &amp; book an artist →
          </Link>
        </p>
      )}
    </div>
  );
}
