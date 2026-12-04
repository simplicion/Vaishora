"use client";

import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { META_PIXEL_ID, trackMetaEvent, type MetaEventParams, type MetaStandardEvent } from "@/lib/meta-pixel";

function isInternalPortalPath(pathname: string) {
  return pathname.startsWith("/admin") || pathname.startsWith("/artist-portal");
}

export function MetaPixel() {
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);
  const query = searchParams?.toString() ?? "";

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (isInternalPortalPath(pathname)) return;
    trackMetaEvent("PageView");
  }, [pathname, query]);

  if (isInternalPortalPath(pathname)) return null;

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
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');`,
        }}
      />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height={1}
          width={1}
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
          alt=""
        />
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
