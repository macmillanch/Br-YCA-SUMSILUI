import type { Metadata } from "next";
import Link from "next/link";
import { getPublicMealCounts } from "@/lib/annual-meet";
import { getOrganisingCommittee } from "@/lib/organising-committee";
import { EventInfoSections } from "@/components/annual-meet/EventInfoSections";
import { OrganisingCommitteeSection } from "@/components/annual-meet/OrganisingCommitteeSection";
import { getPublicEventInfo, type PublicEventInfo } from "@/lib/event-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Central YCA Annual Meet 2027",
  description: "Join us for the Central YCA Annual Meet 2027 in Sumsilui.",
};

export default async function AnnualMeetPage() {
  const [eventInfoResult, mealCountsResult, committeeResult] = await Promise.allSettled([
    getPublicEventInfo(),
    getPublicMealCounts(),
    getOrganisingCommittee(),
  ]);
  const eventInfo: PublicEventInfo | null = eventInfoResult.status === "fulfilled" ? eventInfoResult.value : null;
  if (eventInfoResult.status === "rejected") console.error(eventInfoResult.reason);
  const mealCounts = mealCountsResult.status === "fulfilled" ? mealCountsResult.value : null;
  if (mealCountsResult.status === "rejected") console.error(mealCountsResult.reason);
  const committee = committeeResult.status === "fulfilled" ? committeeResult.value : null;
  if (committeeResult.status === "rejected") console.error(committeeResult.reason);

  return (
    <div className="container-page space-y-12 py-12 md:py-16">
      <header className="flex flex-col gap-8 border-b border-line pb-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-4">
            <span className="text-7xl font-black italic tracking-tighter text-red-500 md:text-8xl">2027</span>
            <div className="flex flex-col justify-center gap-1">
              <h1 className="text-3xl font-black leading-none tracking-widest text-green-950 uppercase md:text-4xl">
                ANNUAL MEET
              </h1>
              <p className="text-sm font-bold uppercase tracking-[0.85em] text-green-700 md:text-base md:tracking-[1.25em]">
                Central YCA
              </p>
            </div>
          </div>
          <p className="mt-6 text-lg leading-relaxed text-slate-600">
            We warmly invite members and well-wishers to the Central YCA Annual Meet 2027 in Sumsilui. Participating branch and zonal delegations are invited to register in advance so the necessary arrangements can be made.
          </p>
        </div>
        
        <div className="shrink-0 rounded-2xl border border-green-200/50 bg-green-50/50 p-6 shadow-sm lg:w-[340px]">
          <h3 className="font-bold text-green-950 mb-2">Registration & Inquiries</h3>
          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Participating branch and zonal delegates should register in advance. For other inquiries regarding accommodation or volunteering, please contact the branch office.
          </p>
          <div className="flex flex-col gap-3">
            <Link 
              href="/annual-meet-2027/register" 
              className="inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:scale-[1.02] hover:shadow-md"
            >
              Register Delegate &rarr;
            </Link>
            <Link
              href="#programme"
              className="inline-flex w-full items-center justify-center rounded-xl border border-green-200 bg-white px-5 py-3 text-sm font-bold text-green-800 shadow-sm transition-all hover:bg-green-50"
            >
              Programme &amp; Event Information
            </Link>
            <Link
              href="/annual-meet-2027/meal-counts"
              className="inline-flex w-full items-center justify-center rounded-xl border border-green-200 bg-white px-5 py-3 text-sm font-bold text-green-800 shadow-sm transition-all hover:bg-green-50"
            >
              People Counted for Meals
            </Link>
            <Link 
              href="/contact" 
              className="inline-flex w-full items-center justify-center rounded-xl border border-green-200 bg-white px-5 py-3 text-sm font-bold text-green-800 shadow-sm transition-all hover:bg-green-50"
            >
              Contact the Branch Office
            </Link>
          </div>
        </div>
      </header>

      <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
        {/* Details Card */}
        <div className="rounded-2xl border border-line bg-gradient-to-br from-green-50 to-emerald-50 p-8 shadow-sm">
          <h2 className="font-display text-2xl font-semibold text-green-900">Event Details</h2>
          <dl className="mt-6 space-y-4 text-[15px]">
            <div>
              <dt className="font-semibold text-green-900">Date & Time</dt>
              <dd className="mt-1 text-ink-muted">18–19 February 2027. Session times to be announced.</dd>
            </div>
            <div>
              <dt className="font-semibold text-green-900">Venue</dt>
              <dd className="mt-1 text-ink-muted">Sumsilui Village L.A.D.C Mizoram</dd>
              <dd className="mt-2">
                <a 
                  href="https://maps.app.goo.gl/hbpCP88QDYxS5m5t8" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-2 rounded-lg bg-green-100 px-5 py-3 text-[15px] font-semibold text-green-800 shadow-sm transition-colors hover:bg-green-200"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg>
                  Get Directions
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-green-900">Chief Guest</dt>
              <dd className="mt-1 text-ink-muted">To be announced</dd>
            </div>
          </dl>
        </div>

        {/* Public meal-count summary */}
        <div id="meal-counts" className="scroll-mt-32 rounded-2xl border border-line bg-paper p-8">
          <h2 className="font-display text-2xl font-semibold text-green-900">People Counted for Meal Sessions</h2>
          {mealCounts ? (
            <>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{mealCounts.note}</p>
              <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="font-medium text-ink-muted">Confirmed groups</dt>
                  <dd className="mt-1 text-2xl font-black text-green-950">{mealCounts.groupsRegistered}</dd>
                </div>
                <div>
                  <dt className="font-medium text-ink-muted">Registered delegates</dt>
                  <dd className="mt-1 text-2xl font-black text-green-950">{mealCounts.registeredDelegates}</dd>
                </div>
              </dl>
              <ul className="mt-6 space-y-3">
                {mealCounts.sessions.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-4 border-b border-line pb-3 text-sm last:border-0 last:pb-0">
                    <span className="font-semibold text-green-950">{session.title}</span>
                    <span className="text-ink-muted">
                      <strong className="text-green-900">{session.actualPresented}</strong> presented ·{" "}
                      <strong className="text-green-900">{session.peopleCounted}</strong> counted under entitlement
                    </span>
                  </li>
                ))}
              </ul>
              <Link href="/annual-meet-2027/meal-counts" className="mt-6 inline-flex font-bold text-green-800 hover:underline">
                View people counted for all meal sessions &rarr;
              </Link>
            </>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              Public meal figures are temporarily unavailable. Please check back later.
            </p>
          )}
        </div>
      </div>

      {/* Organising Committee */}
      <section id="organising-committee" aria-labelledby="committee-heading" className="scroll-mt-32">
        <h2 id="committee-heading" className="font-display text-3xl font-semibold text-green-950">
          Organising Committee
        </h2>
        <OrganisingCommitteeSection committee={committee} />
      </section>

      {eventInfo ? (
        <EventInfoSections info={eventInfo} />
      ) : (
        <section className="rounded-2xl border border-dashed border-line bg-paper p-8">
          <h2 className="font-display text-2xl font-semibold text-green-950">Programme &amp; event information</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Official programme and event information are temporarily unavailable. Please check back later.
          </p>
        </section>
      )}
    </div>
  );
}
