import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Registration received - Central YCA Annual Meet 2027",
  description: "Your delegation's registration has been received.",
};

export default function RegistrationSuccessPage() {
  return (
    <div className="relative min-h-screen bg-slate-50 flex items-center justify-center py-20">
      {/* Decorative Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] rounded-full bg-green-200/40 blur-[120px]" />
        <div className="absolute top-[20%] -right-[10%] w-[40%] h-[60%] rounded-full bg-emerald-200/30 blur-[120px]" />
      </div>

      <div className="container-page relative z-10 mx-auto max-w-xl">
        <div className="rounded-3xl border border-white bg-white/60 p-10 md:p-14 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.1)] backdrop-blur-xl text-center">
          
          <div className="mx-auto mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-green-100/50">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-green-600 to-emerald-400 text-white shadow-lg">
              <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>

          <h1 className="font-display text-3xl md:text-4xl font-black text-green-950 tracking-tight mb-4">
            Registration received!
          </h1>
          
          <p className="text-lg text-slate-600 leading-relaxed mb-10">
            Thank you for registering your delegation for the <strong>Central YCA Annual Meet 2027</strong>.
            The office has your contact details and will confirm the delegation before the meet.
            If anything changes, reply to the number published on the contact page.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link 
              href="/annual-meet-2027" 
              className="rounded-xl border border-green-200 bg-green-50 px-6 py-3.5 text-sm font-bold text-green-800 transition-all hover:bg-green-100"
            >
              Back to Event Details
            </Link>
            <Link 
              href="/" 
              className="rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 px-6 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:scale-[1.02] hover:shadow-lg"
            >
              Return to Homepage
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
