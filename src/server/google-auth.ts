import "server-only";
import crypto from "node:crypto";
import { hmacSha256Hex, randomToken, safeEqual } from "./crypto";
import { appSecret, configuredPublicHosts, customApexDomain, siteUrl } from "./env";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

export const GOOGLE_OAUTH_COOKIE = "vsh_google_oauth";

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    public status = 401,
  ) {
    super(message);
  }
}

export function googleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID ?? "").trim();
}

export function googleClientSecret(): string {
  return (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
}

export function googleAuthConfigured(): boolean {
  return !!(googleClientId() && googleClientSecret());
}

/** Prevents open redirects: only relative in-site paths are allowed. */
export function sanitizeNextPath(raw: string | null | undefined, fallback = "/account"): string {
  const v = (raw ?? "").trim();
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback;
  if (/[\r\n\0]/.test(v)) return fallback;
  return v;
}

function isTrustedHost(host: string): boolean {
  const clean = host.toLowerCase().trim();
  const hostname = clean.split(":")[0];
  if (/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(clean)) return true;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i.test(hostname)) return true;
  if (configuredPublicHosts().includes(clean)) return true;
  const apex = customApexDomain();
  if (apex && (hostname === apex || hostname.endsWith(`.${apex}`))) return true;
  return false;
}

export function resolveRequestOrigin(req: Request): string {
  const edgeHost = req.headers.get("x-vaishora-host")?.split(",")[0]?.trim();
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = (edgeHost || fwdHost || req.headers.get("host") || "").trim();
  if (host && isTrustedHost(host)) {
    const edgeProto = req.headers.get("x-vaishora-proto")?.split(",")[0]?.trim().toLowerCase();
    const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const rawProto = edgeProto || fwdProto;
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    const proto = rawProto === "http" || rawProto === "https" ? rawProto : isLocal ? "http" : "https";
    return `${proto}://${host}`;
  }
  return siteUrl();
}

export function redirectUriForRequest(req: Request): string {
  const override = (process.env.GOOGLE_REDIRECT_URI ?? "").trim();
  if (override) return override;
  return `${resolveRequestOrigin(req)}/api/auth/google/callback`;
}

export interface GoogleOAuthTxPayload {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  next: string;
  as: "auto" | "customer";
  artistMode: boolean;
  exp: number;
}

export function signOAuthTxCookie(payload: GoogleOAuthTxPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = hmacSha256Hex(appSecret(), body);
  return `${body}.${sig}`;
}

