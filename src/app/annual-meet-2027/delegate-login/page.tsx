import type { Metadata } from "next";
import Link from "next/link";
import { DelegateLoginForm } from "../delegate/DelegateActions";

export const metadata: Metadata = {
  title: "Delegate Sign-in - Central YCA Annual Meet 2027",
  description: "Sign in to the Annual Meet 2027 Delegate PWA for programme, event information, notifications, and food-planning requests.",
  robots: { index: false },
};

export default function DelegateLoginPage() {
  return (
    <div className="container-page max-w-xl py-12 md:py-16">
      <Link href="/annual-meet-2027" className="text-sm font-semibold text-green-700 hover:underline">
        &larr; Central YCA Annual Meet 2027
      </Link>
      <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-green-950">Delegate sign-in</h1>
      <p className="mt-3 leading-relaxed text-ink-muted">
        Use the delegate account issued for Annual Meet 2027 to open the Delegate PWA. Published programme and event
        information are also available without signing in.
      </p>
      <div className="mt-8 rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
        <DelegateLoginForm />
      </div>
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
        <Link href="/annual-meet-2027#programme" className="text-green-800 hover:underline">
          View published programme
        </Link>
        <Link href="/annual-meet-2027/status" className="text-green-800 hover:underline">
          Check registration status
        </Link>
      </div>
    </div>
  );
}
