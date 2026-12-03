"use client";

import { useEffect, useState } from "react";

// Who is signed in on the website, shared by the header and the mobile tab bar (one request per page load).

export interface SiteAccount {
  customer: { id: string; name: string; phone: string | null; email: string | null } | null;
  artist: { name: string; status: string } | null;
}

let cache: Promise<SiteAccount> | null = null;
const listeners = new Set<(a: SiteAccount) => void>();

export function loadSiteAccount(force = false): Promise<SiteAccount> {
  if (!cache || force)
    cache = fetch("/api/account", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}) as Promise<Partial<SiteAccount>>)
      .then((j) => ({ customer: j.customer ?? null, artist: j.artist ?? null }))
      .catch(() => ({ customer: null, artist: null }));
  return cache;
}

/** Re-reads who is signed in and updates the header and tab bar (after sign-in / sign-out elsewhere). */
export async function refreshSiteAccount() {
  const a = await loadSiteAccount(true);
  listeners.forEach((l) => l(a));
}

export function useSiteAccount() {
  const [account, setAccount] = useState<SiteAccount | null>(null);
  useEffect(() => {
    let live = true;
    void loadSiteAccount().then((a) => live && setAccount(a));
    const on = (a: SiteAccount) => setAccount(a);
    listeners.add(on);
    return () => {
      live = false;
      listeners.delete(on);
    };
  }, []);
  return account;
}
