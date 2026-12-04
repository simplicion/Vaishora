import { z } from "zod";
import { getDb } from "@/server/db";
import { currentCustomer } from "@/server/customer-auth";
import { startArtistSession } from "@/server/artist-auth";
import { fail, handleError, limit, ok, readJson } from "@/server/http";
import { phoneSchema } from "@/lib/schemas";
import { notifyTeam, queueEmail } from "@/server/email";
import { uniqueArtistSlug } from "@/server/artist-portal";
import { sendMetaCapiEvent } from "@/server/meta-capi";

// "Become an artist" form for signed-in users. Upgrades/adds an artist profile in 'pending' status
// using the signed-in user's name and verified email while preserving their normal user profile.
const schema = z.object({
  phone: phoneSchema,
  localities: z.string().trim().max(300).optional().default(""),
  experience_years: z.coerce.number().int("Enter whole years").min(0).max(60),
  languages: z.string().trim().max(120).optional().default(""),
  consent: z.literal(true, { error: "Please confirm the details are yours and accurate" }),
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  const limited = limit(req, "apply", 8, 10 * 60_000);
  if (limited) return limited;
  try {
    const db = await getDb();
    const me = await currentCustomer(db);
    if (!me) {
      return fail(
        "Please sign up or sign in as a user first before applying as an artist.",
        401,
        { redirect: "/account?next=/become-an-artist" },
      );
    }

    const authRow = (
      await db.query<{ google_sub: string | null; email_verified_at: string | null; password_hash: string | null }>(
        `SELECT google_sub, email_verified_at, password_hash FROM customers WHERE id = $1`,
        [me.id],
      )
    )[0];

    if (!authRow || (!authRow.google_sub && !authRow.email_verified_at && !authRow.password_hash)) {
      return fail(
        "Please sign up or sign in with Google or email first before applying as an artist.",
        401,
        { redirect: "/account?next=/become-an-artist" },
      );
    }

    const emailLower = me.email?.trim().toLowerCase() ?? "";
    if (!emailLower) {
      return fail(
        "Please add an email address in your profile before applying as an artist.",
        400,
        { redirect: "/account/profile" },
      );
    }

    const raw = (await readJson(req)) as Record<string, unknown>;
    if (raw?.website) return fail("Request rejected", 400);
    const b = schema.parse({
      ...raw,
      consent: raw?.consent === true || raw?.consent === "on" || raw?.consent === "true",
    });

    const applicantName = me.name.trim() || emailLower.split("@")[0] || "Artist";

    const existing = (await db.query<{ id: string; status: string }>(`SELECT id, status FROM artists WHERE LOWER(TRIM(email)) = $1`, [emailLower]))[0];
    // A rejected applicant may apply again: the same account goes back for verification with the new details.
    const reapply = existing?.status === "rejected";
    if (existing && !reapply) {
      const msg =
        existing.status === "active"
          ? "Your artist role is already active. Open the artist portal from your account or menu."
          : "You have already submitted an artist application. Open your artist portal to view verification status.";
      return fail(msg, 409, { redirect: "/artist-portal" });
    }

    // Check unique phone number across all artists
    const phoneExisting = (await db.query<{ id: string }>(`SELECT id FROM artists WHERE phone = $1`, [b.phone]))[0];
    if (phoneExisting && (!reapply || phoneExisting.id !== existing?.id)) {
      return fail("This mobile number is already registered to another artist account. Each artist must have a unique phone number.", 409, { field: "phone" });
    }

    const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@vaishora.local").toLowerCase();
    if (emailLower === adminEmail) {
      return fail("This email is used by the system administrator account. Please sign in with another email.", 409);
    }

    const artistId = await db.tx(async (q) => {
      await q.query(
        `UPDATE customers SET phone = CASE WHEN COALESCE(phone, '') = '' THEN $2 ELSE phone END, updated_at = now() WHERE id = $1`,
        [me.id, b.phone],
      );

      if (reapply) {
        await q.query(
          `UPDATE artists SET name=$2, phone=$3, instagram=NULL, portfolio_url=NULL, experience_years=$4, experience_text='', areas_text=$5, languages=$6,
             application_note='', google_sub=COALESCE(google_sub, $7), email_verified_at=COALESCE(email_verified_at, now()),
             applied_at=now(), status='pending', rejection_reason=NULL, updated_at=now() WHERE id=$1`,
          [existing!.id, applicantName, b.phone, b.experience_years, b.localities, b.languages, authRow.google_sub],
        );
        return existing!.id;
      }
      const slug = await uniqueArtistSlug(q, applicantName);
      const r = await q.query<{ id: string }>(
        `INSERT INTO artists(slug, name, phone, email, google_sub, email_verified_at, experience_years, experience_text, areas_text, languages,
           application_note, applied_at, status)
         VALUES ($1,$2,$3,$4,$5,now(),$6,'',$7,$8,'',now(),'pending') RETURNING id`,
        [slug, applicantName, b.phone, emailLower, authRow.google_sub, b.experience_years, b.localities, b.languages],
      );
      return r[0].id;
    });

    await startArtistSession(artistId, {
      googleSub: authRow.google_sub,
      emailVerified: true,
    });

    queueEmail({
      to: emailLower,
      template: "artist_application_received",
      artistId,
      subject: "We received your VAISHORA artist application",
      heading: `Thank you, ${applicantName.split(" ")[0]}`,
      paragraphs: [
        "Your application to join VAISHORA as a mehendi artist has been received and is now under verification.",
        "Our team reviews your details, usually within 2–3 working days. We will email you as soon as your artist role is approved.",
        "Your regular VAISHORA profile remains unchanged, and you can open the Artist portal from your account or menu at any time to check your status.",
      ],
      cta: { label: "Open artist portal", path: "/artist-portal" },
    });
    notifyTeam({
      template: "artist_application",
      artistId,
      subject: `${reapply ? "Re-application" : "New artist application"}: ${applicantName}`,
      heading: "New artist application",
      paragraphs: [`${applicantName} (${emailLower}, ${b.phone}) applied to join as an artist.`, `Experience: ${b.experience_years} years.${b.localities ? ` Areas: ${b.localities}.` : ""}`],
      path: "/admin/verification?tab=artists",
    });

    void sendMetaCapiEvent(
      {
        eventName: "Lead",
        eventId: `lead_${artistId}`,
        contentName: "Artist application",
        userData: { email: emailLower, phone: b.phone, firstName: applicantName },
      },
      db,
    ).catch(() => {});

    return ok({ received: true, redirect: "/account?applied=1" }, { status: 201 });
  } catch (e) {
    const pg = e as { code?: string };
    if (pg?.code === "23505") return fail("You have already applied with this email or phone.", 409, { redirect: "/artist-portal" });
    return handleError(e);
  }
}
