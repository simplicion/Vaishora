"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { refreshSiteAccount } from "@/components/site/site-account";

export function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/account", { method: "DELETE" });
      refreshSiteAccount();
      router.push("/account");
      router.refresh();
    } catch {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={onLogout}
      disabled={busy}
      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border hairline bg-white px-3 py-1.5 text-xs font-semibold text-plum transition-colors hover:border-plum hover:bg-blush/40 disabled:opacity-50 ${className}`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
      <span>{busy ? "Signing out…" : "Log out"}</span>
    </button>
  );
}
