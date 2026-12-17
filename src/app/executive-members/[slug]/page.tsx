import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getCommittee } from "@/lib/content";

export default async function DesignationBioPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const committee = await getCommittee();

  if (committee.state !== "ready") {
    return notFound();
  }

  // Find the member matching the slug (either by position or name)
  let foundMember = null;
  for (const section of committee.sections) {
    const match = section.members.find((m) => {
      const mSlug = m.position
        ? m.position.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        : m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      return mSlug === slug;
    });
    if (match) {
      foundMember = match;
      break;
    }
  }

  // Also check past officers if not found in current
  if (!foundMember && committee.past) {
    foundMember = committee.past.find((m) => {
      const mSlug = m.position
        ? m.position.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        : m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      return mSlug === slug;
    });
  }

  if (!foundMember) {
    return notFound();
  }

  return (
    <div className="container-page py-12 md:py-20">
      <div className="mb-8">
        <Link
          href="/executive-members"
          className="text-sm font-medium text-green-700 hover:text-green-500 hover:underline"
        >
          &larr; Back to Executive Members
        </Link>
      </div>

      <article className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
        <div className="flex flex-col md:flex-row">
          <div className="bg-green-50 p-8 md:w-1/3 md:shrink-0 md:border-r md:border-line flex flex-col items-center text-center">
            {/* Demo mode fallback photo */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                foundMember.photoUrl ||
                `https://i.pravatar.cc/300?u=${encodeURIComponent(foundMember.name)}`
              }
              alt={foundMember.name}
              className="h-48 w-48 rounded-full border-4 border-white object-cover shadow-md"
            />
            <h1 className="mt-6 font-display text-2xl font-bold text-green-900">
              {foundMember.name}
            </h1>
            {foundMember.position && (
              <p className="mt-2 text-[15px] font-medium text-green-700 uppercase tracking-wider">
                {foundMember.position}
              </p>
            )}
            
            {foundMember.term && (
              <p className="mt-4 rounded-full bg-white px-3 py-1 text-xs font-medium tracking-wide text-ink-muted border border-line">
                Term: {foundMember.term}
              </p>
            )}

            {foundMember.qualification && (
              <p className="mt-3 text-sm text-ink-muted">
                <strong>Qualification:</strong> {foundMember.qualification}
              </p>
            )}
            {foundMember.dateOfBirth && (
              <p className="mt-1 text-sm text-ink-muted">
                <strong>Date of Birth:</strong> {foundMember.dateOfBirth}
              </p>
            )}
          </div>

          <div className="p-8 md:w-2/3">
            <h2 className="text-xl font-semibold text-green-900 border-b border-line pb-3 mb-6">
              Biography
            </h2>
            <div className="prose prose-green max-w-none text-ink-muted leading-relaxed">
              <p className="mb-4">
                <strong>{foundMember.name}</strong> is currently serving as the {foundMember.position || "Executive Member"} for Br. YCA Sumsilui, an independent branch of YCA. 
                With a deep commitment to the community, they have been instrumental in driving the branch's initiatives forward and ensuring that the branch's goals are met with dedication and transparency.
              </p>
              <p className="mb-4">
                Prior to this role, {foundMember.name.split(' ')[0]} was actively involved in various social welfare programs, organizing events and working closely with local members to address the needs of the community. Their vision for the current term focuses on strengthening community bonds, promoting cultural heritage, and ensuring efficient management of branch resources.
              </p>
              <p>
                When not engaged in official duties for Br. YCA Sumsilui, they can often be found participating in local cultural festivals, volunteering for community drives, and spending time with their family.
              </p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
