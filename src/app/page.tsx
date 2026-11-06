import Image from "next/image";
import Link from "next/link";
import { ContactSection } from "@/components/site/ContactSection";
import { FinanceSummary } from "@/components/site/FinanceSummary";
import { GalleryStrip } from "@/components/site/GalleryStrip";
import { Hero } from "@/components/site/Hero";
import { SectionUnavailable } from "@/components/site/EmptyState";
import { KIND_LABEL, STATUS_LABEL } from "@/lib/content";
import { getCommittee, getFinanceYears, getHomepageContent, getWorks } from "@/lib/content";

export const revalidate = 300;

/**
 * The front page reads four things rather than one: the standing homepage
 * view-model, every work (so the status tabs carry real counts, not the three
 * ongoing ones the summary already trims to), the committee, and the years the
 * treasurer keeps. Each is read on its own so that one section failing to
 * answer says only about itself.
 */
export default async function HomePage() {
  const [content, worksRead, committee, years] = await Promise.all([
    getHomepageContent(),
    getWorks(),
    getCommittee(),
    getFinanceYears(),
  ]);

  const latest = content.notices[0] ?? null;

  const allWorks = worksRead.state === "ready" ? worksRead.items : [];
  /**
   * Counted per status because the tabs show numbers, and a number a reader
   * cannot verify is worse than no number. They link to the group anchors the
   * works page already renders — it has no query filter, and a link that looked
   * like one would be a control that does nothing.
   */
  const statusCounts = { ongoing: 0, proposed: 0, completed: 0, deferred: 0 };
  for (const work of allWorks) {
    if (work.status in statusCounts) statusCounts[work.status] += 1;
  }
  const featuredWorks = allWorks.filter((work) => work.status === "ongoing").slice(0, 3);

  const bearers =
    committee.state === "ready"
      ? (committee.sections.find((section) => section.type === "office_bearer")?.members ?? []).slice(
          0,
          4,
        )
      : [];

  const issuedOn = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date(`${iso}T00:00:00+05:30`));

  return (
    <>
      <Hero introduction={content.introduction} />

      {/* ── Official dispatch: the newest notice, stated as a dispatch ─────── */}
      {latest ? (
        <section aria-labelledby="dispatch-heading" className="w-full bg-surface-container-low shadow-sm">
          <div className="container-page flex flex-col gap-space-sm py-3 md:flex-row md:items-center md:justify-between">
            <h2 id="dispatch-heading" className="sr-only">
              Latest dispatch
            </h2>
            <div className="flex min-w-0 items-center gap-space-md">
              <span className="rounded-editorial bg-tertiary px-space-sm py-1 font-label-caps text-label-caps uppercase tracking-wider text-on-tertiary">
                Official dispatch
              </span>
              <Link
                href={`/notices/${latest.slug}`}
                className="truncate font-title-editorial text-title-editorial text-primary hover:underline"
              >
                {latest.title}
              </Link>
            </div>
            <div className="flex shrink-0 items-center gap-space-lg font-label-caps text-label-caps uppercase text-on-surface-variant">
              <time dateTime={latest.publishedOn}>{issuedOn(latest.publishedOn)}</time>
              <Link href="/notices" className="font-bold text-primary hover:text-forest">
                All notices &rarr;
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <div className="container-page flex flex-col gap-space-3xl py-space-3xl">
        {/* ── Executive committee ──────────────────────────────────────────── */}
        <section aria-labelledby="committee-heading" className="flex flex-col gap-space-lg">
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                Who holds the offices
              </p>
              <h2
                id="committee-heading"
                className="mt-1 font-headline-md text-headline-md text-primary"
              >
                Our Executive Committee
              </h2>
            </div>
            <Link
              href="/executive-members"
              className="font-label-caps text-label-caps uppercase tracking-wider text-forest hover:underline"
            >
              The full committee &rarr;
            </Link>
          </div>

          {committee.state === "unavailable" ? (
            <SectionUnavailable what="The committee list" />
          ) : bearers.length > 0 ? (
            <ul className="grid gap-space-md sm:grid-cols-2 lg:grid-cols-4">
              {bearers.map((member) => (
                <li
                  key={member.id}
                  className="flex items-center gap-space-md rounded-lg border border-border bg-surface-container-lowest p-space-md shadow-card"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-round-card bg-surface-container">
                    {member.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={member.photoUrl}
                        alt=""
                        className="h-full w-full rounded-round-card object-cover"
                      />
                    ) : (
                      <Image
                        src="/yca.jpg"
                        alt=""
                        width={48}
                        height={48}
                        className="h-full w-full rounded-round-card object-cover opacity-70"
                      />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-title-editorial text-title-editorial text-primary">
                      {member.name}
                    </span>
                    <span className="font-label-caps text-label-caps uppercase text-muted">
                      {member.position ?? "Office-bearer"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-space-lg font-body-md text-body-md text-muted">
              The branch has not published its committee list yet.
            </p>
          )}
        </section>

        {/* ── Works, with the status tabs the design asks for ──────────────── */}
        <section aria-labelledby="works-heading" className="flex flex-col gap-space-lg">
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                What has been done
              </p>
              <h2 id="works-heading" className="mt-1 font-headline-md text-headline-md text-primary">
                Ongoing works
              </h2>
            </div>
            <Link
              href="/works"
              className="font-label-caps text-label-caps uppercase tracking-wider text-forest hover:underline"
            >
              All works &rarr;
            </Link>
          </div>

          {worksRead.state === "unavailable" ? (
            <SectionUnavailable what="Works" />
          ) : (
            <>
              <ul className="flex flex-wrap gap-space-sm border-b border-outline-variant/40 pb-space-sm">
                {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((status) => (
                  <li key={status}>
                    <Link
                      href={`/works#works-${status}`}
                      className="rounded-full border border-outline-variant bg-surface-container-lowest px-space-md py-1.5 font-label-table text-label-table uppercase text-muted transition-colors hover:border-primary hover:text-primary"
                    >
                      {STATUS_LABEL[status]} ({statusCounts[status] ?? 0})
                    </Link>
                  </li>
                ))}
              </ul>

              {featuredWorks.length > 0 ? (
                <ul className="grid gap-space-md md:grid-cols-3">
                  {featuredWorks.map((work) => (
                    <li key={work.slug}>
                      <Link
                        href={`/works/${work.slug}`}
                        className="flex h-full flex-col gap-space-sm rounded-xl border border-border bg-surface-container-lowest p-space-lg shadow-card transition-shadow hover:shadow-md"
                      >
                        <span className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                          {work.location ?? "Branch work"}
                        </span>
                        <span className="font-title-editorial text-title-editorial text-primary">
                          {work.title}
                        </span>
                        <span className="font-body-sm text-body-sm text-muted">
                          {work.percentComplete === null
                            ? "No progress report has been filed yet."
                            : `${work.percentComplete}% reported${
                                work.reportedOn ? ` on ${issuedOn(work.reportedOn)}` : ""
                              }.`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-space-lg font-body-md text-body-md text-muted">
                  No work is under way on this site yet.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {/* ── Notices, as the gazette list the design draws ──────────────────── */}
      <section aria-labelledby="notices-heading" className="w-full bg-surface-container-low py-space-3xl">
        <div className="container-page flex flex-col gap-space-lg">
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                What the branch has issued
              </p>
              <h2
                id="notices-heading"
                className="mt-1 font-headline-md text-headline-md text-primary"
              >
                Latest notices
              </h2>
            </div>
            <Link
              href="/notices"
              className="font-label-caps text-label-caps uppercase tracking-wider text-forest hover:underline"
            >
              All notices &rarr;
            </Link>
          </div>

          {content.noticesUnavailable ? (
            <SectionUnavailable what="Notices" />
          ) : content.notices.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-border bg-surface-container-lowest shadow-card">
              <table className="w-full text-left">
                <caption className="sr-only">Recently published notices</caption>
                <thead className="bg-surface-container font-label-table text-label-table uppercase text-muted">
                  <tr>
                    <th scope="col" className="px-space-md py-2">
                      Classification
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Subject
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Issued
                    </th>
                    <th scope="col" className="px-space-md py-2">
                      Document
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {/* The newest issue is already carried in the dispatch bar
                      above, so the table starts below it rather than naming the
                      same notice twice on one page. */}
                  {content.notices.slice(1).map((notice) => (
                    <tr key={notice.slug}>
                      <td className="px-space-md py-3 align-top">
                        <span className="rounded-editorial bg-surface-container px-2 py-1 font-label-caps text-[10px] uppercase font-bold text-primary">
                          {KIND_LABEL[notice.kind]}
                        </span>
                      </td>
                      <td className="px-space-md py-3 align-top">
                        <Link
                          href={`/notices/${notice.slug}`}
                          className="font-title-editorial text-title-editorial text-primary hover:underline"
                        >
                          {notice.title}
                        </Link>
                        {notice.excerpt ? (
                          <p className="mt-1 font-body-sm text-body-sm text-muted">{notice.excerpt}</p>
                        ) : null}
                      </td>
                      <td className="px-space-md py-3 align-top font-data-mono text-data-mono text-muted">
                        <time dateTime={notice.publishedOn}>{issuedOn(notice.publishedOn)}</time>
                      </td>
                      <td className="px-space-md py-3 align-top font-label-caps text-label-caps uppercase">
                        {notice.attachments.length > 0 ? (
                          <a
                            href={notice.attachments[0]?.url}
                            className="text-forest hover:underline"
                          >
                            Open file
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
          ) : (
            <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-space-lg font-body-md text-body-md text-muted">
              No notices have been published yet.
            </p>
          )}
        </div>
      </section>

      <div className="container-page flex flex-col gap-space-3xl py-space-3xl">
        {/* ── Gallery ──────────────────────────────────────────────────────── */}
        <section aria-labelledby="gallery-heading" className="flex flex-col gap-space-lg">
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                In pictures
              </p>
              <h2
                id="gallery-heading"
                className="mt-1 font-headline-md text-headline-md text-primary"
              >
                From the branch
              </h2>
            </div>
            <Link
              href="/gallery"
              className="font-label-caps text-label-caps uppercase tracking-wider text-forest hover:underline"
            >
              Full gallery &rarr;
            </Link>
          </div>
          <GalleryStrip photos={content.photos} unavailable={content.photosUnavailable} />
        </section>

        {/* ── Finance, with the years the treasurer keeps ──────────────────── */}
        <section
          aria-labelledby="finance-heading"
          className="flex flex-col gap-space-lg rounded-xl border border-border bg-surface-container-lowest p-space-lg shadow-card md:p-space-xl"
        >
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
                Where the money went
              </p>
              <h2
                id="finance-heading"
                className="mt-1 font-headline-md text-headline-md text-primary"
              >
                Financial transparency
              </h2>
            </div>
            <Link
              href="/finance"
              className="font-label-caps text-label-caps uppercase tracking-wider text-forest hover:underline"
            >
              The ledger &rarr;
            </Link>
          </div>

          {years.state === "ready" && years.items.length > 0 ? (
            <ul className="flex flex-wrap gap-space-sm border-b border-outline-variant/40 pb-space-sm">
              {years.items.slice(0, 4).map((year) => (
                <li key={year.label}>
                  <Link
                    href={`/finance/${encodeURIComponent(year.label)}`}
                    className="rounded-full border border-outline-variant px-space-md py-1.5 font-label-table text-label-table uppercase text-muted transition-colors hover:border-primary hover:text-primary"
                  >
                    {year.label} {year.locked ? "(closed)" : "(open)"}
                  </Link>
                </li>
              ))}
            </ul>
          ) : years.state === "unavailable" ? (
            <SectionUnavailable what="The published years" many={false} />
          ) : null}

          <FinanceSummary {...content.finance} />
        </section>

        {/* ── Contribute ───────────────────────────────────────────────────── */}
        <section
          aria-labelledby="contribute-heading"
          className="flex flex-col items-start gap-space-md rounded-xl bg-primary p-space-xl text-on-primary md:flex-row md:items-center md:justify-between"
        >
          <div className="flex items-center gap-space-md">
            <Image
              src="/yca.jpg"
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-round-card object-cover"
            />
            <div>
              <h2
                id="contribute-heading"
                className="font-headline-sm text-headline-sm text-on-primary"
              >
                Your support strengthens the branch
              </h2>
              <p className="mt-1 max-w-prose font-body-sm text-body-sm text-on-primary-container">
                Contributions are recorded against the year's ledger, and the figures appear on the
                public finance pages exactly as the treasurer enters them.
              </p>
            </div>
          </div>
          <Link
            href="/donate"
            className="shrink-0 rounded-lg bg-surface-container-lowest px-space-xl py-3 font-label-caps text-label-caps uppercase tracking-wider text-primary shadow-lg transition-colors hover:bg-surface-container-low"
          >
            Contribute / Donate
          </Link>
        </section>

        {/* ── Contact ──────────────────────────────────────────────────────── */}
        <section aria-labelledby="contact-heading" className="flex flex-col gap-space-lg">
          <div>
            <p className="font-label-caps text-label-caps uppercase tracking-wider text-forest">
              Reach the office
            </p>
            <h2
              id="contact-heading"
              className="mt-1 font-headline-md text-headline-md text-primary"
            >
              Get in touch
            </h2>
          </div>
          <ContactSection contact={content.contact} unavailable={content.contactUnavailable} />
        </section>
      </div>
    </>
  );
}
