import Link from "next/link";
import { PUBLIC_NAV } from "@/lib/nav";
import { getSettings, type SettingsValues } from "@/lib/settings";

/**
 * A cold Atlas cluster must not take the whole page with it: the shell and the
 * section links still render, and only the contact column reports the failure.
 * Falling back to blank defaults instead would read as "this branch has never
 * published a phone number", which is a different claim from the truth.
 */
async function loadSettings(): Promise<SettingsValues | null> {
  try {
    return await getSettings();
  } catch (error) {
    console.error("footer settings unavailable", error);
    return null;
  }
}

export async function SiteFooter() {
  const settings = await loadSettings();
  const address = settings
    ? [settings.addressLine, settings.district, settings.state].filter(Boolean).join(", ")
    : "";

  return (
    <footer className="mt-16 bg-green-950 text-white relative overflow-hidden border-t-4 border-green-700">
      {/* Subtle decorative background gradient */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-green-800/30 blur-[100px] rounded-full pointer-events-none" />

      <div className="container-page relative z-10 grid gap-6 py-5 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          {/* Custom Typographic Logo (Dark Mode) */}
          <div className="flex items-center gap-2 mb-2">
            <div className="flex flex-col justify-center leading-none">
              <span className="text-[14px] font-black uppercase tracking-[0.1em] text-green-50 mb-[2px]">
                Sumsilui
              </span>
              <div className="flex w-full justify-between text-[8px] font-bold text-green-300/70 pl-[2px]">
                <span>B</span><span>R</span><span>A</span><span>N</span><span>C</span><span>H</span>
              </div>
            </div>
            <span className="font-display text-[26px] font-black leading-[0.75] text-white">
              YCA
            </span>
          </div>

          {settings?.registrationNo ? (
            <p className="text-[10px] font-semibold tracking-widest text-green-400 uppercase">Reg. No. {settings.registrationNo}</p>
          ) : null}
          <p className="mt-2 max-w-prose text-[11px] leading-5 text-white/70">
            The branch publishes its notices, works, and accounts in public view so that any member
            can see what has been decided, what has been built, and what has been spent.
          </p>
        </div>

        <nav aria-label="Footer Navigation">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-green-400">Sections</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
            {PUBLIC_NAV.map((item) => (
              <li key={item.href}>
                <Link 
                  href={item.href} 
                  className="text-white/70 transition-colors hover:text-white hover:underline underline-offset-2"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-green-400">Contact & Address</p>
          {settings ? (
            <div className="mt-2 space-y-1 text-[11px] text-white/70">
              {address ? <address className="not-italic leading-relaxed">{address}</address> : null}
              {settings.phone ? <p>Phone: <span className="text-white">{settings.phone}</span></p> : null}
              {settings.email ? (
                <p>
                  <a href={`mailto:${settings.email}`} className="transition-colors hover:text-white hover:underline underline-offset-2">
                    {settings.email}
                  </a>
                </p>
              ) : null}
              {settings.facebookUrl ? (
                <p className="pt-1">
                  <a
                    href={settings.facebookUrl}
                    rel="me noreferrer"
                    target="_blank"
                    className="inline-flex items-center gap-1 font-medium text-green-300 transition-colors hover:text-green-200 hover:underline underline-offset-2"
                  >
                    Follow us on Facebook &rarr;
                  </a>
                </p>
              ) : null}
              {!settings.phone && !settings.email && !address ? (
                <p className="text-white/50">Contact details not published yet.</p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-[11px] text-white/50">
              Details are temporarily unavailable — please try again.
            </p>
          )}
        </div>
      </div>

      <div className="relative z-10 border-t border-white/10 bg-red-700">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-3 text-[10px] text-white/90 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {settings?.branchName ?? "Young Chakma Association"}.
            {settings?.footerNote ? ` ${settings.footerNote}` : " All rights reserved."}
          </p>
          <p className="flex items-center gap-2 font-medium tracking-wide">
            <span className="text-white/80">Made By</span>
            <span className="font-bold text-white">
              M3 and <span className="font-display tracking-[0.2em] text-green-300">NABIN</span> Antity
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
