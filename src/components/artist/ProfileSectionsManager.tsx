"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Drawer } from "@/components/ui/Drawer";
import { ActionForm } from "@/components/admin/ActionForm";
import { PhotoInput } from "@/components/artist/PhotoInput";
import { Badge } from "@/components/artist/ui";
import { initials } from "@/components/artists/ArtistCard";
import type { ArtistProfile } from "@/server/artist-portal";
import type { ActionState } from "@/app/admin/actions";

const STATUS = {
  pending: ["Pending verification", "warning"],
  active: ["Verified artist", "success"],
  suspended: ["Paused", "danger"],
  rejected: ["Not approved", "danger"],
} as const;

const MultiLocationPicker = dynamic(
  () => import("@/components/address/MultiLocationPicker").then((m) => m.MultiLocationPicker),
  {
    loading: () => (
      <div className="h-28 w-full animate-pulse rounded-[var(--radius-md)] border border-dashed border-rose/30 bg-blush/30" />
    ),
    ssr: false,
  }
);

export function ProfileSectionsManager({
  profile: p,
  categories,
  localities,
  quickNav,
  saveProfileAction,
  saveAreasAction,
  addPortfolioAction,
  removePortfolioAction,
}: {
  profile: ArtistProfile;
  categories: { slug: string; name: string }[];
  localities: { id: number; name: string; zone: string }[];
  quickNav?: React.ReactNode;
  saveProfileAction: (s: ActionState, f: FormData) => Promise<ActionState>;
  saveAreasAction: (s: ActionState, f: FormData) => Promise<ActionState>;
  addPortfolioAction: (s: ActionState, f: FormData) => Promise<ActionState>;
  removePortfolioAction: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [aboutDrawerOpen, setAboutDrawerOpen] = useState(false);
  const [areasDrawerOpen, setAreasDrawerOpen] = useState(false);
  const [portfolioDrawerOpen, setPortfolioDrawerOpen] = useState(false);

  // Map locality IDs to locality names
  const selectedLocalities = localities.filter((l) => p.localities.includes(l.id));
  const selectedCategories = categories.filter((c) => p.services.includes(c.slug));
  const [statusLabel, statusTone] = STATUS[p.status];
  const details: { label: string; value: string; muted?: boolean; mono?: boolean; verified?: boolean }[] = [
    { label: "Experience", value: p.experience_years ? `${p.experience_years} years` : "Not set", muted: !p.experience_years, verified: p.experience_verified },
    { label: "Languages", value: p.languages || "Not set", muted: !p.languages },
    { label: "Mobile", value: p.phone, mono: true },
    { label: "Instagram", value: p.instagram || "Not linked", muted: !p.instagram },
    { label: "Facebook", value: p.facebook || "Not linked", muted: !p.facebook },
    { label: "YouTube", value: p.youtube || "Not linked", muted: !p.youtube },
  ];

  return (
    <>
      {/* 1. Merged Top Identity + About You Card */}
      <section id="about" className="card scroll-mt-20 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {p.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo_url} alt="" className="h-12 w-12 flex-none rounded-full object-cover sm:h-14 sm:w-14" />
            ) : (
              <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-plum font-display text-lg text-ivory sm:h-14 sm:w-14 sm:text-xl" aria-hidden>
                {initials(p.name)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl leading-tight text-plum sm:text-2xl">{p.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <Badge tone={statusTone}>{statusLabel}</Badge>
                {p.status === "active" && p.is_published && (
                  <Link href={`/artists/${p.slug}`} target="_blank" className="link text-xs font-medium">
                    View public profile
                  </Link>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAboutDrawerOpen(true)}
            aria-label="Edit details"
            title="Edit details"
            className="grid h-9 w-9 flex-none place-items-center rounded-full border hairline bg-ivory text-plum transition-colors hover:bg-blush/60"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </button>
        </div>

        <div className="mt-3 border-t hairline pt-2.5">
          {p.bio ? (
            <p className="text-xs leading-relaxed text-plum-ink whitespace-pre-wrap sm:text-sm">
              {p.bio}
            </p>
          ) : (
            <p className="text-xs italic text-muted">
              No bio added yet. Tell customers about your journey and specialties.
            </p>
          )}
        </div>

        <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 border-t hairline pt-2.5 sm:grid-cols-3">
          {details.map((d) => (
            <div key={d.label} className="min-w-0">
              <dt className="text-[11px] leading-tight text-muted">{d.label}</dt>
              <dd
                className={`mt-0.5 flex items-center text-xs sm:text-[13px] ${
                  d.muted ? "font-normal text-muted" : "font-semibold text-plum-ink"
                } ${d.mono ? "font-mono" : ""}`}
              >
                <span className="truncate">{d.value}</span>
                {d.verified && (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="ml-1 flex-none text-success" aria-hidden>
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {quickNav}

      {/* 2. Service Areas and Specialties Section */}
      <section id="areas" className="mt-8 scroll-mt-20">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl text-plum">Service areas and specialties</h2>
            <p className="text-xs text-muted sm:text-sm">Localities you serve and styles you excel at.</p>
          </div>
          <button
            type="button"
            onClick={() => setAreasDrawerOpen(true)}
            aria-label="Edit areas and specialties"
            title="Edit areas and specialties"
            className="grid h-9 w-9 flex-none place-items-center rounded-full border hairline bg-ivory text-plum transition-colors hover:bg-blush/60"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </button>
        </div>

        <div className="card mt-3 space-y-4 p-4 sm:p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Specialties</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedCategories.length > 0 ? (
                selectedCategories.map((c) => (
                  <span
                    key={c.slug}
                    className="inline-flex items-center rounded-full bg-plum/10 px-3 py-1 text-xs font-medium text-plum"
                  >
                    {c.name}
                  </span>
                ))
              ) : (
                <p className="text-xs text-muted italic">No specialties chosen.</p>
              )}
            </div>
          </div>

          <div className="border-t hairline pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Service Areas in Hyderabad ({selectedLocalities.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedLocalities.length > 0 ? (
                selectedLocalities.map((l) => (
                  <span
                    key={l.id}
                    className="inline-flex items-center gap-1 rounded-md border hairline bg-white px-2.5 py-1 text-xs text-plum-ink shadow-2xs"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-plum/70" aria-hidden>
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                      <circle cx="12" cy="9" r="2.5" />
                    </svg>
                    <span>{l.name}</span>
                    <span className="text-[10px] text-muted">({l.zone})</span>
                  </span>
                ))
              ) : (
                <p className="text-xs text-muted italic">No service areas chosen yet. Click &apos;Edit areas&apos; to pick locations.</p>
              )}
            </div>
          </div>

          <div className="border-t hairline pt-3 flex items-center justify-between text-xs text-muted">
            <span>Daily booking limit:</span>
            <span className="font-semibold text-plum-ink">
              {p.max_bookings_per_day ? `${p.max_bookings_per_day} bookings / day` : "No limit"}
            </span>
          </div>
        </div>
      </section>

      {/* 3. Portfolio Section */}
      <section id="portfolio" className="mt-8 scroll-mt-20">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl text-plum">Portfolio</h2>
            <p className="text-xs text-muted sm:text-sm">
              Photos of your past work shown on your public profile ({p.portfolio.length}/24).
            </p>
          </div>
          {p.portfolio.length < 24 && (
            <button
              type="button"
              onClick={() => setPortfolioDrawerOpen(true)}
              className="btn btn-primary btn-sm flex items-center gap-1.5 shadow-xs"
            >
              <span>+</span>
              <span>Add photos</span>
            </button>
          )}
        </div>

        {p.portfolio.length > 0 ? (
          <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {p.portfolio.map((ph) => (
              <li key={ph.id} className="group relative overflow-hidden rounded-[var(--radius-sm)] border hairline bg-white shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ph.image_url}
                  alt={ph.caption || "Portfolio photo"}
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {ph.caption && (
                  <p className="truncate p-1.5 text-[11px] text-muted">{ph.caption}</p>
                )}
                <div className="absolute inset-x-1 bottom-1">
                  <ActionForm
                    action={removePortfolioAction}
                    submitLabel="Remove"
                    pendingLabel="…"
                    danger
                    className="[&>div]:mt-0 [&_button]:w-full [&_button]:min-h-8 [&_button]:text-xs [&_button]:py-1"
                  >
                    <input type="hidden" name="id" value={ph.id} />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="card mt-3 p-6 text-center">
            <p className="font-semibold text-plum-ink">No portfolio photos yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted sm:text-sm">
              Upload photos of your real henna designs to attract more bridal and party bookings.
            </p>
            <button
              type="button"
              onClick={() => setPortfolioDrawerOpen(true)}
              className="btn btn-primary btn-sm mt-3"
            >
              + Upload photos
            </button>
          </div>
        )}
      </section>

      {/* DRAWERS: Side drawer on PC, Full screen on mobile */}

      {/* About You Drawer */}
      <Drawer
        open={aboutDrawerOpen}
        onClose={() => setAboutDrawerOpen(false)}
        title="Edit profile details"
        subtitle="This information is displayed to customers on your public artist page."
        maxWidth="lg"
      >
        <ActionForm
          action={saveProfileAction}
          submitLabel="Save profile"
          encType="multipart/form-data"
          onSuccess={() => {
            setTimeout(() => setAboutDrawerOpen(false), 900);
          }}
          className="space-y-4"
        >
          <PhotoInput
            name="photo"
            label={p.photo_url ? "Change profile photo" : "Profile photo"}
            hint="A clear, friendly photo of your face builds trust with customers."
          />
          <div className="field">
            <label htmlFor="name">Name shown to customers</label>
            <input
              id="name"
              name="name"
              className="input"
              required
              minLength={2}
              maxLength={80}
              defaultValue={p.name}
              autoComplete="name"
              autoCapitalize="words"
            />
          </div>
          <div className="field">
            <label htmlFor="bio">About you</label>
            <textarea
              id="bio"
              name="bio"
              className="input min-h-32"
              maxLength={1200}
              defaultValue={p.bio}
              placeholder="Your story, styles you love, bridal experience, the henna you use…"
            />
            <p className="field-hint">At least 40 characters. Shown at the top of your profile.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor="experience_years">Years of experience</label>
              <input
                id="experience_years"
                name="experience_years"
                type="number"
                inputMode="numeric"
                min={0}
                max={60}
                className="input"
                defaultValue={p.experience_years ?? ""}
              />
              <p className="field-hint">
                {p.experience_verified ? "Verified by VAISHORA" : "Shown on your profile once our team verifies it."}
              </p>
            </div>
            <div className="field">
              <label htmlFor="languages">Languages you speak</label>
              <input
                id="languages"
                name="languages"
                className="input"
                maxLength={120}
                defaultValue={p.languages}
                placeholder="Telugu, Hindi, English"
              />
            </div>
            <div className="field">
              <label htmlFor="phone">Mobile number</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                className="input"
                required
                defaultValue={p.phone}
                autoComplete="tel"
              />
              <p className="field-hint">Shared with customers only for confirmed bookings.</p>
            </div>
            <div className="field">
              <label htmlFor="instagram">Instagram handle or link</label>
              <input
                id="instagram"
                name="instagram"
                className="input"
                maxLength={200}
                defaultValue={p.instagram ?? ""}
                placeholder="@yourhandle or https://instagram.com/…"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <div className="field">
              <label htmlFor="facebook">Facebook profile or page link</label>
              <input
                id="facebook"
                name="facebook"
                className="input"
                maxLength={200}
                defaultValue={p.facebook ?? ""}
                placeholder="https://facebook.com/… or username"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <div className="field">
              <label htmlFor="youtube">YouTube channel or link</label>
              <input
                id="youtube"
                name="youtube"
                className="input"
                maxLength={200}
                defaultValue={p.youtube ?? ""}
                placeholder="https://youtube.com/@channel or @handle"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          </div>
        </ActionForm>
      </Drawer>

      {/* Areas Drawer */}
      <Drawer
        open={areasDrawerOpen}
        onClose={() => setAreasDrawerOpen(false)}
        title="Edit service areas & specialties"
        subtitle="Choose areas you can travel to on time. Customers only see you in these localities."
        maxWidth="xl"
      >
        <ActionForm
          action={saveAreasAction}
          submitLabel="Save areas and specialties"
          resetOnSuccess={false}
          onSuccess={() => {
            setTimeout(() => setAreasDrawerOpen(false), 900);
          }}
          className="space-y-5"
        >
          <fieldset>
            <legend className="text-sm font-semibold text-plum-ink">Specialties</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {categories.map((c) => (
                <label
                  key={c.slug}
                  className="chip cursor-pointer has-[:checked]:border-plum has-[:checked]:bg-plum has-[:checked]:text-ivory"
                >
                  <input
                    type="checkbox"
                    name="services"
                    value={c.slug}
                    defaultChecked={p.services.includes(c.slug)}
                    className="sr-only"
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5 pt-2">
            <MultiLocationPicker
              name="localities"
              mode="id"
              label="Service areas"
              hint="Search Google Maps to add areas you can travel to. Each chosen area appears as a tag."
              defaultValue={p.localities}
              availableLocalities={localities.map((l) => ({ id: l.id, name: l.name, zone: l.zone }))}
              placeholder="Click to search and add service areas with Google Maps..."
            />
          </div>

          <div className="field max-w-xs">
            <label htmlFor="max_bookings_per_day">
              Most bookings per day <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="max_bookings_per_day"
              name="max_bookings_per_day"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              className="input"
              defaultValue={p.max_bookings_per_day ?? ""}
              placeholder="No limit"
            />
          </div>
        </ActionForm>
      </Drawer>

      {/* Portfolio Drawer */}
      <Drawer
        open={portfolioDrawerOpen}
        onClose={() => setPortfolioDrawerOpen(false)}
        title="Add photos to portfolio"
        subtitle="Upload up to 8 photos at a time of your mehendi designs."
        maxWidth="lg"
      >
        <ActionForm
          action={addPortfolioAction}
          submitLabel="Upload to portfolio"
          pendingLabel="Uploading…"
          encType="multipart/form-data"
          onSuccess={() => {
            setTimeout(() => setPortfolioDrawerOpen(false), 900);
          }}
          className="space-y-4"
        >
          <PhotoInput name="images" label="Select photos" multiple max={8} required />
          <div className="field">
            <label htmlFor="caption">
              Caption <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="caption"
              name="caption"
              className="input"
              maxLength={120}
              placeholder="e.g. Bridal mehendi, Kondapur, 2026"
            />
          </div>
        </ActionForm>
      </Drawer>
    </>
  );
}