export function verifyOAuthTxCookie(raw: string | undefined): GoogleOAuthTxPayload | null {
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!safeEqual(hmacSha256Hex(appSecret(), body), sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as GoogleOAuthTxPayload;
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    if (!parsed.state || !parsed.codeVerifier || !parsed.redirectUri) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildPkceChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

/** Builds the Google OAuth consent URL (with PKCE S256) and the signed HTTP-only cookie value. */
export function startGoogleAuthTransaction(
  req: Request,
  opts: { next?: string | null; as?: "auto" | "customer"; artistMode?: boolean },
): { authUrl: string; cookieValue: string; redirectUri: string } {
  if (!googleAuthConfigured()) {
    throw new GoogleAuthError("Google Sign-In is not configured on the server yet.", 503);
  }
  const state = randomToken(24);
  const codeVerifier = randomToken(32);
  const codeChallenge = buildPkceChallenge(codeVerifier);
  const redirectUri = redirectUriForRequest(req);
  const next = sanitizeNextPath(opts.next, opts.artistMode ? "/account?artist=1" : "/account");

  const payload: GoogleOAuthTxPayload = {
    state,
    codeVerifier,
    redirectUri,
    next,
    as: opts.as === "customer" ? "customer" : "auto",
    artistMode: !!opts.artistMode,
    exp: Date.now() + 10 * 60_000,
  };

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", googleClientId());
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");

  return {
    authUrl: url.toString(),
    cookieValue: signOAuthTxCookie(payload),
    redirectUri,
  };
}

// ------------------------------------------------------------------ Token & ID token verification

interface GoogleJwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

let jwksCache: { at: number; keys: GoogleJwk[] } | null = null;

async function fetchGoogleJwks(force = false): Promise<GoogleJwk[]> {
  if (!force && jwksCache && Date.now() - jwksCache.at < 3600_000) return jwksCache.keys;
  const res = await fetch(GOOGLE_JWKS_URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new GoogleAuthError("Could not reach Google authentication keys", 502);
  const json = (await res.json()) as { keys?: GoogleJwk[] };
  jwksCache = { at: Date.now(), keys: json.keys ?? [] };
  return jwksCache.keys;
}

export interface GoogleUserClaims {
  sub: string;
  email: string;
  emailVerified: true;
  name: string | null;
  picture: string | null;
}

/** Verifies Google's RS256 OIDC ID token locally using Google's JWKS keys. */
export async function verifyGoogleIdToken(token: string): Promise<GoogleUserClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new GoogleAuthError("Malformed Google identity token");
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { alg?: string; kid?: string };
  if (header.alg !== "RS256") throw new GoogleAuthError("Unexpected Google token algorithm");

  let keys = await fetchGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new GoogleAuthError("Unknown Google signing key");

  const key = crypto.createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: "jwk" });
  const valid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    key,
    Buffer.from(parts[2], "base64url"),
  );
  if (!valid) throw new GoogleAuthError("Google identity signature check failed");

  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") {
    throw new GoogleAuthError("Google token issuer mismatch");
  }
  const clientId = googleClientId();
  const aud = claims.aud;
  if (!(aud === clientId || (Array.isArray(aud) && aud.includes(clientId)))) {
    throw new GoogleAuthError("Google token was not issued for VAISHORA");
  }
  if (typeof claims.exp !== "number" || claims.exp < now - 30) {
    throw new GoogleAuthError("Google sign-in expired, please try again");
  }
  if (typeof claims.sub !== "string" || !claims.sub) {
    throw new GoogleAuthError("Google account subject is missing");
  }
  if (typeof claims.email !== "string" || !claims.email.trim()) {
    throw new GoogleAuthError("Google did not share an email address");
  }
  if (claims.email_verified !== true) {
    throw new GoogleAuthError("Please verify your email address in Google first before signing in.");
  }

  return {
    sub: claims.sub,
    email: claims.email.trim().toLowerCase(),
    emailVerified: true,
    name: typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : null,
    picture: typeof claims.picture === "string" && claims.picture.trim() ? claims.picture.trim() : null,
  };
}

/** Exchanges the Google authorization code server-side using client secret and PKCE verifier. */
export async function exchangeGoogleCode(input: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<GoogleUserClaims> {
  const body = new URLSearchParams({
    code: input.code,
    client_id: googleClientId(),
    client_secret: googleClientSecret(),
    redirect_uri: input.redirectUri,
    grant_type: "authorization_code",
    code_verifier: input.codeVerifier,
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  const tok = (await res.json().catch(() => ({}))) as {
    id_token?: string;
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok) {
    throw new GoogleAuthError(tok.error_description || tok.error || "Could not verify Google sign-in", 401);
  }
  if (tok.id_token) {
    return verifyGoogleIdToken(tok.id_token);
  }
  if (tok.access_token) {
    const uiRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tok.access_token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (uiRes.ok) {
      const ui = (await uiRes.json()) as Record<string, unknown>;
      if (typeof ui.sub === "string" && typeof ui.email === "string" && ui.email_verified === true) {
        return {
          sub: ui.sub,
          email: ui.email.trim().toLowerCase(),
          emailVerified: true,
          name: typeof ui.name === "string" && ui.name.trim() ? ui.name.trim() : null,
          picture: typeof ui.picture === "string" && ui.picture.trim() ? ui.picture.trim() : null,
        };
      }
    }
  }
  throw new GoogleAuthError("Google sign-in could not be verified", 401);
}
