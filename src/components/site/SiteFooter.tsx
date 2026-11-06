import Image from "next/image";
import Link from "next/link";
import { FOOTER_GROUPS, PUBLIC_NAV } from "@/lib/nav";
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

/**
 * Stitch's civic footer: one deep-forest field, the seal and a short account of
 * what the branch publishes on the left, four grouped columns of real routes,
 * and a hairline above the colophon. No gradients, no blur — the depth comes
 * from the single dark band against the warm canvas above it.
 */
export async function SiteFooter() {
  const settings = await loadSettings();
  const address = settings
    ? [settings.addressLine, settings.district, settings.state].filter(Boolean).join(", ")
    : "";

  const columns = [
    { title: "Sections", links: PUBLIC_NAV },
    ...FOOTER_GROUPS,
  ];

  return (
    <footer className="w-full border-t border-primary-container bg-primary text-on-primary">
      <div className="container-page pb-space-xl pt-space-2xl">
        <div className="grid grid-cols-12 gap-gutter">
          <div className="col-span-12 pr-space-lg md:col-span-4">
            <div className="mb-space-md flex items-center gap-space-sm">
              <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-surface-container-lowest p-1">
                <Image
                  src="/yca.jpg"
                  alt="Official seal of the Young Chakma Association, Mizoram."
                  width={40}
                  height={40}
                  className="h-full w-full rounded-full object-cover"
                />
              </span>
              <span className="flex flex-col">
                <span className="font-title-editorial text-title-editorial leading-tight text-on-primary">
                  BR. YCA SUMSILUI
                </span>
                <span className="font-label-caps text-[10px] uppercase tracking-wider text-on-primary-container">
                  Young Chakma Association
                </span>
              </span>
            </div>

            <p className="mb-space-md font-body-sm text-body-sm leading-relaxed text-on-primary-container">
              {settings?.missionText ||
                "The branch publishes its notices, works, and accounts in public view so that any member can see what has been decided, what has been built, and what has been spent."}
            </p>

            <div className="space-y-1 font-label-caps text-label-caps uppercase text-on-primary-container">
              {settings?.registrationNo ? <p>Reg. No. {settings.registrationNo}</p> : null}
              {address ? <p>Headquarters: {address}</p> : null}
            </div>
          </div>

          {columns.map((column) => (
            <nav
              key={column.title}
              aria-label={column.title}
              className="col-span-6 md:col-span-2"
            >
              <h3 className="mb-space-md font-label-caps text-label-caps uppercase tracking-wider text-primary-fixed">
                {column.title}
              </h3>
              <ul className="space-y-space-xs font-body-sm text-body-sm text-on-primary-container">
                {column.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="transition-colors hover:text-on-primary"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="col-span-12 md:col-span-2">
            <h3 className="mb-space-md font-label-caps text-label-caps uppercase tracking-wider text-primary-fixed">
              Contact
            </h3>
            {settings ? (
              <div className="space-y-1 font-body-sm text-body-sm text-on-primary-container">
                {settings.email ? (
                  <p>
                    <a
                      href={`mailto:${settings.email}`}
                      className="transition-colors hover:text-on-primary"
                    >
                      {settings.email}
                    </a>
                  </p>
                ) : null}
                {settings.phone ? (
                  <p className="font-data-mono text-data-mono">{settings.phone}</p>
                ) : null}
                {settings.whatsappNumber ? (
                  <p className="font-data-mono text-data-mono">WhatsApp: {settings.whatsappNumber}</p>
                ) : null}
                {settings.facebookUrl ? (
                  <p className="pt-1">
                    <a
                      href={settings.facebookUrl}
                      rel="me noreferrer"
                      target="_blank"
                      className="font-medium text-secondary-fixed transition-colors hover:text-on-primary"
                    >
                      Follow us on Facebook &rarr;
                    </a>
                  </p>
                ) : null}
                {!settings.phone && !settings.email && !address ? (
                  <p className="text-on-primary-container/80">Contact details not published yet.</p>
                ) : null}
              </div>
            ) : (
              <p className="font-body-sm text-body-sm text-on-primary-container/80">
                Details are temporarily unavailable — please try again.
              </p>
            )}
          </div>
        </div>

        <div className="mt-space-2xl flex flex-col items-center justify-between gap-space-sm border-t border-primary-container pt-space-md font-label-caps text-label-caps text-on-primary-container md:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {settings?.branchName ?? "Young Chakma Association"}.
            {settings?.footerNote ? ` ${settings.footerNote}` : " All rights reserved."}
          </p>
          <p className="flex items-center gap-2 font-medium tracking-wide">
            <span className="text-on-primary-container">Made By</span>
            <span className="font-bold text-on-primary">
              M3 and <span className="font-display tracking-[0.2em] text-secondary-fixed">NABIN</span>{" "}
              Antity
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
