import type { Metadata } from "next";
import Link from "next/link";
import { getPublicMealCounts } from "@/lib/annual-meet";
import type { MealSessionKey } from "@/lib/types";

export const metadata: Metadata = {
  title: "People Counted for Meal Sessions - Central YCA Annual Meet 2027",
  description: "Public read-only Annual Meet 2027 meal-session people counts. Food counted at meal sessions is not official event attendance.",
};

export const dynamic = "force-dynamic";

type PublicCounts = Awaited<ReturnType<typeof getPublicMealCounts>>;

function sessionKeyLabel(id: MealSessionKey): string {
  return id.replace("_", " ").toUpperCase();
}

export default async function MealCountsPage() {
  let counts: PublicCounts | null = null;
  try {
    counts = await getPublicMealCounts();
  } catch (error) {
    console.error(error);
  }

  return (
    <div className="container-page space-y-10 py-12 md:py-16">
      <div>
        <Link href="/annual-meet-2027" className="text-sm font-semibold text-green-700 hover:underline">
          &larr; Central YCA Annual Meet 2027
        </Link>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-green-950">
          People Counted for Meal Sessions
        </h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-ink-muted">
          Public, read-only food counts for Annual Meet 2027. Food counted at meal sessions is not official event
          attendance. “Presented” is the physical headcount recorded by kitchen staff; “counted under entitlement” is
          the portion within each group’s registered delegate limit for that session.
        </p>
      </div>

      {counts ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-paper p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">Confirmed groups</p>
              <p className="mt-2 text-4xl font-black text-green-950">{counts.groupsRegistered}</p>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">Registered delegates</p>
              <p className="mt-2 text-4xl font-black text-green-950">{counts.registeredDelegates}</p>
            </div>
            <div className="rounded-2xl border border-line bg-paper p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">Last updated</p>
              <p className="mt-2 text-base font-semibold text-green-950">
                {counts.lastUpdatedAt ? new Date(counts.lastUpdatedAt).toLocaleString() : "No counts recorded yet"}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-line bg-paper shadow-sm">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-green-50 text-xs font-bold uppercase tracking-wider text-green-950">
                  <th scope="col" className="p-4">Meal session</th>
                  <th scope="col" className="p-4">Date</th>
                  <th scope="col" className="p-4">People presented</th>
                  <th scope="col" className="p-4">Counted under entitlement</th>
                </tr>
              </thead>
              <tbody>
                {counts.sessions.map((session) => (
                  <tr key={session.id} className="border-b border-line last:border-0">
                    <td className="p-4">
                      <span className="font-semibold text-green-950">{session.title}</span>
                      <span className="block text-xs uppercase tracking-wide text-ink-muted">{sessionKeyLabel(session.id)}</span>
                    </td>
                    <td className="p-4 text-ink-muted">{session.date}</td>
                    <td className="p-4 text-xl font-black text-green-950">{session.actualPresented}</td>
                    <td className="p-4 text-xl font-black text-green-800">{session.peopleCounted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-ink-muted">{counts.note}</p>
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-paper p-8 text-sm leading-relaxed text-ink-muted">
          Public meal figures are temporarily unavailable. Please check back later.
        </div>
      )}
    </div>
  );
}
