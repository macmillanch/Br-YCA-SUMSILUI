import type { Metadata } from "next";
import { PageHeader, SectionUnavailable } from "@/components/site/EmptyState";
import { getAboutContent } from "@/lib/content";

export const metadata: Metadata = {
  title: "About",
  description:
    "Br. YCA Sumsilui is an independently administered branch affiliated with the Young Chakma Association (YCA). This page describes the Sumsilui Branch's history, mission and objectives.",
};

/**
 * What the branch has not written yet, said plainly. The alternative — a
 * paragraph composed by whoever built the site — reads to a visitor as the
 * branch's own statement of purpose, and no marker on the page can take that
 * back.
 */
function NotWrittenYet({ children }: { children: string }) {
  return (
    <p className="mt-3 rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest p-6 text-sm leading-6 text-ink-muted">
      {children}
    </p>
  );
}

export default async function AboutPage() {
  const about = await getAboutContent();

  return (
    <div className="container-page max-w-3xl space-y-12 py-12">
      <PageHeader
        eyebrow="Who we are"
        title="About Br. YCA Sumsilui"
        description="Br. YCA Sumsilui is an independent branch of the Young Chakma Association (YCA), serving its local community in Mizoram. It is administered by its own elected office-bearers."
      />

      <section aria-labelledby="about-history">
        <h2 id="about-history" className="mb-4 text-2xl font-bold text-on-primary">History</h2>
        <p className="text-[16px] leading-relaxed text-on-surface">
          Br. YCA Sumsilui is an independently administered branch affiliated with the Young Chakma
          Association (YCA). The wider association traces its establishment to 1978 and has worked
          through locally administered branches, each run by its own office-bearers, on its standing
          appeal to its members: <em>Do Help</em>.
        </p>
        {about.foundedYear ? (
          <p className="mt-3 text-[16px] leading-relaxed text-on-surface">
            Br. YCA Sumsilui was founded in {about.foundedYear}.
          </p>
        ) : null}
        {about.registrationNo ? (
          <p className="mt-3 text-[16px] leading-relaxed text-on-surface">
            Registered as {about.registrationNo}.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="about-branch">
        <h2 id="about-branch" className="mb-4 text-2xl font-bold text-on-primary">Br. YCA Sumsilui</h2>
        {about.unavailable ? (
          <SectionUnavailable what="The branch's own words" />
        ) : about.branchStory ? (
          <p className="whitespace-pre-line text-[16px] leading-relaxed text-on-surface">{about.branchStory}</p>
        ) : (
          <NotWrittenYet>
            Br. YCA Sumsilui&rsquo;s office-bearers have not written the branch&rsquo;s own account of how it began and
            what it does locally. It will appear here word for word from Admin&nbsp;&rarr;&nbsp;Settings.
          </NotWrittenYet>
        )}
      </section>

      <section aria-labelledby="about-mission">
        <h2 id="about-mission" className="mb-4 text-2xl font-bold text-on-primary">
          Mission and objectives
        </h2>
        {about.unavailable ? (
          <SectionUnavailable what="The branch's objectives" />
        ) : about.mission ? (
          <p className="whitespace-pre-line text-[16px] leading-relaxed text-on-surface">{about.mission}</p>
        ) : (
          <NotWrittenYet>
            Br. YCA Sumsilui has not entered its mission and objectives yet. They will appear here as the
            office-bearers write them.
          </NotWrittenYet>
        )}
      </section>
    </div>
  );
}
