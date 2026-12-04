import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { NavigationProgress } from "@/components/site/NavigationProgress";
import { MetaPixel } from "@/components/site/MetaPixel";
import { ProductionGuard } from "@/components/site/ProductionGuard";
import { isLocalHostname } from "@/lib/live-guard";
import { DEFAULT_SETTINGS, getSettings } from "@/server/settings";
import { siteUrl } from "@/server/env";
import "./globals.css";

async function MetaPixelLoader() {
  const settings = await getSettings().catch(() => DEFAULT_SETTINGS);
  return <MetaPixel pixelIds={settings.meta.pixel_ids} />;
}

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "VAISHORA — Mehendi artists in Hyderabad, booked online", template: "%s · VAISHORA" },
  description:
    "Explore mehendi designs on an interactive 3D hand, see transparent prices and book a mehendi artist at home in Hyderabad.",
  applicationName: "VAISHORA",
  keywords: ["mehendi artist Hyderabad", "mehendi designs", "bridal mehendi", "henna artist at home", "Arabic mehendi", "mehendi booking"],
  category: "beauty",
  openGraph: { siteName: "VAISHORA", locale: "en_IN", type: "website" },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  formatDetection: { telephone: false },
};

const IS_LIVE_SITE = (() => {
  if (process.env.NODE_ENV !== "production") return false;
  try {
    return !isLocalHostname(new URL(siteUrl()).hostname);
  } catch {
    return false;
  }
})();

export const viewport: Viewport = {
  themeColor: "#4b1d3f",
  width: "device-width",
  initialScale: 1,
  maximumScale: IS_LIVE_SITE ? 1 : 5,
  userScalable: !IS_LIVE_SITE,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${cormorant.variable} ${manrope.variable}`}>
      <body className="min-h-dvh flex flex-col w-full max-w-full overflow-x-clip">
        <Suspense fallback={null}>
          <NavigationProgress />
          <MetaPixelLoader />
        </Suspense>
        <ProductionGuard />
        {children}
      </body>
    </html>
  );
}
