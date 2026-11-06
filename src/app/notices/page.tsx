import type { Metadata } from "next";
import Link from "next/link";
import { PageNav } from "@/components/site/PageNav";
import { EmptyState, PageHeader, SectionUnavailable } from "@/components/site/EmptyState";
import { getNoticesPage, KIND_LABEL, type NoticeKind } from "@/lib/content";
import { parsePageParam } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Notices",
  description:
    "Meeting notices, announcements and press releases issued by Young Chakma Association, Sumsilui Branch.",
};

const KINDS: readonly NoticeKind[] = ["notice", "announcement", "press_release"];

/** A board read on a phone: enough to scroll through, not a year in one screen. */
const PER_PAGE = 20;

const issuedOn = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${iso}T00:00:00+05:30`));

/**
 * The gazette board as Stitch drew it: a count strip, the newest issue carried
 * as a dispatch, then the rest as ledger rows.
 *
 * Two designed controls are deliberately absent. The search box would need a
 * text index the notices API does not expose, and the sort control would need
 * an order the read does not offer — either one rendered as a control that does
 * nothing is a promise the page cannot keep.
 */
export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; page?: string | string[] }>;
}) {
  const params = await searchParams;
  const { kind } = params;
  const active = KINDS.includes(kind as NoticeKind) ? (kind as NoticeKind) : undefined;
  const read = await getNoticesPage(active, parsePageParam(params), PER_PAGE);

  // A filter is a different question, so it starts the answer from the top; the
  // page number only travels within the filter it was asked for.
  const hrefFor = (item: NoticeKind | undefined, page: number) => {
    const query = new URLSearchParams();
    if (item) query.set("kind", item);
    if (page > 1) query.set("page", String(page));
    const text = query.toString();
    return text ? `/notices?${text}` : "/notices";
  };

  const items = read.state === "ready" ? read.items : [];
  const [lead, ...rest] = items;

  return (
    <div className="container-page flex flex-col gap-space-xl py-space-xl">
      <PageHeader
        eyebrow="Gazette & records"
        title="Notices, resolutions & press releases"
        description="Every written issue of the branch office — meeting notices, announcements and press statements — newest first."
      />

      {read.state === "ready" ? (
        <dl className="grid grid-cols-2 gap-gutter rounded-lg bg-surface-container-low p-space-lg shadow-sm md:grid-cols-4">
          <div className="flex flex-col gap-1 border-outline-variant/30 md:border-r md:pr-space-md">
            <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
              {active ? `${KIND_LABEL[active]} issued` : "Issues published"}
            </dt>
            <dd className="font-headline-sm text-headline-sm text-primary">{read.info.total}</dd>
          </div>
          <div className="flex flex-col gap-1 border-outline-variant/30 md:border-r md:pr-space-md">
            <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
              Newest issue
            </dt>
            <dd className="font-headline-sm text-headline-sm text-primary">
              {lead ? issuedOn(lead.publishedOn) : "—"}
            </dd>
          </div>
          <div className="flex flex-col gap-1 border-outline-variant/30 md:border-r md:pr-space-md">
            <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
              Showing
            </dt>
            <dd className="font-headline-sm text-headline-sm text-primary">
              {read.info.from}–{read.info.to}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
              Page
            </dt>
            <dd className="font-headline-sm text-headline-sm text-primary">
              {read.info.page} of {read.info.lastPage}
            </dd>
          </div>
        </dl>
      ) : null}

      <nav aria-label="Filter notices by type" className="flex flex-wrap gap-2">
        <Link
          href="/notices"
          className={`rounded-full px-space-md py-1.5 font-label-table text-label-table uppercase transition-colors ${
            active
              ? "bg-surface-container-lowest text-muted hover:text-primary"
              : "bg-primary text-on-primary font-bold"
          }`}
        >
          All
        </Link>
        {KINDS.map((item) => (
          <Link
            key={item}
            href={hrefFor(item, 1)}
            aria-current={active === item ? "true" : undefined}
            className={`rounded-full px-space-md py-1.5 font-label-table text-label-table uppercase transition-colors ${
              active === item
                ? "bg-primary text-on-primary font-bold"
                : "bg-surface-container-lowest text-muted hover:text-primary"
            }`}
          >
            {KIND_LABEL[item]}
          </Link>
        ))}
      </nav>

      {read.state === "ready" ? (
        <>
          {lead ? (
            <article className="relative overflow-hidden rounded-xl border border-border bg-surface-container-lowest p-space-lg shadow-md md:p-space-xl">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <div className="flex flex-wrap items-center gap-space-sm">
                  <span className="rounded-editorial bg-tertiary px-space-sm py-1 font-label-caps text-label-caps uppercase tracking-wider text-on-tertiary">
                    Latest issue
                  </span>
                  <span className="rounded-editorial bg-surface-container px-2 py-0.5 font-data-mono text-data-mono text-muted">
                    {KIND_LABEL[lead.kind]}
                  </span>
                </div>
                <div className="flex items-center gap-space-lg font-label-caps text-label-caps uppercase text-muted">
                  <span>
                    Issued{" "}
                    <time dateTime={lead.publishedOn}>{issuedOn(lead.publishedOn)}</time>
                  </span>
                  {lead.eventDate ? (
                    <span>
                      Event <time dateTime={lead.eventDate}>{issuedOn(lead.eventDate)}</time>
                    </span>
                  ) : null}
                </div>
              </div>

              <h2 className="mt-space-md max-w-4xl font-headline-md text-headline-md leading-tight text-primary">
                <Link href={`/notices/${lead.slug}`} className="hover:underline">
                  {lead.title}
                </Link>
              </h2>
              {lead.excerpt ? (
                <p className="mt-space-sm max-w-3xl font-body-md text-body-md leading-relaxed text-muted">
                  {lead.excerpt}
                </p>
              ) : null}

              <div className="mt-space-lg flex flex-wrap items-center justify-between gap-space-md border-t border-outline-variant/30 pt-space-sm">
                <p className="font-body-sm text-body-sm text-muted">
                  {lead.venue ? `Venue: ${lead.venue}` : "No venue recorded for this issue."}
                </p>
                <Link
                  href={`/notices/${lead.slug}`}
                  className="rounded-lg bg-primary px-space-md py-2.5 font-label-caps text-label-caps uppercase tracking-wider text-on-primary shadow-sm transition-colors hover:bg-primary-container"
                >
                  Read the full issue
                </Link>
              </div>
            </article>
          ) : null}

          {rest.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface-container-lowest shadow-card">
              <table className="w-full text-left">
                <caption className="sr-only">Notices on this page, newest first</caption>
                <thead className="bg-surface-container font-label-table text-label-table uppercase text-muted">
                  <tr>
                    <th scope="col" className="px-space-md py-2">
                      Issued
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Classification
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Subject
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Event &amp; venue
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Document
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {rest.map((notice) => (
                    <tr key={notice.slug} className="align-top">
                      <td className="px-space-md py-3 font-data-mono text-data-mono text-muted">
                        <time dateTime={notice.publishedOn}>{issuedOn(notice.publishedOn)}</time>
                      </td>
                      <td className="px-space-md py-3">
                        <span className="rounded-editorial bg-surface-container px-2 py-1 font-label-caps text-[10px] uppercase font-bold text-primary">
                          {KIND_LABEL[notice.kind]}
                        </span>
                      </td>
                      <td className="px-space-md py-3">
                        <Link
                          href={`/notices/${notice.slug}`}
                          className="font-title-editorial text-title-editorial text-primary hover:underline"
                        >
                          {notice.title}
                        </Link>
                        {notice.excerpt ? (
                          <p className="mt-1 max-w-prose font-body-sm text-body-sm text-muted">
                            {notice.excerpt}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-space-md py-3 font-body-sm text-body-sm text-muted">
                        {notice.eventDate ? (
                          <time dateTime={notice.eventDate}>{issuedOn(notice.eventDate)}</time>
                        ) : (
                          "No date given"
                        )}
                        {notice.venue ? <p className="mt-0.5">{notice.venue}</p> : null}
                      </td>
                      <td className="px-space-md py-3 font-label-caps text-label-caps uppercase">
                        {notice.attachments.length > 0 ? (
                          <a href={notice.attachments[0]?.url} className="text-forest hover:underline">
                            {notice.attachments[0]?.name ?? "Open file"}
                          </a>
                        ) : (
                          <span className="text-muted">None filed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <PageNav info={read.info} label="Notice pages" hrefFor={(page) => hrefFor(active, page)} />
        </>
      ) : read.state === "empty" ? (
        <EmptyState
          title="Nothing published under this filter yet"
          body="Try the All filter, or check back after the next branch meeting."
        />
      ) : (
        <SectionUnavailable what="Notices" />
      )}
    </div>
  );
}
