"use client";

import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { trackMetaEvent, trackMetaPurchaseOnce, type MetaEventParams, type MetaStandardEvent } from "@/lib/meta-pixel";
import { useSiteAccount } from "@/components/site/site-account";

function isInternalPortalPath(pathname: string) {
  return pathname.startsWith("/admin") || pathname.startsWith("/artist-portal");
}

function normalizePhoneForMeta(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits.length >= 10 ? digits : undefined;
}

export function MetaPixel({ pixelIds }: { pixelIds: string[] }) {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const account = useSiteAccount();
  const isFirstRender = useRef(true);
  const matchedCustomerId = useRef<string | null>(null);
  const query = searchParams?.toString() ?? "";

  const cleanIds = pixelIds.map((id) => id.trim()).filter((id) => /^\d{6,25}$/.test(id));

  useEffect(() => {
    if (!cleanIds.length) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (isInternalPortalPath(pathname)) return;
    trackMetaEvent("PageView");
  }, [pathname, query, cleanIds.length]);

  // Advanced Matching: attach signed-in customer identifiers (Meta SDK hashes them automatically).
  useEffect(() => {
    const c = account?.customer;
    if (!c || !cleanIds.length || typeof window === "undefined" || typeof window.fbq !== "function") return;
    if (matchedCustomerId.current === c.id) return;
    matchedCustomerId.current = c.id;
    const match: Record<string, string> = { ct: "hyderabad", country: "in" };
    if (c.email?.trim()) match.em = c.email.trim().toLowerCase();
    const ph = normalizePhoneForMeta(c.phone);
    if (ph) match.ph = ph;
    if (c.name?.trim()) match.fn = c.name.trim().split(/\s+/)[0].toLowerCase();
    for (const id of cleanIds) {
      window.fbq("init", id, match);
    }
  }, [account?.customer, cleanIds]);

  if (!cleanIds.length || isInternalPortalPath(pathname)) return null;

  const initLines = cleanIds.map((id) => `fbq('init', '${id}');`).join("\n");

  return (
    <>
      <Script
        id="meta-pixel-base"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
${initLines}
fbq('track', 'PageView');`,
        }}
      />
      <noscript>
        {cleanIds.map((id) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={id}
            height={1}
            width={1}
            style={{ display: "none" }}
            src={`https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1`}
            alt=""
          />
        ))}
      </noscript>
    </>
  );
}

/** Declarative client tracker for Server Component pages (e.g. ViewContent on design/artist pages). */
export function TrackMetaEvent({
  event,
  params,
}: {
  event: MetaStandardEvent;
  params: MetaEventParams;
}) {
  const firedKey = useRef("");
  const key = `${event}:${JSON.stringify(params)}`;

  useEffect(() => {
    if (firedKey.current === key) return;
    firedKey.current = key;
    trackMetaEvent(event, params);
  }, [event, key, params]);

  return null;
}

/** Fires a deduplicated Purchase event on order confirmation pages. */
export function TrackMetaPurchase({
  orderCode,
  params,
}: {
  orderCode: string;
  params: MetaEventParams;
}) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    trackMetaPurchaseOnce(orderCode, params);
  }, [orderCode, params]);

  return null;
}
