import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { ResponsiveFooter } from "@/components/site/ResponsiveFooter";
import { Suspense } from "react";
import { FloatingCartBar } from "@/components/cart/FloatingCartBar";
import { SiteTabBar } from "@/components/site/SiteTabBar";
import { ReviewPrompt } from "@/components/site/ReviewPrompt";
import { SiteSchema } from "@/components/site/SiteSchema";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 btn btn-primary">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1 w-full max-w-full min-w-0 overflow-x-clip">
        {children}
      </main>
      <ResponsiveFooter>
        <Footer />
      </ResponsiveFooter>
      <Suspense fallback={null}>
        <SiteSchema />
      </Suspense>
      <Suspense fallback={null}>
        <FloatingCartBar />
        <SiteTabBar />
        <ReviewPrompt />
      </Suspense>
    </>
  );
}
