import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GUIDES, guideBySlug } from "@/lib/guides";
import { abs, BUSINESS_ID, faqSchema, SITE_NAME, WEBSITE_ID } from "@/server/seo";
import { JsonLd } from "@/components/site/JsonLd";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) return { title: "Guide not found", robots: { index: false } };
  const path = `/guides/${g.slug}`;
  return {
    title: g.metaTitle,
    description: g.description,
    alternates: { canonical: path },
    openGraph: { type: "article", title: g.title, description: g.description, url: path, siteName: SITE_NAME, publishedTime: g.published, modifiedTime: g.updated },
  };
}

const iso = (d: string) => `${d}T00:00:00+05:30`;
const human = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function GuidePage({ params }: Params) {
  const { slug } = await params;
  const g = guideBySlug(slug);
  if (!g) notFound();
  const path = `/guides/${g.slug}`;
  const others = GUIDES.filter((x) => x.slug !== g.slug).slice(0, 3);

  return (
    <article className="container-v max-w-3xl py-8 md:py-14">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            "@id": abs(`${path}#article`),
            headline: g.title,
            description: g.description,
            abstract: g.answer,
            url: abs(path),
            mainEntityOfPage: abs(path),
            datePublished: iso(g.published),
            dateModified: iso(g.updated),
            inLanguage: "en-IN",
            image: abs("/opengraph-image"),
            author: { "@id": abs(BUSINESS_ID) },
            publisher: { "@id": abs(BUSINESS_ID) },
            isPartOf: { "@id": abs(WEBSITE_ID) },
            articleSection: g.sections.map((s) => s.heading),
          },
          faqSchema(g.faqs),
        ]}
      />
      <Breadcrumbs className="mb-4" crumbs={[{ name: "Guides", path: "/guides" }, { name: g.title.split(":")[0], path }]} />
      <h1 className="text-[2.2rem] leading-tight md:text-5xl">{g.title}</h1>
      <p className="mt-3 text-xs text-muted">
        By the {SITE_NAME} team · Updated <time dateTime={g.updated}>{human(g.updated)}</time>
      </p>

      {/* Direct answer first: the passage search features and AI answers are most likely to quote. */}
      <div className="mt-6 rounded-[var(--radius-md)] border-l-4 border-gold bg-blush/45 p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-rose-deep">Quick answer</p>
        <p className="mt-2 text-[1.05rem] leading-relaxed text-plum-ink">{g.answer}</p>
      </div>

      <div className="mt-8 space-y-8">
        {g.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="text-[1.7rem] md:text-3xl">{s.heading}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-3 leading-7 text-plum-ink/90">
                {p}
              </p>
            ))}
            {s.bullets && (
              <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-7 text-plum-ink/90">
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <section className="mt-10 card p-6 space-y-4" aria-labelledby="guide-faq">
        <h2 id="guide-faq" className="text-2xl text-plum">Frequently asked questions</h2>
        <dl className="space-y-4">
          {g.faqs.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold text-plum-ink">{f.q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav aria-label="Related" className="mt-10">
        <h2 className="text-2xl">Related</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {g.related.map((r) => (
            <li key={r.href}>
              <Link href={r.href} className="btn btn-secondary btn-sm">
                {r.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 border-t hairline pt-6">
        <h2 className="text-xl">More mehendi guides</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={`/guides/${o.slug}`} className="link">
                {o.title}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/designs" className="btn btn-primary mt-6">
          Browse designs and book
        </Link>
      </div>
    </article>
  );
}
