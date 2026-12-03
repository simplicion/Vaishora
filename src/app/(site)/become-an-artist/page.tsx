import type { Metadata } from "next";
import { ApplicationForm } from "@/components/artist/ApplicationForm";
import { artistPortalHref } from "@/lib/urls";
import { CITY, SITE_NAME } from "@/server/seo";

export const metadata: Metadata = {
  title: `Become a ${SITE_NAME} mehendi artist in ${CITY}`,
  description: `Join ${SITE_NAME} as a verified mehendi artist in ${CITY}. Get advance-paid bookings, set your own hours, publish your designs and prices, and receive direct payouts.`,
  keywords: ["mehendi artist jobs Hyderabad", "join Vaishora artist", "freelance mehendi artist Hyderabad"],
  alternates: { canonical: "/become-an-artist" },
  openGraph: { title: `Become a ${SITE_NAME} artist`, url: "/become-an-artist", siteName: SITE_NAME },
};

export default function BecomeArtistPage() {
  return (
    <div className="container-v grid max-w-5xl gap-8 py-8 md:grid-cols-[1fr_1.2fr] md:gap-10 md:py-16">
      <div>
        <h1 className="text-[2.3rem] md:text-5xl">Grow your mehendi work with VAISHORA</h1>
        <p className="mt-3 text-muted">Bookings with the advance already paid, your own working hours, your own designs and prices, and payouts straight to your bank.</p>
        <h2 className="mt-8 text-2xl">How joining works</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Fill in your mobile number, experience and service areas here.</li>
          <li>If you’re not signed in yet, sign up or sign in as a VAISHORA user when you apply — your details stay saved.</li>
          <li>Our team reviews your application (usually 2–3 working days) and emails you once you’re approved.</li>
          <li>Your normal user profile stays as it is, and you can open your <strong>Artist portal</strong> anytime from your account or side menu.</li>
          <li>Upload designs, set working hours, accept bookings and request payouts from your portal.</li>
        </ol>
        <p className="mt-6 text-sm">
          Already applied?{" "}
          <a href={artistPortalHref()} className="link">
            Open the artist portal
          </a>
        </p>
      </div>
      <ApplicationForm />
    </div>
  );
}
