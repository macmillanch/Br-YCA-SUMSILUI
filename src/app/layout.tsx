import type { Metadata } from "next";
import { Inter, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

/**
 * The footer reads the branch's saved settings, so every public page touches
 * MongoDB. Five minutes keeps a saved phone number live without a redeploy
 * and keeps a notice from going stale for long.
 */
export const revalidate = 300;

/**
 * The three faces Stitch's screens are set in: Playfair Display for the
 * headings, Plus Jakarta Sans for prose and interface, Inter for the labels and
 * figures of a ledger. Fetched at build time by `next/font`, so a visitor gets
 * them from this origin instead of waiting on Google.
 */
const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Young Chakma Association — Sumsilui Branch, Mizoram",
    template: "%s | YCA Sumsilui",
  },
  description:
    "The public record of Young Chakma Association, Sumsilui Branch: notices and press releases, ongoing works, photo gallery, and year-by-year finances in public view.",
  applicationName: "YCA Sumsilui",
  metadataBase: new URL("https://yca-sumsilui.example"),
  openGraph: {
    type: "website",
    siteName: "Young Chakma Association — Sumsilui Branch",
    title: "Young Chakma Association — Sumsilui Branch, Mizoram",
    description:
      "Notices, ongoing works, gallery and public financial records of the Sumsilui branch of Young Chakma Association, Mizoram.",
    images: [{ url: "/yca.jpg", width: 1280, height: 1280, alt: "Young Chakma Association emblem" }],
  },
  icons: { icon: "/yca.jpg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${jakarta.variable} ${inter.variable}`}
    >
      <body className="flex min-h-dvh flex-col bg-canvas font-body-md text-body-md text-on-surface antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary"
        >
          Skip to content
        </a>
        <SiteHeader />
        {/* The masthead is fixed, so the page starts below its 112px of strip
            and bar. The hero pulls itself back up to bleed under it. */}
        <main id="main" className="flex-1 pt-28">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
