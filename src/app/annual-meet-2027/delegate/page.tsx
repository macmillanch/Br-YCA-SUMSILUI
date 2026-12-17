import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readDelegateContext } from "@/lib/auth/delegate-auth";
import {
  getDelegateNotifications,
  getRegistrationForDelegateAccount,
  getUnreadNotificationCount,
} from "@/lib/delegate-accounts";
import { listLateArrivals } from "@/lib/late-arrivals";
import { DelegateLogoutButton, LateArrivalForm, MarkNotificationReadButton } from "./DelegateActions";

export const metadata: Metadata = {
  title: "Delegate PWA - Central YCA Annual Meet 2027",
  description: "Delegate PWA for Annual Meet 2027 programme, event information, notifications, and late-arrival food-planning requests.",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default async function DelegateHomePage() {
  const ctx = await readDelegateContext();
  if (!ctx) redirect("/annual-meet-2027/delegate-login");

  const { delegate } = ctx;
  const [registration, notifications, unreadCount, lateArrivals] = await Promise.all([
    getRegistrationForDelegateAccount(delegate),
    getDelegateNotifications(delegate._id, 10),
    getUnreadNotificationCount(delegate._id),
    delegate.registrationId
      ? listLateArrivals({ registrationId: delegate.registrationId, page: 1, limit: 5 })
      : Promise.resolve({ items: [], total: 0, page: 1, limit: 5 }),
  ]);

  return (
    <div className="container-page space-y-10 py-12 md:py-16">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-green-700">Central YCA Annual Meet 2027</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight text-green-950">Delegate PWA</h1>
          <p className="mt-2 text-ink-muted">
            Signed in as <strong className="text-green-950">{delegate.delegateName}</strong> ({delegate.username})
          </p>
        </div>
        <DelegateLogoutButton />
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <Link href="/annual-meet-2027/delegate/event-info" className="rounded-2xl border border-line bg-paper p-6 shadow-sm hover:border-green-600">
          <h2 className="font-display text-xl font-semibold text-green-950">Programme &amp; event information</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">Published schedule, venue, travel, guidelines, contacts, documents, and announcements.</p>
        </Link>
        <Link href="/annual-meet-2027/meal-counts" className="rounded-2xl border border-line bg-paper p-6 shadow-sm hover:border-green-600">
          <h2 className="font-display text-xl font-semibold text-green-950">People counted for meals</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">Public food counts. These are not official event attendance figures.</p>
        </Link>
        <Link href="/annual-meet-2027/status" className="rounded-2xl border border-line bg-paper p-6 shadow-sm hover:border-green-600">
          <h2 className="font-display text-xl font-semibold text-green-950">Registration status &amp; QR</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">Check the linked group status and retrieve the official meal QR credential.</p>
        </Link>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
        <h2 className="font-display text-2xl font-semibold text-green-950">Your delegation</h2>
        {registration ? (
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="font-medium text-ink-muted">Group</dt>
              <dd className="mt-1 font-semibold text-green-950">{registration.orgName}</dd>
            </div>
            <div>
              <dt className="font-medium text-ink-muted">Type</dt>
              <dd className="mt-1 font-semibold uppercase text-green-950">{registration.orgType}</dd>
            </div>
            <div>
              <dt className="font-medium text-ink-muted">Registered delegates</dt>
              <dd className="mt-1 font-semibold text-green-950">{registration.memberCount}</dd>
            </div>
            <div>
              <dt className="font-medium text-ink-muted">Status</dt>
              <dd className="mt-1 font-semibold uppercase text-green-950">{registration.status}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            This delegate account is not linked to a registration group yet. Event information and notifications remain
            available; late-arrival requests require a linked group. Please contact the registration office if this looks wrong.
          </p>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-green-950">Notifications</h2>
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-900">{unreadCount} unread</span>
          </div>
          {notifications.length === 0 ? (
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">No notifications yet.</p>
          ) : (
            <ul className="mt-5 space-y-4">
              {notifications.map((notification) => (
                <li key={notification._id.toHexString()} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-green-950">{notification.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{notification.body}</p>
                      <p className="mt-2 text-xs text-ink-muted">{notification.createdAt.toLocaleString()}</p>
                    </div>
                    {!notification.read ? <MarkNotificationReadButton id={notification._id.toHexString()} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
          <h2 className="font-display text-2xl font-semibold text-green-950">Late-arrival food planning</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Tell the kitchen team if delegates will arrive late. Decisions affect food planning only and do not change
            your registered count or meal entitlement.
          </p>
          {registration ? (
            <div className="mt-6">
              <LateArrivalForm />
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
              Link this delegate account to a registration group before submitting a late-arrival request.
            </p>
          )}
          {lateArrivals.items.length > 0 ? (
            <div className="mt-8">
              <h3 className="font-semibold text-green-950">Your recent requests</h3>
              <ul className="mt-3 space-y-3 text-sm">
                {lateArrivals.items.map((request) => (
                  <li key={request.id} className="rounded-xl border border-line p-4">
                    <span className="font-bold uppercase text-green-900">{request.status}</span>
                    <span className="text-ink-muted"> · {request.requestedCount} delegate(s) · {new Date(request.createdAt).toLocaleString()}</span>
                    {request.remarks ? <p className="mt-1 text-ink-muted">Remarks: {request.remarks}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
