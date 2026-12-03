import "server-only";
import crypto from "node:crypto";
import { safeEqual } from "./crypto";

// Server-side 180 Pay payment verification & webhook signature checks.

const API = "https://api.180core.cloud";

export const ONE_EIGHTY_CLIENT_ID = process.env.ONE_EIGHTY_CLIENT_ID || process.env.NEXT_PUBLIC_CORE_CLIENT_ID || "";

export class OneEightyError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

// ------------------------------------------------------------------ pay

export interface VerifiedPaySession {
  sessionId: string;
  transactionId: string | null;
  amountRupees: number;
  currency: string;
  paid: boolean;
  raw: unknown;
}

/** Looks up a 180 Pay checkout session and checks it belongs to us and is genuinely paid. */
export async function fetchPaySession(sessionId: string): Promise<VerifiedPaySession> {
  if (!/^sess_[A-Za-z0-9_-]{6,120}$/.test(sessionId)) throw new OneEightyError("Invalid payment session", 400);
  if (process.env.NODE_ENV === "production" && sessionId.startsWith("sess_sandbox")) throw new OneEightyError("Sandbox payments are not accepted", 400);
  const res = await fetch(`${API}/api/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const j = (await res.json().catch(() => ({}))) as { session?: Record<string, unknown> & { app?: { clientId?: string } } };
  const s = j.session;
  if (!res.ok || !s) throw new OneEightyError("Payment session not found", 404);
  if ((s.metadata as { autoCreated?: boolean } | undefined)?.autoCreated && s.status === "PENDING") throw new OneEightyError("Payment session not found", 404);
  if (s.app?.clientId !== ONE_EIGHTY_CLIENT_ID) throw new OneEightyError("Payment does not belong to VAISHORA", 400);
  const status = String(s.status ?? "");
  return {
    sessionId,
    transactionId: typeof s.transactionId === "string" ? s.transactionId : null,
    amountRupees: Number(s.amount),
    currency: String(s.currency ?? ""),
    paid: ["CAPTURED", "COMPLETED"].includes(status),
    raw: s,
  };
}

/** Verifies an `x-180-signature` webhook (HMAC-SHA256 hex over `${ts}.${body}` or the raw body). */
export function verify180Webhook(rawBody: string, signatureHeader: string, timestampHeader: string | null): boolean {
  const secret = process.env.ONE_EIGHTY_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  let sig = signatureHeader.trim();
  let ts = timestampHeader;
  const m = /t=(\d+),\s*v1=([0-9a-f]+)/i.exec(sig);
  if (m) {
    ts = m[1];
    sig = m[2];
  }
  if (ts) {
    let t = Number(ts);
    if (t > 1e12) t = Math.floor(t / 1000);
    if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
    const mac = crypto.createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
    if (safeEqual(mac, sig)) return true;
  }
  return safeEqual(crypto.createHmac("sha256", secret).update(rawBody).digest("hex"), sig);
}
