"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthPanel, type ArtistCheck, type AuthSuccessPayload } from "@/components/auth/AuthPanel";
import { refreshSiteAccount } from "@/components/site/site-account";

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
      window.location.assign(payload.redirect ?? "/artist-portal");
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
      window.location.assign(json.redirect ?? "/artist-portal");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 space-y-4">
      {applied && (
        <div className="rounded-[var(--radius-md)] border border-success/30 bg-[#eef6f1] p-4 text-sm" role="status">
          <p className="font-semibold text-success">Application received</p>
          <p className="mt-1">
            Sign in with Google or email verification using the same email you applied with. Your artist portal will show your verification status while you set up your profile.
          </p>
        </div>
      )}

      <div className="card p-5 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-blush text-plum">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
          <div>
            <h2 className="font-display text-2xl text-plum">
              {artistMode ? "Sign in to your artist portal" : "Sign in or create an account"}
            </h2>
            <p className="text-sm text-muted">
              {artistMode
                ? "Use Google or the email address from your artist application."
                : "Sign in to manage your bookings, saved addresses and profile."}
            </p>
          </div>
        </div>

        <div className="mt-5 border-t hairline pt-5">
          <AuthPanel
            redirectTo={artistMode ? "/account?artist=1" : redirectTo}
            as="auto"
            artistMode={artistMode}
            googleEnabled={googleEnabled}
            initialError={error}
            onAuthenticated={handleAuthenticated}
          />

          {!artistMode && (
            <div className="mt-4 pt-3 border-t hairline text-center">
              <Link href="/booking/find" className="btn btn-secondary min-h-11 w-full sm:w-auto px-5">
                Find booking by ID & phone
              </Link>
            </div>
          )}
        </div>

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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t hairline pt-4 text-sm text-muted">
          {artistMode ? (
            <>
              <span>Not an artist with us yet?</span>
              <Link href="/become-an-artist" className="link font-medium text-plum">
                Apply to join VAISHORA →
              </Link>
            </>
          ) : (
            <>
              <span>Don&rsquo;t have a booking yet?</span>
              <Link href="/designs" className="link font-medium text-plum">
                Browse designs & book an artist →
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
