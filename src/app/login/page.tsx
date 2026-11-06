import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "@/components/admin/LoginForm";
import { safeReturnPath } from "@/lib/auth/return-path";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { next } = await searchParams;
  // Only ever an address inside the office-bearer area, and never one with
  // anything secret in it: a sign-in is not a way to be sent elsewhere.
  const target = safeReturnPath(next) ?? "/admin";
  const interrupted = target !== "/admin";

  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-sm rounded-[12px] border border-line bg-paper p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/yca.jpg" alt="" width={44} height={44} className="rounded-full" />
          <div>
            <p className="font-display text-lg leading-tight text-green-900">YCA Sumsilui</p>
            <p className="text-xs text-ink-muted">Office-bearer area</p>
          </div>
        </div>

        <h1 className="mb-1 text-xl">Sign in</h1>
        <p className="mb-6 text-sm text-ink-muted">
          {interrupted
            ? "Your session ended. Sign in again to go back to where you were."
            : "This area is for YCA office-bearers only."}
        </p>

        <LoginForm next={target} />
      </div>
    </div>
  );
}
