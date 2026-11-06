import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { NoticeLanguages } from "@/components/site/NoticeLanguages";
import { SectionUnavailable } from "@/components/site/EmptyState";
import { longDate } from "@/lib/dates";
import { KIND_LABEL } from "@/lib/labels";
import { getNoticeBySlug } from "@/lib/content";
/**
 * Only the addresses that exist at build time are pre-rendered. `dynamicParams`
 * stays on — a notice published next month has no static page yet, and turning
 * it off would 404 every notice written after the last deploy.
 */
export async function generateStaticParams() {
  // Imported dynamically so the static-param list never blocks a deploy.
  const { getNotices } = await import("@/lib/content");
  const notices = await getNotices();
  return notices.state === "ready" ? notices.items.map((notice) => ({ slug: notice.slug })) : [];
}

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await getNoticeBySlug(slug);
  // A notice that could not be read is not a notice that does not exist, and the
  // tab is read before the page is: §9's rule holds there too.
  if (result.state === "missing") return { title: "Notice not found" };
  if (result.state !== "ready") return { title: "Notice temporarily unavailable" };
  const { notice } = result;
  return {
    title: notice.title,
    description: notice.excerpt,
    openGraph: { type: "article", title: notice.title, description: notice.excerpt },
  };
}

export default async function NoticeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await getNoticeBySlug(slug);

  if (result.state === "missing") notFound();
  if (result.state === "unavailable") {
    return (
      <div className="container-page max-w-3xl py-10">
        <h1 className="text-3xl leading-tight">This notice</h1>
        <div className="mt-6">
          <SectionUnavailable what="This notice" many={false} />
        </div>
      </div>
    );
  }

  const { notice } = result;

  return (
    <article className="container-page max-w-3xl py-10">
      {/* Gazette header strip: kind badge + dispatch reference + issued date */}
      <header className="mb-10 border-b border-outline-variant pb-6 flex flex-wrap items-start justify-between gap-4 md:flex-row md:items-center">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Badge>{KIND_LABEL[notice.kind]}</Badge>
          {notice.referenceNumber ? (
            <span className="rounded-editorial bg-surface-container px-space-sm py-1 font-label-caps text-label-caps uppercase tracking-wider text-muted">
              Dispatch {notice.referenceNumber}
            </span>
          ) : null}
        </div>
        <div className="text-right md:text-left">
          <span className="block font-data-mono text-data-mono text-muted">{longDate(notice.publishedOn)}</span>
          <span className="block font-label-caps text-label-caps uppercase tracking-wider text-muted">
            Issued
          </span>
        </div>
      </header>

      <h1 className="mb-6 text-3xl leading-tight sm:text-[38px]">{notice.title}</h1>

      {/* Gazette navigation tabs: Transcript | Certified Document Reader */}
      <nav className="mb-8 flex gap-1 border-b border-outline-variant" aria-label="Gazette view">
        <button
          type="button"
          aria-pressed="true"
          className="px-4 py-2.5 border-b-2 border-primary font-label-caps text-label-caps uppercase tracking-wider text-primary"
        >
          Transcript
        </button>
        <button
          type="button"
          aria-pressed="false"
          className="px-4 py-2.5 border-b-2 border-transparent font-label-caps text-label-caps uppercase tracking-wider text-muted hover:text-on-surface-variant"
        >
          Certified Document Reader
        </button>
      </nav>

      {/* Event date and venue — gazette metadata line */}
      {notice.eventDate || notice.venue ? (
        <dl className="mb-8 grid gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-space-md sm:grid-cols-2 text-sm">
          {notice.eventDate ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Date of the event
              </dt>
              <dd className="font-medium text-ink">{longDate(notice.eventDate)}</dd>
            </div>
          ) : null}
          {notice.venue ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-label-caps text-label-caps uppercase tracking-wider text-muted">
                Venue
              </dt>
              <dd className="font-medium text-ink">{notice.venue}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {/* Notice body — language switcher offers only written languages */}
      <section className="mb-10" aria-label="Notice text">
        <NoticeLanguages bodyEn={notice.body} translations={notice.translations} />
      </section>

      {/* Citation — stable URL the reader can copy */}
      <section className="mb-10 border-t border-outline-variant pt-6" aria-label="Citation">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Cite this notice
        </h2>
        <p className="mb-3 max-w-prose font-body-sm text-body-sm text-on-surface-variant">
          Reference this notice by its web address. Copy it to paste into minutes,
          resolutions or correspondence.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            readOnly
            defaultValue={typeof window !== "undefined" ? window.location.href : ""}
            className="flex-1 px-space-md py-2 border border-border-strong rounded-lg font-data-mono text-data-mono text-muted shadow-sm focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
          />
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-space-md py-2 font-label-caps text-label-caps uppercase text-on-primary shadow-sm hover:bg-primary-container"
            onClick={() => {
              if (typeof navigator?.clipboard?.writeText === "function") {
                navigator.clipboard.writeText(typeof window !== "undefined" ? window.location.href : "");
              }
            }}
          >
            Copy URL
          </button>
        </div>
      </section>

      {/* Attachments — reader and download links */}
      {notice.attachments.length > 0 ? (
        <section className="mb-10 border-t border-outline-variant pt-6" aria-label="Attached files">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Attached files
          </h2>
          <ul className="space-y-2">
            {notice.attachments.map((file) => (
              <li key={file.url} className="flex items-start gap-3 border-b border-outline-variant/40 pb-2 last:border-0">
                <span className="mt-0.5 text-[10px] font-label-caps uppercase text-muted">
                  FILE
                </span>
                <div className="flex-1">
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-body-sm text-body-sm text-forest hover:underline"
                  >
                    {file.name}
                  </a>
                </div>
                <a
                  href={file.url}
                  download
                  className="rounded-lg border border-border-strong px-3 py-1.5 font-label-caps text-label-caps uppercase text-[11px] text-muted hover:bg-surface-container hover:text-forest-deep"
                >
                  Download
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {notice.attachments.length === 0 && notice.translations.length === 0 ? (
        <p className="mt-10 border-t border-outline-variant pt-6 text-xs text-ink-muted">
          Anything attached to this notice, and its Bengali or Chakma text, appears here once the
          branch office publishes them.
        </p>
      ) : null}

      {/* Print dispatch — gazette print action */}
      <section className="mt-12 border-t border-outline-variant pt-6">
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-surface-container-lowest px-space-md py-2 font-label-caps text-label-caps uppercase text-forest hover:bg-surface-container hover:text-forest-deep"
          onClick={() => {
            if (typeof window !== "undefined" && typeof window.print === "function") {
              window.print();
            }
          }}
        >
          <span aria-hidden>Print Dispatch</span>
        </button>
      </section>
    </article>
  );
}
