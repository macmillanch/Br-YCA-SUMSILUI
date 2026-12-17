import type { OrganisingCommittee, OrganisingCommitteeMember } from "@/lib/organising-committee";

export function OrganisingCommitteeSection({ committee }: { committee: OrganisingCommittee | null }) {
  const members = committee?.members ?? [];
  const responsibility = committee?.responsibility ?? "";

  if (members.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-line bg-paper p-8">
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Organising Committee details have not been published yet.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <p className="text-sm leading-relaxed text-ink-muted">{responsibility}</p>
      <ol className="space-y-4">
        {members.map((member: OrganisingCommitteeMember) => (
          <li key={member.positionNumber} className="rounded-xl border border-line bg-white p-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-green-700">
                  Position {member.positionNumber}
                </span>
                <div>
                  <p className="font-semibold text-green-950">{member.title}</p>
                  <p className="font-black text-2xl text-green-900 tracking-tight">{member.name}</p>
                  {member.designation ? (
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{member.designation}</p>
                  ) : (
                    <p className="mt-1 text-sm font-medium text-red-600">
                      Not yet announced
                    </p>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
