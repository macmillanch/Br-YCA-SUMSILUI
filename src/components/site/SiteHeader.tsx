import Image from "next/image";
import Link from "next/link";
import { SiteNav } from "@/components/site/SiteNav";
import { PUBLIC_NAV } from "@/lib/nav";
import { getSettings, type SettingsValues } from "@/lib/settings";

/**
 * The strip carries facts the branch has published, so it reads them from
 * Settings the same way the footer does. A cold cluster or a paused Atlas
 * instance must not take the navigation with it: the shell still renders and
 * the contact half of the strip says what is missing instead of inventing a
 * phone number that looks plausible.
 */
async function loadSettings(): Promise<SettingsValues | null> {
  try {
    return await getSettings();
  } catch (error) {
    console.error("header settings unavailable", error);
    return null;
  }
}

/**
 * Stitch's institutional masthead, in two bands: a thin label strip carrying
 * the identity line and the office entrance, then a hairline nav bar holding
 * the seal, the wordmark, the site's own routes and the one ask — contribute.
 *
 * The links are the repository's routes, not the dead anchors the mock-up
 * stood in for them, and the seal is the repository's YCA emblem asset
 * (`/yca.jpg`) rather than the placeholder avatar Stitch had in its place.
 */
export async function SiteHeader() {
  const settings = await loadSettings();

  const identity = [
    "Br. YCA Sumsilui",
    "Independent branch of YCA · Mizoram",
    settings?.branchFoundedYear ? `Estd. ${settings.branchFoundedYear}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const hasContact = Boolean(settings?.email || settings?.phone);

  return (
    <header className="fixed top-0 left-0 z-50 w-full bg-surface-container-lowest shadow-header">
      <div className="w-full border-b border-outline-variant/30 bg-surface-container-low">
        <div className="container-page flex h-8 items-center justify-between gap-space-md font-label-caps text-label-caps uppercase text-on-surface-variant">
          <span className="flex min-w-0 items-center gap-space-xs">
            <span
              aria-hidden
              className="mr-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-secondary"
            />
            <span className="truncate">{identity}</span>
          </span>

          <span className="flex shrink-0 items-center gap-space-lg">
            {settings?.email ? (
              <a
                href={`mailto:${settings.email}`}
                className="lowercase transition-colors hover:text-primary"
              >
                {settings.email}
              </a>
            ) : null}
            {settings?.phone ? <span>Helpline: {settings.phone}</span> : null}
            {settings && !hasContact ? <span>Contact not published yet</span> : null}
            <Link
              href="/admin"
              className="flex items-center gap-1 font-bold text-primary transition-colors hover:text-forest"
            >
              <svg
                aria-hidden
                focusable="false"
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3Z" />
              </svg>
              Admin Portal
            </Link>
          </span>
        </div>
      </div>

      <div className="w-full border-b border-outline-variant/40 bg-surface-container-lowest">
        <div className="container-page flex h-20 items-center justify-between gap-space-md">
          <Link href="/" aria-label="Br. YCA Sumsilui, independent branch of YCA" className="flex shrink-0 items-center gap-space-sm">
            <Image
              src="/yca.jpg"
              alt="YCA emblem used by Br. YCA Sumsilui: a lit oil lamp on a red field within a green ring, lettered YOUNG CHAKMA ASSOCIATION · MIZORAM."
              width={96}
              height={96}
              sizes="48px"
              priority
              className="h-12 w-12 shrink-0 rounded-round-card bg-white object-contain"
            />
            <span className="flex flex-col" aria-hidden="true">
              <span className="font-title-editorial text-title-editorial leading-tight tracking-[0.18em] text-primary">
                SUMSILUI
              </span>
              <span className="font-label-caps text-[10px] uppercase tracking-[0.24em] text-on-surface-variant">
                Branch YCA
              </span>
            </span>
          </Link>

          <SiteNav links={PUBLIC_NAV} />

          <div className="hidden shrink-0 items-center gap-space-sm lg:flex">
            <Link
              href="/donate"
              className="rounded-lg bg-primary-container px-space-md py-2 font-label-caps text-label-caps uppercase tracking-wider text-on-primary shadow-sm transition-colors hover:bg-primary"
            >
              Contribute / Donate
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
