import type { Metadata } from "next";
import Link from "next/link";
import { RegistrationForm } from "./RegistrationForm";

export const metadata: Metadata = {
  title: "Register for Central YCA Annual Meet 2027",
  description: "Registration for participating branch and zonal delegates attending the Central YCA Annual Meet 2027.",
};

export default function AnnualMeetRegistrationPage() {
  return (
    <div className="relative min-h-screen bg-slate-50 pb-20">
      {/* Decorative Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] rounded-full bg-green-200/40 blur-[120px]" />
        <div className="absolute top-[20%] -right-[10%] w-[40%] h-[60%] rounded-full bg-emerald-200/30 blur-[120px]" />
      </div>

      <div className="container-page relative z-10 pt-12 md:pt-16">
        <div className="mb-6">
          <Link
            href="/annual-meet-2027"
            className="inline-flex items-center text-sm font-semibold text-green-700 hover:text-green-500 transition-colors"
          >
            &larr; Back to Event Details
          </Link>
        </div>

        <div className="mx-auto max-w-3xl">
          <div className="text-center mb-10">
            <span className="inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-bold uppercase tracking-widest text-green-800 mb-4 shadow-sm">
              Delegate Registration
            </span>
            <h1 className="font-display text-4xl md:text-5xl font-black text-green-950 tracking-tight">
              Central YCA Annual Meet 2027
            </h1>
            <p className="mt-4 text-lg text-slate-600 max-w-xl mx-auto leading-relaxed">
              Participating branch and zonal delegations are invited to register their official delegates using the form below so the necessary logistics arrangements can be made.
            </p>
          </div>

          <div className="rounded-3xl border border-white bg-white/60 p-8 md:p-12 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.1)] backdrop-blur-xl">
            <RegistrationForm />
          </div>
        </div>
      </div>
    </div>
  );
}
