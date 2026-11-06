import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { SectionUnavailable } from "@/components/site/EmptyState";
import { longDate } from "@/lib/dates";
import { STATUS_LABEL } from "@/lib/labels";
import { getWorkBySlug, getWorks } from "@/lib/content";
import { formatPaise } from "@/lib/money";
import { isOverspent, shareBarWidth, shareCaption, spendLine } from "@/lib/project-spend";

/**
 * Only the addresses that exist at build time are pre-rendered. `dynamicParams`
 * stays on — a work recorded next month has no static page yet, and turning it
 * off would 404 every work added after the last deploy.
 */
export async function generateStaticParams() {
  const works = await getWorks();
  return works.state === "ready" ? works.items.map((project) => ({ slug: project.slug })) : [];
}

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await getWorkBySlug(slug);
  // A work that could not be read is not a work that does not exist, and the tab
  // is read before the page is: §9's rule holds there too.
  if (result.state === "missing") return { title: "Work not found" };
  if (result.state !== "ready") return { title: "Work temporarily unavailable" };
  return { title: result.project.title, description: result.project.description };
}

export default async function WorkDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getWorkBySlug(slug);

  if (result.state === "missing") notFound();
  if (result.state === "unavailable") {
    return (
      <div className="container-page max-w-3xl py-10">
        <h1 className="text-3xl leading-tight">This work</h1>
        <div className="mt-6">
          <SectionUnavailable what="This work" many={false} />
        </div>
      </div>
    );
  }

  const { project, updates } = result;
  // The bar stops at the edge of the sanctioned amount; the caption under it
  // prints the real share, so an overspend is drawn inside its track but is not
  // hidden. No share is drawn at all when the ledger could not be read.
  const share = shareBarWidth(project.budgetSharePct);

  return (
    <article className="container-page max-w-3xl py-10">
      {/* Gazette header: status badge + location */}
      <header className="mb-8 border-b border-outline-variant pb-6 flex flex-wrap items-start justify-between gap-4">
        <Badge tone={project.status === "deferred" ? "red" : "green"}>
          {STATUS_LABEL[project.status]}
        </Badge>
        {project.location ? (
          <span className="rounded-editorial bg-surface-container px-space-sm py-1 font-label-caps text-label-caps uppercase tracking-wider text-muted">
            {project.location}
          </span>
        ) : null}
      </header>

      <h1 className="mb-6 text-3xl leading-tight sm:text-[38px]">{project.title}</h1>
      <p className="mb-8 text-[15px] leading-7 text-on-surface-variant">{project.description}</p>

      {project.startDate || project.targetDate || project.completedDate || project.beneficiaries > 0 ? (
        <dl className="mb-8 grid gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-space-md sm:grid-cols-3 text-sm">
          {project.startDate ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Started
              </dt>
              <dd className="font-medium text-ink">{longDate(project.startDate)}</dd>
            </div>
          ) : null}
          {project.targetDate ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Target date
              </dt>
              <dd className="font-medium text-ink">{longDate(project.targetDate)}</dd>
            </div>
          ) : null}
          {project.completedDate ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Completed
              </dt>
              <dd className="font-medium text-ink">{longDate(project.completedDate)}</dd>
            </div>
          ) : null}
          {project.beneficiaries > 0 ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Beneficiaries
              </dt>
              <dd className="font-medium text-ink">{project.beneficiaries}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      <div className="mt-8">
        {project.percentComplete === null ? (
          <p className="rounded-[12px] border border-dashed border-line bg-paper-alt p-5 text-sm text-ink-muted">
            No progress report has been published yet. The office-bearers add a dated report when the
            work is visited.
          </p>
        ) : (
          <>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-muted">
                Reported by the branch
                {project.reportedOn ? ` on ${longDate(project.reportedOn)}` : ""}
              </span>
              <span className="font-semibold text-green-900 tabular-nums">
                {project.percentComplete}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={project.percentComplete}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${project.title} progress`}
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-green-100"
            >
              <div
                className="h-full rounded-full bg-green-700"
                style={{ width: `${project.percentComplete}%` }}
              />
            </div>
          </>
        )}
      </div>

      <table className="mt-8 w-full border-collapse text-sm">
        <caption className="sr-only">Money involved in this work</caption>
        <tbody>
          <tr className="border-b border-line">
            <th scope="row" className="py-3 pr-4 text-left font-normal text-ink-muted">
              Sanctioned amount
            </th>
            <td className="py-3 text-right font-medium tabular-nums">
              {project.sanctionedPaise > 0 ? formatPaise(project.sanctionedPaise) : "Not published"}
            </td>
          </tr>
          <tr className="border-b border-line">
            <th scope="row" className="py-3 pr-4 text-left font-normal text-ink-muted">
              Spent to date
            </th>
            <td
              className={`py-3 text-right tabular-nums ${
                project.spentPaise === null
                  ? "text-xs text-ink-muted"
                  : isOverspent(project.budgetSharePct)
                    ? "font-medium text-red-700"
                    : "font-medium"
              }`}
            >
              {spendLine(project.spentPaise, project.sanctionedPaise)}
            </td>
          </tr>
        </tbody>
      </table>

      {share === null ? null : (
        <div className="mt-3">
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-green-100">
            <div
              className={`h-full rounded-full ${
                isOverspent(project.budgetSharePct) ? "bg-red-700" : "bg-green-700"
              }`}
              style={{ width: `${share}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">{shareCaption(project.budgetSharePct)}</p>
        </div>
      )}

      <section className="mt-10" aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="text-xl">
          Progress reports
        </h2>

        {updates.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">
            Nothing has been reported from the site yet.
          </p>
        ) : (
          <ol
            aria-label="Progress reports for this work, newest first"
            className="mt-5 space-y-6 border-l border-line pl-5"
          >
            {updates.map((update, index) => (
              <li key={`${update.date}-${index}`} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-green-700 ring-4 ring-paper"
                />
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {longDate(update.date)} · {update.percentComplete}%
                </p>
                <p className="mt-2 text-[15px] leading-7">{update.text}</p>
                {update.photos.length > 0 ? (
                  <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {update.photos.map((photo) => (
                      <li key={photo}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo}
                          alt={`Part of the work as it stood on ${longDate(update.date)}`}
                          className="h-28 w-full rounded-[8px] object-cover"
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
