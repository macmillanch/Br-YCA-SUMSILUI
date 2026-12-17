import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readDelegateContext } from "@/lib/auth/delegate-auth";
import { EventInfoSections } from "@/components/annual-meet/EventInfoSections";
import { getPublicEventInfo } from "@/lib/event-content";
import { DelegateLogoutButton } from "../DelegateActions";

export const metadata: Metadata = {
  title: "Event Information - Delegate PWA - Central YCA Annual Meet 2027",
  description: "Published Annual Meet 2027 programme and event information for signed-in delegates.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function DelegateEventInfoPage() {
  const ctx = await readDelegateContext();
  if (!ctx) redirect("/annual-meet-2027/delegate-login");

  let info = null;
  try {
    info = await getPublicEventInfo();
  } catch (error) {
    console.error(error);
  }

  return (
    <div className="container-page space-y-10 py-12 md:py-16">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <Link href="/annual-meet-2027/delegate" className="text-sm font-semibold text-green-700 hover:underline">
            &larr; Delegate PWA
          </Link>
          <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-green-950">Event information</h1>
          <p className="mt-2 max-w-3xl leading-relaxed text-ink-muted">
            The same officially published Annual Meet 2027 information shown on the public website. Draft content is
            never shown here.
          </p>
        </div>
        <DelegateLogoutButton />
      </header>

      {info ? (
        <EventInfoSections info={info} />
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-paper p-8 text-sm leading-relaxed text-ink-muted">
          Event information is temporarily unavailable. Please check back later.
        </div>
      )}
    </div>
  );
}
