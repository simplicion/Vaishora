"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";

function ResponsiveFooterInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/" || pathname === "";

  return (
    <div className={isHome ? "block" : "hidden md:block"}>
      {children}
    </div>
  );
}

export function ResponsiveFooter({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="hidden md:block">{children}</div>}>
      <ResponsiveFooterInner>{children}</ResponsiveFooterInner>
    </Suspense>
  );
}
