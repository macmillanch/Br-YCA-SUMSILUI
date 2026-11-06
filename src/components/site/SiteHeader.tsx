import Image from "next/image";
import Link from "next/link";
import { SiteNav } from "@/components/site/SiteNav";
import { PUBLIC_NAV } from "@/lib/nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85">
      <div className="container-page flex items-center gap-3 py-3">
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/yca.jpg"
            alt="Young Chakma Association emblem: a lit oil lamp on a red field inside a green ring."
            width={52}
            height={52}
            priority
            className="h-[52px] w-[52px] shrink-0 rounded-full border border-line object-cover"
          />
          <div className="hidden items-center gap-3 sm:flex ml-2">
            <div className="flex flex-col justify-center leading-none">
              <span className="text-[22px] font-black uppercase tracking-[0.1em] text-green-900 mb-[2px]">
                Sumsilui
              </span>
              <div className="flex w-full justify-between text-[11.5px] font-bold text-ink-muted pl-[2px]">
                <span>B</span><span>R</span><span>A</span><span>N</span><span>C</span><span>H</span>
              </div>
            </div>
            <span className="font-display text-[42px] font-black leading-[0.75] text-green-700">
              YCA
            </span>
          </div>
        </Link>
        <SiteNav links={PUBLIC_NAV} />
      </div>
    </header>
  );
}
