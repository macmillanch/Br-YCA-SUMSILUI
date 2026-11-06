import { initialsOf } from "@/lib/members";
import type { PublicMember } from "@/lib/content";

/**
 * One person on the committee page. A photograph is the branch's to supply, so
 * a card without one shows the person's initials rather than a stock face — an
 * invented portrait on a page of real names would be worse than a monogram.
 * Contact details reach the card only when that person has agreed to them,
 * which `toPublicMember` has already settled.
 */
export function MemberCard({ member, className = "" }: { member: PublicMember; className?: string }) {
  return (
    <li
      className={`flex h-full flex-col items-center rounded-[12px] border border-line bg-gradient-to-br from-rose-50 via-amber-50 to-emerald-50 p-6 text-center shadow-sm ${className}`}
    >
      {member.photoUrl ? (
        // The address comes from the branch's own upload, whose host is not
        // known at build time, so this stays a plain img until the upload
        // screen fixes the host in `images.remotePatterns`.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={member.photoUrl}
          alt={member.name}
          className="mb-4 h-32 w-32 shrink-0 rounded-full object-cover shadow-sm"
        />
      ) : (
        <span
          aria-hidden="true"
          className="mb-4 grid h-32 w-32 shrink-0 place-items-center rounded-full bg-green-100 font-display text-2xl font-semibold text-green-900 shadow-sm"
        >
          {initialsOf(member.name)}
        </span>
      )}
      <h3 className="text-[17px] font-medium leading-snug text-green-900">{member.name}</h3>
      {member.position ? <p className="mt-1 text-sm text-ink-muted">{member.position}</p> : null}
      {member.qualification ? <p className="mt-1 text-xs text-ink-muted">{member.qualification}</p> : null}
      <p className="mt-2 text-xs uppercase tracking-[0.1em] text-ink-muted">
        {member.term ?? "Term not published"}
      </p>

      {member.phone || member.email ? (
        <ul className="mt-3 space-y-1 text-sm">
          {member.phone ? (
            <li>
              <a
                href={`tel:${member.phone.replace(/[^+\d]/g, "")}`}
                className="text-green-700 hover:text-green-500"
              >
                {member.phone}
              </a>
            </li>
          ) : null}
          {member.email ? (
            <li>
              <a
                href={`mailto:${member.email}`}
                className="break-all text-green-700 hover:text-green-500"
              >
                {member.email}
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}
