import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { resolveCustomerIdForIdentity } from "@/server/auth-common";
import { findArtistForCustomer, matchArtistForIdentity } from "@/server/artist-auth";
import { siteUrl } from "@/server/env";
import {
  EmailAuthError,
  startEmailCodeChallenge,
  startEmailSignupChallenge,
  verifyEmailOtpChallenge,
  verifyEmailPasswordLogin,
} from "@/server/email-auth";

const sentOtps: Array<{ to: string; template: string; otpCode?: string }> = [];

vi.mock("@/server/email", async () => {
  const actual = await vi.importActual<typeof import("@/server/email")>("@/server/email");
  return {
    ...actual,
    smtpConfigured: () => true,
    sendEmail: async (m: { to: string; template: string; otpCode?: string }) => {
      sentOtps.push({ to: m.to, template: m.template, otpCode: m.otpCode });
      return "sent" as const;
    },
  };
});

beforeEach(() => {
  sentOtps.length = 0;
});

beforeAll(async () => {
  await getDb();
});

describe("Direct Email & Google Authentication integration", () => {
  it("runs full email signup -> OTP attempts limit -> OTP verify -> password login", async () => {
    const db = await getDb();
    const email = "signup.asha@example.com";

    await startEmailSignupChallenge(db, {
      name: "Asha Reddy",
      email,
      password: "Password123!",
    });

    const otp = sentOtps.find((m) => m.to === email && m.template === "auth_signup_otp")?.otpCode;
    expect(otp).toMatch(/^\d{6}$/);

    // Customer does not exist before OTP verification
    const beforeCust = await db.query(`SELECT id FROM customers WHERE lower(email) = $1`, [email]);
    expect(beforeCust.length).toBe(0);

    // Wrong code increments attempts
    await expect(
      verifyEmailOtpChallenge(db, { email, purpose: "signup", code: "000000" }),
    ).rejects.toThrow(/Incorrect verification code/i);

    // Verify with real code
    const verified = await verifyEmailOtpChallenge(db, {
      email,
      purpose: "signup",
      code: otp!,
    });
    expect(verified.name).toBe("Asha Reddy");
    expect(verified.passwordHash).toBeTruthy();

    const custId = await db.tx((q) =>
      resolveCustomerIdForIdentity(
        q,
        {
          provider: "email",
          sub: "",
          email: verified.email,
          emailVerified: true,
          name: verified.name,
          phone: null,
          phoneVerified: false,
        },
        { passwordHash: verified.passwordHash, replacePassword: true },
      ),
    );
    expect(custId).toBeTruthy();

    // Duplicate signup blocked after verification
    await expect(
      startEmailSignupChallenge(db, { name: "Dup", email, password: "AnotherPassword1" }),
    ).rejects.toThrow(/already exists/i);

    // Wrong password rejected
    await expect(
      verifyEmailPasswordLogin(db, { email, password: "WrongPassword" }),
    ).rejects.toBeInstanceOf(EmailAuthError);

    // Valid password succeeds
    const logged = await verifyEmailPasswordLogin(db, { email, password: "Password123!" });
    expect(logged).toMatchObject({ kind: "customer", customerId: custId, email });
  });

  it("locks an OTP challenge after 5 incorrect attempts", async () => {
    const db = await getDb();
    const email = "lockout.user@example.com";
    await startEmailCodeChallenge(db, { email, purpose: "signin" });
    const otp = sentOtps[0]?.otpCode;
    if (!otp) throw new Error("OTP not captured");
    const badCode = otp === "111111" ? "222222" : "111111";

    for (let i = 0; i < 5; i++) {
      await expect(
        verifyEmailOtpChallenge(db, { email, purpose: "signin", code: badCode }),
      ).rejects.toBeInstanceOf(EmailAuthError);
    }

    // Even the real code cannot be used after 5 bad guesses
    await expect(
      verifyEmailOtpChallenge(db, { email, purpose: "signin", code: otp }),
    ).rejects.toThrow(/Too many incorrect attempts/i);
  });

  it("links Google identity to unverified guest email while blocking hijacking", async () => {
    const db = await getDb();
    // Guest booked earlier with email but no verified identity
    const guestId = (
      await db.query<{ id: string }>(
        `INSERT INTO customers(name, phone, email, gender, profile_completed_at)
         VALUES ('Meera Guest', '+919822211111', 'meera.guest@example.com', 'female', now())
         RETURNING id`,
      )
    )[0].id;

    // Verified Google login links to that existing customer row
    const linkedId = await db.tx((q) =>
      resolveCustomerIdForIdentity(q, {
        provider: "google",
        sub: "google-sub-meera-1",
        email: "meera.guest@example.com",
        emailVerified: true,
        name: "Meera Nair",
        phone: null,
        phoneVerified: false,
        avatarUrl: "https://example.com/a.jpg",
      }),
    );
    expect(linkedId).toBe(guestId);

    // Attempting to take over with a different Google sub for the same email fails
    await expect(
      db.tx((q) =>
        resolveCustomerIdForIdentity(q, {
          provider: "google",
          sub: "google-sub-attacker",
          email: "meera.guest@example.com",
          emailVerified: true,
          name: "Attacker",
          phone: null,
          phoneVerified: false,
        }),
      ),
    ).rejects.toThrow(/different Google account/i);
  });

  it("matches artist applications via Google sub / verified email and prevents Google account takeover", async () => {
    const db = await getDb();
    const artistId = (
      await db.query<{ id: string }>(
        `INSERT INTO artists(slug, name, phone, email, status)
         VALUES ('google-artist', 'Google Artist', '+919000077777', 'studio.artist@example.com', 'active')
         RETURNING id`,
      )
    )[0].id;

    // First Google login matches by email
    expect(
      await matchArtistForIdentity(db, {
        provider: "google",
        sub: "g-sub-owner",
        email: "studio.artist@example.com",
        emailVerified: true,
        name: "Artist",
        phone: null,
        phoneVerified: false,
      }),
    ).toEqual({ artistId, reason: "email" });

    // Once bound to google_sub, different google_sub cannot take over
    await db.query(`UPDATE artists SET google_sub = 'g-sub-owner' WHERE id = $1`, [artistId]);
    expect(
      await matchArtistForIdentity(db, {
        provider: "google",
        sub: "g-sub-other",
        email: "studio.artist@example.com",
        emailVerified: true,
        name: "Other",
        phone: null,
        phoneVerified: false,
      }),
    ).toEqual({ artistId: null, reason: "bound_elsewhere" });

    // Verified email OTP login still matches the artist inbox cleanly
    expect(
      await matchArtistForIdentity(db, {
        provider: "email",
        sub: "",
        email: "studio.artist@example.com",
        emailVerified: true,
        name: null,
        phone: null,
        phoneVerified: false,
      }),
    ).toEqual({ artistId, reason: "email" });
  });

  it("resolves customer-linked artists after approval while rejecting unverified guests", async () => {
    const db = await getDb();
    const artistEmail = "post.approval@example.com";
    const artistId = (
      await db.query<{ id: string }>(
        `INSERT INTO artists(slug, name, phone, email, status)
         VALUES ('post-approval-artist', 'Post Approval', '+919000088888', $1, 'active')
         RETURNING id`,
        [artistEmail],
      )
    )[0].id;

    // Unverified guest checkout session (no email_verified_at, no google_sub) must NOT resolve the artist
    expect(
      await findArtistForCustomer(db, {
        email: artistEmail,
        google_sub: null,
        email_verified_at: null,
      }),
    ).toBeNull();

    // Verified email customer resolves the approved artist and provisions linked user_id
    const resolved = await findArtistForCustomer(db, {
      email: artistEmail,
      google_sub: null,
      email_verified_at: new Date().toISOString(),
    });
    expect(resolved?.id).toBe(artistId);
    expect(resolved?.status).toBe("active");
    expect(resolved?.user_id).toBeTruthy();
  });

  it("auto-signs up a brand-new Google user not yet in the database and logs them in on repeat sign-in", async () => {
    const db = await getDb();
    const email = "brandnew.google@example.com";
    const sub = "google-sub-brandnew-1";

    const before = await db.query(`SELECT id FROM customers WHERE lower(email) = $1 OR google_sub = $2`, [email, sub]);
    expect(before.length).toBe(0);

    // First Google sign-in creates (signs up) the customer row in the database
    const createdId = await db.tx((q) =>
      resolveCustomerIdForIdentity(q, {
        provider: "google",
        sub,
        email,
        emailVerified: true,
        name: "Priya Google",
        phone: null,
        phoneVerified: false,
        avatarUrl: "https://example.com/priya.jpg",
      }),
    );
    expect(createdId).toBeTruthy();

    const rows = await db.query<{ id: string; google_sub: string; email: string; name: string; email_verified_at: string | null }>(
      `SELECT id, google_sub, email, name, email_verified_at FROM customers WHERE id = $1`,
      [createdId],
    );
    expect(rows[0]).toMatchObject({
      id: createdId,
      google_sub: sub,
      email,
      name: "Priya Google",
    });
    expect(rows[0].email_verified_at).toBeTruthy();

    // Repeat Google sign-in resolves the same customer ID without duplicating
    const loggedInId = await db.tx((q) =>
      resolveCustomerIdForIdentity(q, {
        provider: "google",
        sub,
        email,
        emailVerified: true,
        name: "Priya Google",
        phone: null,
        phoneVerified: false,
      }),
    );
    expect(loggedInId).toBe(createdId);

    // Attempting password login on that Google-only account returns google_only error code
    await expect(verifyEmailPasswordLogin(db, { email, password: "SomePassword1" })).rejects.toMatchObject({
      code: "google_only",
    });
  });

  it("resolves live siteUrl from environment variables without falling back to localhost on Vercel", () => {
    const orig = {
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
      VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
      VERCEL_URL: process.env.VERCEL_URL,
    };
    try {
      process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "vaishora.vercel.app";
      process.env.VERCEL_URL = "vaishora-git-main.vercel.app";
      expect(siteUrl()).toBe("https://vaishora.vercel.app");

      process.env.NEXT_PUBLIC_SITE_URL = "https://custom.vaishora.in/";
      expect(siteUrl()).toBe("https://custom.vaishora.in");
    } finally {
      if (orig.NEXT_PUBLIC_SITE_URL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = orig.NEXT_PUBLIC_SITE_URL;
      if (orig.VERCEL_PROJECT_PRODUCTION_URL === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      else process.env.VERCEL_PROJECT_PRODUCTION_URL = orig.VERCEL_PROJECT_PRODUCTION_URL;
      if (orig.VERCEL_URL === undefined) delete process.env.VERCEL_URL;
      else process.env.VERCEL_URL = orig.VERCEL_URL;
    }
  });
});
