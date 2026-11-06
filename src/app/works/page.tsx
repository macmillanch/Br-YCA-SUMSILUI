import type { Metadata } from "next";
import { ProjectCard } from "@/components/site/ProjectCard";
import { EmptyState, PageHeader, SectionUnavailable } from "@/components/site/EmptyState";
import { PageNav } from "@/components/site/PageNav";
import { getWorks, STATUS_LABEL, type ProjectStatus } from "@/lib/content";
import { pageInfo, parsePageParam } from "@/lib/pagination";

export const metadata: Metadata = {
  title: "Works",
  description:
    "The projects Young Chakma Association, Sumsilui Branch has taken on — ongoing, proposed, completed and deferred — with the progress the branch has reported on each.",
};

export const revalidate = 300;

const GROUPS: readonly ProjectStatus[] = ["ongoing", "proposed", "completed", "deferred"];
const PER_PAGE = 12;

export default async function WorksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string | string[]; search?: string }>;
}) {
  const params = await searchParams;
  const { status: rawStatus, page: rawPage, search } = params;
  const active = GROUPS.includes(rawStatus as ProjectStatus) ? (rawStatus as ProjectStatus) : undefined;
  const page = parsePageParam({ page: rawPage });

  const read = await getWorks(active);

  if (read.state === "unavailable") {
    return (
      <div className="container-page space-y-10 py-10">
        <PageHeader
          eyebrow="Work progress"
          title="Works and projects"
          description="Each work shows what was sanctioned for it, what the branch's vouchers have paid out against it, and the percentage the branch reported on its latest dated visit to the site."
        />
        <SectionUnavailable what="Works" />
      </div>
    );
  }

  const items = read.state === "ready" ? read.items : [];

  // A search narrows what the board shows; the page number only travels inside
  // the filter it was asked for.
  const filtered = items.filter((project) => {
    if (!search) return true;
    const needle = search.toLowerCase();
    return (
      project.title.toLowerCase().includes(needle) ||
      project.description.toLowerCase().includes(needle) ||
      project.location?.toLowerCase().includes(needle)
    );
  });

  const from = (page - 1) * PER_PAGE;
  const to = Math.min(from + PER_PAGE, filtered.length);
  const pageItems = filtered.slice(from, to);

  const hrefFor = (pageNumber: number) => {
    const query = new URLSearchParams();
    if (active) query.set("status", active);
    if (search) query.set("search", search);
    if (pageNumber > 1) query.set("page", String(pageNumber));
    const text = query.toString();
    return text ? `/works?${text}` : "/works";
  };

  const counts = GROUPS.reduce<Record<ProjectStatus, number>>(
    (acc, status) => ({ ...acc, [status]: items.filter((p) => p.status === status).length }),
    {} as Record<ProjectStatus, number>,
  );

  return (
    <div className="container-page space-y-10 py-10">
      <PageHeader
        eyebrow="Work progress"
        title="Works and projects"
        description="Each work shows what was sanctioned for it, what the branch's vouchers have paid out against it, and the percentage the branch reported on its latest dated visit to the site."
      />

      {/* Gazette filter bar: status chips + search */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`rounded-lg border border-border-strong px-space-md py-1.5 font-label-caps text-label-caps uppercase ${active === undefined ? "bg-primary text-on-primary" : "bg-surface-container-lowest text-primary hover:bg-surface-container"}`}
          >
            All ({items.length})
          </button>
          {GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              className={`rounded-lg border border-border-strong px-space-md py-1.5 font-label-caps text-label-caps uppercase ${active === group ? "bg-primary text-on-primary" : "bg-surface-container-lowest text-primary hover:bg-surface-container"}`}
            >
              {STATUS_LABEL[group]} ({counts[group]})
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-80">
          <input
            type="search"
            placeholder="Search works by title, place or description…"
            defaultValue={search ?? ""}
            className="w-full px-space-md py-2 border border-border-strong rounded-lg font-body-sm text-body-sm shadow-sm focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
          />
        </div>
      </div>

      {read.state === "empty" ? (
        <EmptyState
          title={search ? "No works match that search" : "No works recorded yet"}
          body={
            search
              ? "Try a different word, or clear the search and browse the board."
              : "The branch has not entered any work on this site yet. Office-bearers add a work, and its progress reports, from the admin area."
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pageItems.map((project) => (
            <li key={project.slug}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}

      <PageNav
        info={pageInfo(page, PER_PAGE, filtered.length)}
        label="Work pages"
        hrefFor={hrefFor}
      />
    </div>
  );
}
