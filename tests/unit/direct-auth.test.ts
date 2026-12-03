import { afterEach, describe, expect, it } from "vitest";
import {
  buildPkceChallenge,
  resolveRequestOrigin,
  sanitizeNextPath,
  signOAuthTxCookie,
  startGoogleAuthTransaction,
  verifyOAuthTxCookie,
} from "@/server/google-auth";
import { hashOtpCode } from "@/server/email-auth";

describe("Direct Google OAuth helpers", () => {
  afterEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
  });

  it("blocks open redirects in sanitizeNextPath", () => {
    expect(sanitizeNextPath("/book/mandala")).toBe("/book/mandala");
    expect(sanitizeNextPath("/account?artist=1")).toBe("/account?artist=1");
    expect(sanitizeNextPath("//evil.com")).toBe("/account");
    expect(sanitizeNextPath("https://evil.com")).toBe("/account");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/account");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/account");
    expect(sanitizeNextPath("", "/custom")).toBe("/custom");
  });

  it("resolves trusted origins from proxy headers safely", () => {
    const reqLocal = new Request("http://127.0.0.1:3000/api/auth/google", {
      headers: { "x-forwarded-host": "localhost:3003", "x-forwarded-proto": "http" },
    });
    expect(resolveRequestOrigin(reqLocal)).toBe("http://localhost:3003");

    const reqProd = new Request("http://localhost:3000/api/auth/google", {
      headers: { "x-forwarded-host": "vaishora.vercel.app", "x-forwarded-proto": "https" },
    });
    expect(resolveRequestOrigin(reqProd)).toBe("https://vaishora.vercel.app");

    const reqSpoof = new Request("http://localhost:3000/api/auth/google", {
      headers: { "x-forwarded-host": "attacker.example.com", "x-forwarded-proto": "https" },
    });
    expect(resolveRequestOrigin(reqSpoof)).toBe("http://localhost:3000");
  });

  it("signs and verifies OAuth state cookies and detects tampering or expiry", () => {
    const tx = {
      state: "state-abc",
      codeVerifier: "verifier-xyz",
      redirectUri: "https://vaishora.vercel.app/api/auth/google/callback",
      next: "/book/bridal",
      as: "customer" as const,
      artistMode: false,
      exp: Date.now() + 60_000,
    };
    const signed = signOAuthTxCookie(tx);
    expect(verifyOAuthTxCookie(signed)).toMatchObject({ state: "state-abc", next: "/book/bridal" });

    // Tampered signature rejected
    expect(verifyOAuthTxCookie(`${signed}a`)).toBeNull();
    // Expired rejected
    expect(verifyOAuthTxCookie(signOAuthTxCookie({ ...tx, exp: Date.now() - 1000 }))).toBeNull();
  });

  it("builds valid Google Auth transaction URL with PKCE S256", () => {
    process.env.GOOGLE_CLIENT_ID = "12345.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "secret-xyz";
    const req = new Request("http://localhost:3003/api/auth/google", {
      headers: { "x-forwarded-host": "localhost:3003", "x-forwarded-proto": "http" },
    });
    const { authUrl, cookieValue, redirectUri } = startGoogleAuthTransaction(req, {
      next: "/book/lotus",
      as: "customer",
    });
    expect(redirectUri).toBe("http://localhost:3003/api/auth/google/callback");
    const parsedUrl = new URL(authUrl);
    expect(parsedUrl.origin + parsedUrl.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(parsedUrl.searchParams.get("client_id")).toBe("12345.apps.googleusercontent.com");
    expect(parsedUrl.searchParams.get("scope")).toBe("openid email profile");
    expect(parsedUrl.searchParams.get("code_challenge_method")).toBe("S256");

    const decoded = verifyOAuthTxCookie(cookieValue)!;
    expect(decoded.redirectUri).toBe(redirectUri);
    expect(decoded.as).toBe("customer");
    expect(parsedUrl.searchParams.get("code_challenge")).toBe(buildPkceChallenge(decoded.codeVerifier));
  });

  it("hashes OTP codes deterministically scoped by email and purpose", () => {
    const h1 = hashOtpCode("Asha@Example.com", "signup", "123456");
    const h2 = hashOtpCode("asha@example.com", "signup", "123456");
    const h3 = hashOtpCode("asha@example.com", "reset", "123456");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});
