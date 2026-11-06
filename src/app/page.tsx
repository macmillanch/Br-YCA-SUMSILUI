import { ContactSection } from "@/components/site/ContactSection";
import { FinanceSummary } from "@/components/site/FinanceSummary";
import { GalleryStrip } from "@/components/site/GalleryStrip";
import { Hero } from "@/components/site/Hero";
import { NoticeCard } from "@/components/site/NoticeCard";
import { SectionUnavailable } from "@/components/site/EmptyState";
import { ProjectCard } from "@/components/site/ProjectCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getHomepageContent } from "@/lib/content";

import Link from "next/link";

export const revalidate = 300;

export default async function HomePage() {
  const content = await getHomepageContent();

  return (
    <>
      {/* Annual Meet Announcement Banner (Below Header) */}
      <div className="bg-gradient-to-r from-green-700 to-emerald-600 border-b border-green-800">
        <div className="container-page">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-3 text-white">
            <div className="flex items-center gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
              </span>
              <div className="flex items-center gap-3">
                <span className="text-4xl font-black italic tracking-tighter text-red-400">2027</span>
                <div className="flex flex-col justify-center gap-0.5">
                  <h2 className="text-lg font-black leading-none tracking-widest text-white uppercase">ANNUAL MEET</h2>
                  <p className="text-[11px] font-bold uppercase tracking-[0.8em] text-green-200">Central YCA</p>
                </div>
              </div>
            </div>
            <Link 
              href="/annual-meet-2027"
              className="shrink-0 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-green-800 shadow-sm transition-colors hover:bg-green-50"
            >
              View Details &rarr;
            </Link>
          </div>
        </div>
      </div>

      <Hero introduction={content.introduction} />

      <div className="relative overflow-hidden bg-slate-50 pb-24 pt-16">
        {/* Decorative dynamic blobs */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-[10%] -left-[10%] h-[600px] w-[600px] rounded-full bg-green-200/40 blur-[120px]" />
          <div className="absolute top-[40%] -right-[10%] h-[700px] w-[700px] rounded-full bg-emerald-200/40 blur-[120px]" />
          <div className="absolute bottom-0 left-[20%] h-[500px] w-[800px] rounded-full bg-blue-100/40 blur-[120px]" />
        </div>

        <div className="container-page relative z-10 space-y-24 md:space-y-32">
          {/* NOTICES SECTION */}
          <section aria-labelledby="notices-heading" className="group">
            <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div>
                <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-green-100/80 px-3 py-1 text-xs font-bold uppercase tracking-widest text-green-700 shadow-sm ring-1 ring-green-200">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75"></span>
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-green-600"></span>
                  </span>
                  What is happening
                </span>
                <h2 id="notices-heading" className="font-display text-4xl font-black tracking-tight text-slate-900 md:text-5xl">Latest Notices</h2>
                <p className="mt-4 max-w-2xl text-lg text-slate-600">Meeting notices, announcements and press releases issued by the branch.</p>
              </div>
              <Link href="/notices" className="hidden shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-green-700 shadow-sm ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-green-300 md:inline-flex">
                View all notices &rarr;
              </Link>
            </div>
            
            {content.notices.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2">
                {content.notices.map((notice) => (
                  <div key={notice.slug} className="transition-transform duration-300 hover:-translate-y-1">
                    <NoticeCard notice={notice} />
                  </div>
                ))}
              </div>
            ) : content.noticesUnavailable ? (
              <div className="mt-6"><SectionUnavailable what="Notices" /></div>
            ) : (
              <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-500 backdrop-blur-sm">
                No notices have been published yet.
              </p>
            )}
            
            <Link href="/notices" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-green-700 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-green-50 md:hidden">
              View all notices &rarr;
            </Link>
          </section>

          {/* ONGOING WORKS SECTION */}
          <section aria-labelledby="works-heading">
            <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div>
                <span className="mb-3 inline-block rounded-full bg-amber-100/80 px-3 py-1 text-xs font-bold uppercase tracking-widest text-amber-700 shadow-sm ring-1 ring-amber-200">
                  What has been done
                </span>
                <h2 id="works-heading" className="font-display text-4xl font-black tracking-tight text-slate-900 md:text-5xl">Ongoing Works</h2>
                <p className="mt-4 max-w-2xl text-lg text-slate-600">Tracking what was sanctioned, what was paid out, and the site's latest progress.</p>
              </div>
              <Link href="/works" className="hidden shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-amber-700 shadow-sm ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-amber-300 md:inline-flex">
                View all works &rarr;
              </Link>
            </div>
            
            {content.projects.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {content.projects.map((project) => (
                  <div key={project.slug} className="transition-transform duration-300 hover:-translate-y-1">
                    <ProjectCard project={project} />
                  </div>
                ))}
              </div>
            ) : content.projectsUnavailable ? (
              <div className="mt-6"><SectionUnavailable what="Works" /></div>
            ) : (
              <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-500 backdrop-blur-sm">
                No work is under way on this site yet.
              </p>
            )}
            
            <Link href="/works" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-amber-700 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-amber-50 md:hidden">
              View all works &rarr;
            </Link>
          </section>

          {/* FINANCE SECTION */}
          <section aria-labelledby="finance-heading" className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-white/40 p-8 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.1)] backdrop-blur-xl md:p-12 lg:p-16">
            <div className="absolute top-0 right-0 -mr-20 -mt-20 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl"></div>
            <div className="relative z-10">
              <span className="mb-3 inline-block rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-bold uppercase tracking-widest text-emerald-700 shadow-sm ring-1 ring-emerald-200">
                Where the money went
              </span>
              <h2 id="finance-heading" className="font-display text-3xl font-black tracking-tight text-slate-900 md:text-4xl">Financial Transparency</h2>
              <p className="mt-3 max-w-2xl text-base text-slate-600 mb-8">The current year at a glance, directly from the treasurer's ledger.</p>
              
              <div className="rounded-2xl bg-white/80 p-2 shadow-sm ring-1 ring-slate-200/50 backdrop-blur-md">
                <div className="bg-white rounded-xl p-4 md:p-6">
                  <FinanceSummary {...content.finance} />
                </div>
              </div>
            </div>
          </section>

          {/* GALLERY SECTION */}
          <section aria-labelledby="gallery-heading">
            <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
              <div>
                <span className="mb-3 inline-block rounded-full bg-blue-100/80 px-3 py-1 text-xs font-bold uppercase tracking-widest text-blue-700 shadow-sm ring-1 ring-blue-200">
                  In pictures
                </span>
                <h2 id="gallery-heading" className="font-display text-4xl font-black tracking-tight text-slate-900 md:text-5xl">From the Branch</h2>
              </div>
              <Link href="/gallery" className="hidden shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-blue-700 shadow-sm ring-1 ring-slate-200 transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-blue-300 md:inline-flex">
                View gallery &rarr;
              </Link>
            </div>
            
            <div
              className={
                content.photos.length > 0
                  ? "rounded-2xl overflow-hidden shadow-lg ring-1 ring-slate-200/50 transition-shadow hover:shadow-xl"
                  : undefined
              }
            >
              <GalleryStrip photos={content.photos} unavailable={content.photosUnavailable} />
            </div>
            
            <Link href="/gallery" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-blue-700 shadow-sm ring-1 ring-slate-200 transition-all hover:bg-blue-50 md:hidden">
              View gallery &rarr;
            </Link>
          </section>

          {/* CONTACT SECTION */}
          <section aria-labelledby="contact-heading" className="rounded-[2rem] border border-slate-200/60 bg-white p-8 shadow-xl md:p-12 lg:p-16">
            <div className="mb-10 text-center">
              <h2 id="contact-heading" className="font-display text-4xl font-black tracking-tight text-slate-900 md:text-5xl">Get in Touch</h2>
              <p className="mt-4 text-lg text-slate-500">Reach out to the branch office bearers.</p>
            </div>
            <ContactSection
              contact={content.contact}
              unavailable={content.contactUnavailable}
            />
          </section>
        </div>
      </div>
    </>
  );
}
