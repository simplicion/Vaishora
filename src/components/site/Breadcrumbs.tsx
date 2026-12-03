import Link from "next/link";
import { JsonLd } from "@/components/site/JsonLd";
import { breadcrumbSchema, type Crumb } from "@/server/seo";

/**
 * Visible breadcrumb trail plus matching BreadcrumbList structured data, so the hierarchy Google
 * shows in results (Home › Designs › Arabic › …) is the same one people see and can click.
 */
export function Breadcrumbs({ crumbs, className = "" }: { crumbs: Crumb[]; className?: string }) {
  const all = [{ name: "Home", path: "/" }, ...crumbs];
  return (
    <>
      <JsonLd data={breadcrumbSchema(crumbs)} />
      <nav aria-label="Breadcrumb" className={`text-sm ${className}`}>
        <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-muted">
          {all.map((c, i) => {
            const last = i === all.length - 1;
            return (
              <li key={c.path} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <span aria-hidden>›</span>}
                {last ? (
                  <span aria-current="page" className="truncate text-plum-ink">
                    {c.name}
                  </span>
                ) : (
                  <Link href={c.path} className="link tap-link">
                    {c.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
