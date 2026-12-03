"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MultiLocationPicker, type LocationTag } from "@/components/address/MultiLocationPicker";
import { refreshSiteAccount, useSiteAccount } from "@/components/site/site-account";
import { artistPortalHref } from "@/lib/urls";

const DRAFT_KEY = "vsh_artist_apply_draft";

interface ApplicationDraft {
  phone: string;
  experience_years: string;
  languages: string;
  localities: string;
  consent: boolean;
}

function toTags(raw: string): LocationTag[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({ name }));
}

function readDraft(): ApplicationDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApplicationDraft>;
    return {
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      experience_years: typeof parsed.experience_years === "string" ? parsed.experience_years : "",
      languages: typeof parsed.languages === "string" ? parsed.languages : "",
      localities: typeof parsed.localities === "string" ? parsed.localities : "",
      consent: !!parsed.consent,
    };
  } catch {
    return null;
  }
}

function saveDraft(draft: ApplicationDraft) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function clearDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}

/** "Become an artist" application. Signed-out applicants are prompted after clicking Apply to sign up/in as a user first. */
export function ApplicationForm() {
  const router = useRouter();
  const account = useSiteAccount();
  const customer = account?.customer ?? null;
  const artist = account?.artist ?? null;

  const [state, setState] = useState<"idle" | "sending">("idle");
  const [phone, setPhone] = useState<string | null>(null);
  const [experienceYears, setExperienceYears] = useState("");
  const [languages, setLanguages] = useState("");
  const [localityTags, setLocalityTags] = useState<LocationTag[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string; redirect?: string; requireAuth?: boolean } | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const draft = readDraft();
      if (!draft) return;
      if (draft.phone) setPhone(draft.phone);
      setExperienceYears(draft.experience_years);
      setLanguages(draft.languages);
      if (draft.localities) setLocalityTags(toTags(draft.localities));
      setConsent(draft.consent);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const phoneValue = phone ?? customer?.phone ?? "";

  const currentDraft = (): ApplicationDraft => ({
    phone: phoneValue,
    experience_years: experienceYears,
    languages,
    localities: localityTags.map((t) => t.name).join(", "),
    consent,
  });

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const draft = currentDraft();

    // Let users fill the form freely; when they click Apply without being logged in as a user,
    // persist their entries and ask them to sign up / sign in as a user first.
    if (account !== null && !customer) {
      saveDraft(draft);
      setError({
        message: "Please sign up or sign in as a user first, then return here to submit and add the artist role to your account.",
        redirect: "/account?next=/become-an-artist",
        requireAuth: true,
      });
      return;
    }

    setState("sending");
    try {
      const res = await fetch("/api/artist-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: draft.phone,
          experience_years: draft.experience_years,
          languages: draft.languages,
          localities: draft.localities,
          consent: draft.consent,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          saveDraft(draft);
        }
        setError({
          message: json.error ?? "Could not send. Please try again.",
          field: json.field,
          redirect: json.redirect,
          requireAuth: res.status === 401,
        });
        setState("idle");
        if (json.field) document.getElementById(`app-${json.field}`)?.focus();
        return;
      }
      clearDraft();
      await refreshSiteAccount();
      router.push(json.redirect ?? "/account?applied=1");
      router.refresh();
    } catch {
      setError({ message: "Network problem. Check your connection and try again." });
      setState("idle");
    }
  }

  const invalid = (f: string) => (error?.field === f ? true : undefined);
  const alreadyApplied = artist && artist.status !== "rejected";

  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-5 sm:p-6" noValidate={false}>
      {customer && (
        <div className="rounded-[var(--radius-sm)] border hairline bg-blush/45 px-3.5 py-2.5 text-xs sm:text-sm">
          <span className="text-muted">Applying as </span>
          <span className="font-semibold text-plum">{customer.name || customer.email || "Signed-in user"}</span>
          {customer.email && <span className="text-muted"> · {customer.email}</span>}
        </div>
      )}

      {alreadyApplied && (
        <div className="rounded-[var(--radius-sm)] border border-plum/20 bg-blush/50 p-3.5 text-sm">
          <p className="font-semibold text-plum">
            {artist.status === "active"
              ? "Your artist role is active"
              : artist.status === "suspended"
                ? "Your artist account is currently paused"
                : "Your artist application is under review"}
          </p>
          <p className="mt-1 text-xs text-muted">
            Your normal customer profile and bookings stay as they are, and you can manage your artist work anytime in the Artist portal.
          </p>
          <a href={artistPortalHref()} className="btn btn-secondary btn-sm mt-3">
            Open artist portal
          </a>
        </div>
      )}

      <div className="field">
        <label htmlFor="app-phone">Mobile number</label>
        <input
          id="app-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="98765 43210"
          className="input"
          aria-invalid={invalid("phone")}
          required
          value={phoneValue}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="app-experience_years">Years of experience</label>
          <input
            id="app-experience_years"
            name="experience_years"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            placeholder="e.g. 5"
            className="input"
            aria-invalid={invalid("experience_years")}
            required
            value={experienceYears}
            onChange={(e) => setExperienceYears(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="app-languages">
            Languages you speak <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="app-languages"
            name="languages"
            maxLength={120}
            placeholder="Telugu, Hindi, English"
            className="input"
            aria-invalid={invalid("languages")}
            value={languages}
            onChange={(e) => setLanguages(e.target.value)}
          />
        </div>
      </div>

      <MultiLocationPicker
        id="app-localities"
        name="localities"
        label="Areas you can travel to"
        placeholder="Click to search & add areas using Google Maps..."
        hint="Search Google Maps and select multiple areas you can travel to. Each chosen area appears as a tag."
        value={localityTags}
        onChange={setLocalityTags}
        required
      />

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="consent"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 h-5 w-5 flex-none accent-[var(--color-plum)]"
        />
        <span>
          These details are mine and accurate, and I agree to be contacted by VAISHORA about my application. See our{" "}
          <Link href="/terms" className="link">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="link">
            privacy policy
          </Link>
          .
        </span>
      </label>

      <div className="hidden" aria-hidden>
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {error && (
        <div
          className={`rounded-[var(--radius-sm)] border p-3.5 text-sm ${
            error.requireAuth ? "border-plum/30 bg-blush/70 text-plum-ink" : "border-danger/30 bg-[#f6e3e3] text-danger"
          }`}
          role="alert"
        >
          <p className="font-medium">{error.message}</p>
          {error.redirect && (
            <div className="mt-2.5">
              <Link href={error.redirect} className="btn btn-primary btn-sm">
                {error.requireAuth ? "Sign up / Sign in as a user" : "Open account"}
              </Link>
            </div>
          )}
        </div>
      )}

      <button className="btn btn-primary w-full sm:w-auto" disabled={state === "sending" || !!alreadyApplied}>
        {state === "sending" ? "Submitting…" : "Apply as an artist"}
      </button>

      <p className="text-xs text-muted">
        Already applied?{" "}
        <Link href="/artist-portal" className="link">
          Open the artist portal
        </Link>
      </p>
    </form>
  );
}
