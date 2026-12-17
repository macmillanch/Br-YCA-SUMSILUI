"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInAgainUrl } from "@/lib/auth/return-path";

/**
 * The layout that says "your session has ended" is shared by every admin screen,
 * and only the browser knows which one is being looked at. Asking from here means
 * the one sign-in returns the office-bearer to the screen they were on, with
 * whatever they had typed still held in the tab.
 */
export function SignInAgainLink() {
  const pathname = usePathname();
  return (
    <Link href={signInAgainUrl(pathname)} className="text-green-700 underline">
      Sign in again
    </Link>
  );
}
