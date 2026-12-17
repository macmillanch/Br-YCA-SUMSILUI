import type { Metadata } from "next";
import Link from "next/link";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { NotPermitted } from "@/components/admin/NotPermitted";
import {
  listEventAnnouncementsForAdmin,
  listEventDocumentsForAdmin,
  listEventInfoPagesForAdmin,
  listProgrammeSessionsForAdmin,
} from "@/lib/event-content";
import type { EventContentActor } from "@/lib/event-content";
import { AnnualMeetContentManager } from "./AnnualMeetContentManager";

export const metadata: Metadata = {
  title: "Annual Meet Event Information CMS - Admin",
  robots: { index: false },
};

const MANAGE_ROLES = ["editor"] as const;

export default async function AdminAnnualMeetContentPage() {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, MANAGE_ROLES)) {
    return (
      <NotPermitted
        title="Annual Meet Event Information CMS"
        body="Managing published Annual Meet programme and event information requires editor or super-admin privileges."
      />
    );
  }

  const actor: EventContentActor = { id: ctx.user._id, name: ctx.user.name, role: ctx.user.role };
  const [programme, announcements, documents, infoPages] = await Promise.all([
    listProgrammeSessionsForAdmin(actor),
    listEventAnnouncementsForAdmin(actor),
    listEventDocumentsForAdmin(actor),
    listEventInfoPagesForAdmin(actor),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">
            <Link href="/admin/annual-meet" className="hover:underline">Annual Meet 2027</Link>
            <span className="mx-2 text-ink-muted">/</span>
            Event information CMS
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-green-950">Programme &amp; event information</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">
            Draft content is visible only here. Publishing updates the public Annual Meet page and the Delegate PWA
            from the same backend records. Unpublished venues, times, contacts, and documents show labelled
            “to be announced” placeholders publicly — never invented details.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/annual-meet-2027#programme" target="_blank" className="rounded-[4px] border border-line bg-white px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-50">
            Public page &rarr;
          </Link>
          <Link href="/annual-meet-2027/delegate/event-info" target="_blank" className="rounded-[4px] border border-line bg-white px-3 py-1.5 text-sm font-medium text-green-900 hover:bg-green-50">
            Delegate view &rarr;
          </Link>
        </div>
      </div>

      <AnnualMeetContentManager initial={{ programme, announcements, documents, infoPages }} />
    </div>
  );
}
