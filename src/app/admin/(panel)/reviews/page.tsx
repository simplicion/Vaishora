import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/server/db";
import { currentUser } from "@/server/auth";
import { ActionForm } from "@/components/admin/ActionForm";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { addExternalReviewAction, moderateReviewAction } from "../../actions";
import { formatIstDate } from "@/lib/time";
import { AdaptiveSkeleton } from "@/components/admin/AdaptiveSkeleton";

export const metadata = { title: "Reviews" };

async function Content() {
  await connection();
  const db = await getDb();
  const user = await currentUser();
  const rows = await db.query<{
    id: string; rating: number; body: string; status: string; source: string; source_url: string | null; evidence_note: string | null;
    name: string | null; code: string | null; created_at: string;
  }>(
    `SELECT r.id, r.rating, r.body, r.status, r.source, r.source_url, r.evidence_note,
            COALESCE(c.name, r.reviewer_name) AS name, b.code, r.created_at
     FROM reviews r LEFT JOIN customers c ON c.id = r.customer_id LEFT JOIN bookings b ON b.id = r.booking_id
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 200`,
  );
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-3">
        {rows.map((r) => (
          <article key={r.id} className="card p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 font-semibold">
                <span className="inline-flex items-center gap-0.5 text-gold">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <svg
                      key={s}
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      stroke="none"
                      className={s <= r.rating ? "text-gold" : "text-muted/30"}
                      aria-hidden
                    >
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  ))}
                </span>
                <span className="ml-1 text-muted">·</span>
                <span>{r.name ?? "—"}</span>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "published" ? "bg-success/10 text-success" : r.status === "pending" ? "bg-gold/20" : "bg-blush text-muted"}`}>{r.status}</span>
            </div>
            <p className="mt-1 text-xs text-muted">
              {r.source === "booking" ? `Booking ${r.code}` : r.source} · {formatIstDate(r.created_at)}
              {r.source_url && (
                <>
                  {" · "}
                  <a className="link" href={r.source_url} target="_blank" rel="noopener nofollow">original</a>
                </>
              )}
              {r.evidence_note && ` · ${r.evidence_note}`}
            </p>
            <p className="mt-2 whitespace-pre-wrap">{r.body}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {r.status !== "published" && (
                <ActionForm action={moderateReviewAction} submitLabel="Publish">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="published" />
                </ActionForm>
              )}
              {r.status !== "hidden" && (
                <ActionForm action={moderateReviewAction} submitLabel="Hide" danger>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="hidden" />
                </ActionForm>
              )}
            </div>
          </article>
        ))}
        {!rows.length && <p className="card p-8 text-center text-muted">No reviews yet. Customers can review completed bookings from their booking page.</p>}
      </div>
      {user?.role === "admin" && (
        <section className="card h-fit p-5">
          <h2 className="font-sans text-base font-semibold">Add a review received elsewhere</h2>
          <p className="mt-1 text-xs text-muted">Only genuine reviews you actually received (Google, WhatsApp, Instagram…). Paste the text exactly; keep the evidence. Inventing or editing reviews is misleading advertising.</p>
          <ActionForm action={addExternalReviewAction} submitLabel="Add review" className="mt-3 space-y-2">
            <input name="reviewer_name" className="input" placeholder="Reviewer name (as on the original)" required />
            <CustomSelect
              name="rating"
              defaultValue="5"
              ariaLabel="Rating"
              options={[5, 4, 3, 2, 1].map((n) => ({
                value: String(n),
                label: `${n} star${n > 1 ? "s" : ""}`,
              }))}
            />
            <textarea name="body" className="input min-h-28" placeholder="Review text, exactly as written" required />
            <CustomSelect
              name="source"
              defaultValue="google"
              ariaLabel="Review source"
              options={[
                { value: "google", label: "Google" },
                { value: "whatsapp", label: "WhatsApp" },
                { value: "instagram", label: "Instagram" },
                { value: "facebook", label: "Facebook" },
                { value: "other", label: "Other" },
              ]}
            />
            <input name="source_url" className="input" placeholder="Link to the original review (if public)" />
            <input name="evidence_note" className="input" placeholder="Where the evidence is kept (e.g. WhatsApp screenshot in Drive)" />
            <label className="field"><span className="label">Date of review</span><input name="reviewed_on" type="date" className="input" /></label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="consent" className="mt-1" /> This review is genuine, unedited, and we may display it.</label>
          </ActionForm>
        </section>
      )}
    </div>
  );
}

export default function ReviewsAdminPage() {
  return (
    <>
      <h1 className="text-4xl">Reviews</h1>
      <Suspense fallback={<AdaptiveSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
