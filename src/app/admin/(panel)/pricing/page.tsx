import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/server/auth";
import { getDb } from "@/server/db";
import {
  listCategories,
  listCategoryBundleRules,
  listCategoryPlacementRates,
  listPlacementTypes,
  listPricingRules,
} from "@/server/catalog";
import { getSettings } from "@/server/settings";
import { ActionForm } from "@/components/admin/ActionForm";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  deleteBundleRuleAction,
  saveBundleRuleAction,
  saveCategoryRatesBatchAction,
  saveCouponAction,
  saveRuleAction,
  saveSettingsAction,
  syncLocalitiesAction,
} from "../../actions";
import { formatPaise } from "@/lib/money";
import { AdaptiveSkeleton } from "@/components/admin/AdaptiveSkeleton";

export const metadata = { title: "Pricing & settings" };

const GROUP_LABEL: Record<string, string> = { hands: "Hands", side: "Side", coverage: "Coverage", addon: "Add-ons", people: "Additional people" };

async function Content() {
  await connection();
  await requireRole(["admin"]);
  const db = await getDb();
  const [categories, placementTypes, rates, bundles, rules, s, coupons] = await Promise.all([
    listCategories(),
    listPlacementTypes(),
    listCategoryPlacementRates({ includeInactive: true }),
    listCategoryBundleRules({ includeInactive: true }),
    listPricingRules({ includeInactive: true }),
    getSettings(),
    db.query<{ code: string; kind: string; value: number; min_order_paise: number; max_discount_paise: number | null; ends_at: string | null; usage_limit: number | null; used_count: number; active: boolean }>(`SELECT * FROM coupons ORDER BY created_at DESC`),
  ]);

  const rateKey = (cat: string, code: string) => `${cat}:${code}`;
  const rateMap = new Map(rates.map((r) => [rateKey(r.category_slug, r.placement_code), r]));

  return (
    <div className="mt-6 space-y-10">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl">Placement pricing matrix</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted">
              Standardized prices and durations across all 6 categories. Changes update all live design starting prices, artist rate previews, and booking quotes immediately.
            </p>
          </div>
          <p className="rounded-full bg-blush px-3 py-1 text-xs font-semibold text-plum">
            Commission: {(s.platform_margin_bp / 100).toFixed(0)}% · Online advance: {s.advance_percent}%
          </p>
        </div>

        <div className="mt-4 space-y-6">
          {categories.map((cat) => {
            const isBridal = cat.slug === "bridal";
            const relevantPlacements = placementTypes.filter((p) =>
              isBridal ? p.tier_group === "bridal_package" || p.code === "half_leg" : p.tier_group !== "bridal_package",
            );
            const otherPlacements = placementTypes.filter((p) => !relevantPlacements.some((rp) => rp.code === p.code));
            const catBundles = bundles.filter((b) => b.category_slug === cat.slug);

            return (
              <div key={cat.slug} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b hairline pb-3">
                  <div>
                    <h3 className="font-display text-2xl text-plum">{cat.name}</h3>
                    <p className="text-xs text-muted">{cat.description}</p>
                  </div>
                  <span className="text-xs font-mono text-muted">{cat.slug}</span>
                </div>

                <ActionForm
                  action={saveCategoryRatesBatchAction}
                  submitLabel={`Save ${cat.name} rates`}
                  resetOnSuccess={false}
                  className="mt-4"
                >
                  <input type="hidden" name="category_slug" value={cat.slug} />
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="border-b hairline text-xs uppercase tracking-wider text-muted">
                          <th className="py-2 pr-3">Applying region</th>
                          <th className="py-2 pr-3 w-28">Price (₹)</th>
                          <th className="py-2 pr-3 w-36">Billing unit</th>
                          <th className="py-2 text-center w-20">Offered</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)]">
                        {relevantPlacements.map((p) => {
                          const existing = rateMap.get(rateKey(cat.slug, p.code));
                          const priceRupees = existing ? Math.round(existing.price_paise / 100) : 100;
                          const unitMode = existing?.unit_mode ?? p.default_unit_mode;
                          const active = existing ? existing.active : false;
                          return (
                            <tr key={p.code}>
                              <td className="py-2 pr-3">
                                <input type="hidden" name="placement_code" value={p.code} />
                                <p className="font-medium text-plum-ink">{p.label}</p>
                              </td>
                              <td className="py-2 pr-3">
                                <input
                                  name={`price_${p.code}`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  defaultValue={priceRupees}
                                  className="input h-9 px-2 text-sm"
                                  aria-label={`${cat.name} ${p.label} price in rupees`}
                                />
                              </td>
                              <td className="py-2 pr-3">
                                <CustomSelect
                                  name={`unit_${p.code}`}
                                  size="sm"
                                  menuMinWidth={160}
                                  defaultValue={unitMode}
                                  ariaLabel={`${cat.name} ${p.label} billing unit`}
                                  options={[
                                    { value: "per_side", label: "Per side (1–2)" },
                                    { value: "pair_package", label: "Full package" },
                                  ]}
                                />
                              </td>
                              <td className="py-2 text-center">
                                <input
                                  type="checkbox"
                                  name={`active_${p.code}`}
                                  defaultChecked={active}
                                  className="h-4 w-4 accent-plum"
                                  aria-label={`Offer ${p.label} for ${cat.name}`}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {otherPlacements.length > 0 && (
                    <details className="mt-3 text-xs">
                      <summary className="cursor-pointer font-medium text-muted hover:text-plum">
                        Additional applying regions ({otherPlacements.length})
                      </summary>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left text-sm">
                          <tbody className="divide-y divide-[var(--line)]">
                            {otherPlacements.map((p) => {
                              const existing = rateMap.get(rateKey(cat.slug, p.code));
                              const priceRupees = existing ? Math.round(existing.price_paise / 100) : 250;
                              const unitMode = existing?.unit_mode ?? p.default_unit_mode;
                              const active = existing ? existing.active : false;
                              return (
                                <tr key={p.code}>
                                  <td className="py-2 pr-3">
                                    <input type="hidden" name="placement_code" value={p.code} />
                                    <span className="text-muted">{p.label}</span>
                                  </td>
                                  <td className="py-2 pr-3 w-28">
                                    <input name={`price_${p.code}`} type="number" min={0} step={1} defaultValue={priceRupees} className="input h-9 px-2 text-sm" />
                                  </td>
                                  <td className="py-2 pr-3 w-36">
                                    <CustomSelect
                                      name={`unit_${p.code}`}
                                      size="sm"
                                      menuMinWidth={160}
                                      defaultValue={unitMode}
                                      ariaLabel={`${cat.name} ${p.label} billing unit`}
                                      options={[
                                        { value: "per_side", label: "Per side (1–2)" },
                                        { value: "pair_package", label: "Full package" },
                                      ]}
                                    />
                                  </td>
                                  <td className="py-2 text-center w-20">
                                    <input type="checkbox" name={`active_${p.code}`} defaultChecked={active} className="h-4 w-4 accent-plum" />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}
                </ActionForm>

                {catBundles.length > 0 && (
                  <div className="mt-5 border-t hairline pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Combined package rules</p>
                    <div className="mt-2 space-y-3">
                      {catBundles.map((b) => (
                        <div key={b.id} className="rounded-[var(--radius-sm)] border hairline bg-ivory/60 p-3">
                          <ActionForm action={saveBundleRuleAction} submitLabel="Update package" resetOnSuccess={false} className="grid gap-2 sm:grid-cols-4">
                            <input type="hidden" name="id" value={b.id} />
                            <input type="hidden" name="category_slug" value={b.category_slug} />
                            {b.required_placements.map((rp) => (
                              <input key={rp} type="hidden" name="required_placements" value={rp} />
                            ))}
                            <label className="field sm:col-span-2">
                              <span className="label">Package name</span>
                              <input name="label" defaultValue={b.label} required className="input h-9 text-sm" />
                            </label>
                            <label className="field">
                              <span className="label">Package price (₹)</span>
                              <input name="bundle_price" type="number" min={0} step={1} defaultValue={b.bundle_price_paise / 100} required className="input h-9 text-sm" />
                            </label>
                            <label className="flex items-center gap-2 text-xs sm:col-span-3">
                              <input type="checkbox" name="active" defaultChecked={b.active} className="accent-plum" />
                              Applies automatically when customer picks: {b.required_placements.join(" + ")}
                            </label>
                          </ActionForm>
                          <ActionForm action={deleteBundleRuleAction} submitLabel="Remove package" danger confirm="Tap again to delete package" className="mt-1 [&>div]:mt-1">
                            <input type="hidden" name="id" value={b.id} />
                          </ActionForm>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <details className="mt-4 card border-dashed p-4">
          <summary className="cursor-pointer text-sm font-semibold text-plum">+ Add combined package rule (optional)</summary>
          <ActionForm action={saveBundleRuleAction} submitLabel="Create package" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="field">
              <span className="label">Category</span>
              <CustomSelect
                name="category_slug"
                ariaLabel="Category"
                defaultValue={categories[0]?.slug ?? "bridal"}
                options={categories.map((c) => ({ value: c.slug, label: c.name }))}
              />
            </div>
            <label className="field lg:col-span-2">
              <span className="label">Package label</span>
              <input name="label" placeholder="e.g. Full Hands & Feet Combo" required className="input" />
            </label>
            <label className="field">
              <span className="label">Combined price (₹)</span>
              <input name="bundle_price" type="number" min={0} step={1} required className="input" />
            </label>
            <fieldset className="sm:col-span-2 lg:col-span-3">
              <legend className="label mb-1">Required placements (select at least 2)</legend>
              <div className="flex flex-wrap gap-3 text-xs">
                {placementTypes.map((p) => (
                  <label key={p.code} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" name="required_placements" value={p.code} className="accent-plum" />
                    <span>{p.short_label || p.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked className="accent-plum" /> Active
            </label>
          </ActionForm>
        </details>
      </section>

      <section>
        <h2 className="text-2xl">Business settings, commission &amp; advance</h2>
        <p className="mt-1 text-sm text-muted">
          With {s.advance_percent}% advance &amp; {(s.platform_margin_bp / 100).toFixed(0)}% commission: customers pay {s.advance_percent}% online (Vaishora keeps {(s.platform_margin_bp / 100).toFixed(0)}%, {Math.max(0, s.advance_percent - s.platform_margin_bp / 100).toFixed(0)}% goes to artist wallet) and {100 - s.advance_percent}% offline to the artist.
        </p>
        <ActionForm action={saveSettingsAction} submitLabel="Save settings" resetOnSuccess={false} className="mt-3 card p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="gst_enabled" defaultChecked={s.gst_enabled} /> Charge GST (enable only after confirming registration and rate with your CA)</label>
            <label className="field"><span className="label">GST rate (%)</span><input name="gst_rate" type="number" inputMode="decimal" step="0.01" min={0} max={28} defaultValue={s.gst_rate_bp / 100} className="input" /></label>
            <label className="field"><span className="label">Platform commission (%)</span><input name="margin_percent" type="number" inputMode="decimal" step="0.01" min={0} max={60} defaultValue={s.platform_margin_bp / 100} className="input" /></label>
            <label className="field"><span className="label">Customer advance (% of total)</span><input name="advance_percent" type="number" inputMode="numeric" min={1} max={100} defaultValue={s.advance_percent} className="input" /></label>
            <label className="field"><span className="label">Booking fee (₹)</span><input name="platform_fee" type="number" inputMode="numeric" min={0} defaultValue={s.platform_fee_paise / 100} className="input" /></label>
            <label className="field"><span className="label">Travel/prep buffer (min)</span><input name="buffer_minutes" type="number" inputMode="numeric" min={0} max={240} defaultValue={s.buffer_minutes} className="input" /></label>
            <label className="field"><span className="label">Minimum notice (hours)</span><input name="lead_time_hours" type="number" inputMode="numeric" min={0} max={168} defaultValue={s.lead_time_hours} className="input" /></label>
            <label className="field"><span className="label">Slot interval (min)</span><input name="slot_interval_minutes" type="number" inputMode="numeric" min={15} max={120} defaultValue={s.slot_interval_minutes} className="input" /></label>
            <label className="field"><span className="label">Unpaid hold (min)</span><input name="hold_minutes" type="number" inputMode="numeric" min={5} max={60} defaultValue={s.hold_minutes} className="input" /></label>
            <label className="field"><span className="label">Booking window (days)</span><input name="booking_window_days" type="number" inputMode="numeric" min={1} max={365} defaultValue={s.booking_window_days} className="input" /></label>
            <label className="field"><span className="label">First start hour (IST)</span><input name="service_start_hour" type="number" inputMode="numeric" min={0} max={23} defaultValue={s.service_start_minute / 60} className="input" /></label>
            <label className="field"><span className="label">Last end hour (IST)</span><input name="service_end_hour" type="number" inputMode="numeric" min={1} max={24} defaultValue={s.service_end_minute / 60} className="input" /></label>
            <label className="field"><span className="label">Full refund if cancelled ≥ (hours)</span><input name="full_refund_hours" type="number" inputMode="numeric" min={0} defaultValue={s.cancellation.full_refund_hours} className="input" /></label>
            <label className="field"><span className="label">Partial refund if cancelled ≥ (hours)</span><input name="partial_refund_hours" type="number" inputMode="numeric" min={0} defaultValue={s.cancellation.partial_refund_hours} className="input" /></label>
            <label className="field"><span className="label">Partial refund (%)</span><input name="partial_refund_percent" type="number" inputMode="numeric" min={0} max={100} defaultValue={s.cancellation.partial_refund_percent} className="input" /></label>
            <label className="field"><span className="label">Support phone</span><input name="support_phone" type="tel" inputMode="tel" defaultValue={s.support.phone} className="input" /></label>
            <label className="field"><span className="label">Support WhatsApp (digits)</span><input name="support_whatsapp" inputMode="tel" defaultValue={s.support.whatsapp} className="input" /></label>
            <label className="field"><span className="label">Support email</span><input name="support_email" inputMode="email" autoCapitalize="none" defaultValue={s.support.email} className="input" /></label>
            <label className="field"><span className="label">Support hours</span><input name="support_hours" defaultValue={s.support.hours} className="input" /></label>
            <label className="field sm:col-span-2">
              <span className="label">Meta Pixel IDs (comma or space separated)</span>
              <input name="meta_pixel_ids" defaultValue={s.meta.pixel_ids.join(", ")} placeholder="e.g. 123456789012345" className="input" />
            </label>
            <label className="field sm:col-span-2">
              <span className="label">Meta Conversions API token (optional, server-only)</span>
              <input name="meta_capi_token" type="password" autoComplete="off" defaultValue={s.meta.capi_access_token} placeholder="EAA..." className="input" />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="allow_demo_artists" defaultChecked={s.allow_demo_artists} /> Show demo artists to customers (development only — keep off in production)</label>
          </div>
        </ActionForm>
      </section>

      <section>
        <h2 className="text-2xl">Discount codes</h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {coupons.map((c) => (
            <div key={c.code} className="card p-4 text-sm">
              <p className="font-semibold">{c.code} — {c.kind === "percent" ? `${c.value}%` : formatPaise(c.value)} {c.active ? "" : "(inactive)"}</p>
              <p className="text-muted">Used {c.used_count}{c.usage_limit ? ` of ${c.usage_limit}` : ""} · min order {formatPaise(c.min_order_paise)}{c.max_discount_paise ? ` · max ${formatPaise(c.max_discount_paise)}` : ""}</p>
            </div>
          ))}
          <div className="card border-dashed p-4">
            <p className="text-sm font-semibold">Create or update a code</p>
            <ActionForm action={saveCouponAction} submitLabel="Save code" className="mt-2 grid gap-2 sm:grid-cols-2">
              <input name="code" placeholder="CODE" aria-label="Code" autoCapitalize="characters" autoComplete="off" spellCheck={false} required className="input uppercase" />
              <CustomSelect
                name="kind"
                ariaLabel="Discount type"
                defaultValue="percent"
                options={[
                  { value: "percent", label: "Percent off" },
                  { value: "flat", label: "Flat ₹ off" },
                ]}
              />
              <input name="value" type="number" inputMode="numeric" min={1} placeholder="Value (% or ₹)" aria-label="Value" required className="input" />
              <input name="min_order" type="number" inputMode="numeric" min={0} placeholder="Minimum order ₹" aria-label="Minimum order" className="input" />
              <input name="max_discount" type="number" inputMode="numeric" min={0} placeholder="Max discount ₹ (optional)" aria-label="Maximum discount" className="input" />
              <input name="usage_limit" type="number" inputMode="numeric" min={1} placeholder="Usage limit (optional)" aria-label="Usage limit" className="input" />
              <label className="field"><span className="label">Valid until (optional)</span><input name="ends_at" type="date" className="input" /></label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked /> Active</label>
            </ActionForm>
          </div>
        </div>
      </section>

      <details className="card p-4 sm:p-5">
        <summary className="cursor-pointer font-display text-xl text-plum">Legacy multiplier rules (pre-matrix fallback)</summary>
        <p className="mt-1 text-sm text-muted">
          Only applied to older pre-matrix designs that do not have active category placement rates.
        </p>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {rules.map((r) => (
            <div key={r.code} className="card p-4">
              <p className="text-xs font-semibold text-rose-deep">{GROUP_LABEL[r.group_code]} · {r.code}</p>
              <ActionForm action={saveRuleAction} submitLabel="Save" resetOnSuccess={false} className="mt-2 grid gap-2 sm:grid-cols-2">
                <input type="hidden" name="code" value={r.code} />
                <label className="field"><span className="label">Label</span><input name="label" defaultValue={r.label} className="input" /></label>
                <label className="field"><span className="label">Description</span><input name="description" defaultValue={r.description} className="input" /></label>
                <label className="field"><span className="label">Price multiplier</span><input name="price_multiplier" type="number" inputMode="decimal" step="0.01" min={0} defaultValue={r.price_multiplier} className="input" /></label>
                <label className="field"><span className="label">Flat amount (₹)</span><input name="flat" type="number" inputMode="numeric" min={0} step={1} defaultValue={r.flat_paise / 100} className="input" /></label>
                <label className="field"><span className="label">Duration multiplier</span><input name="duration_multiplier" type="number" inputMode="decimal" step="0.01" min={0} defaultValue={r.duration_multiplier} className="input" /></label>
                <label className="field"><span className="label">Extra minutes</span><input name="flat_minutes" type="number" inputMode="numeric" min={0} defaultValue={r.flat_minutes} className="input" /></label>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={r.active} /> Offered</label>
              </ActionForm>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

export default function PricingPage() {
  return (
    <>
      <h1 className="text-[2.25rem] sm:text-4xl">Pricing &amp; settings</h1>
      <Suspense fallback={<AdaptiveSkeleton />}>
        <Content />
        <Localities />
      </Suspense>
    </>
  );
}

/** Service localities and their Google Maps coordinates (used to match customer addresses). */
async function Localities() {
  await connection();
  const db = await getDb();
  const [c] = await db.query<{ total: number; located: number; google: number }>(
    `SELECT count(*)::int AS total, count(lat)::int AS located, count(*) FILTER (WHERE source = 'google')::int AS google FROM localities WHERE active`,
  );
  return (
    <section className="card mt-10 p-4 sm:p-5">
      <h2 className="text-2xl">Localities</h2>
      <p className="mt-1 text-sm text-muted">
        {c.total} active localities · {c.located} located on Google Maps · {c.google} added from real Google Maps areas (by artists or customer addresses). Customer addresses are matched to the
        nearest locality artists serve.
      </p>
      <ActionForm action={syncLocalitiesAction} submitLabel="Sync with Google Maps" pendingLabel="Locating…">
        <></>
      </ActionForm>
    </section>
  );
}
