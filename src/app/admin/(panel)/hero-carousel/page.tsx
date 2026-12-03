import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/server/auth";
import { listAllHeroSlides } from "@/server/hero-slides";
import { HeroCarouselManager } from "@/components/admin/HeroCarouselManager";

export const metadata = { title: "Hero Carousel & Videos · VAISHORA Admin" };

async function CarouselContent() {
  await connection();
  await requireRole(["admin", "staff"]);
  const slides = await listAllHeroSlides();

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl">
      <HeroCarouselManager initialSlides={slides} />
    </div>
  );
}

export default function AdminHeroCarouselPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 sm:p-6 lg:p-8 max-w-5xl">
          <div className="sk h-64 w-full rounded-[var(--radius-md)]" />
        </div>
      }
    >
      <CarouselContent />
    </Suspense>
  );
}
