import { Button } from "@/components/ui/Button";

/**
 * The branch's own words, from Settings, when the office-bearers have written
 * them. Until they have, the line says what this website does — a claim the page
 * can make for itself — rather than a mission statement written on the branch's
 * behalf and marked up as though the branch had issued it.
 */
export function Hero({ introduction }: { introduction: string | null }) {
  return (
    <section 
      aria-labelledby="hero-title" 
      className="relative border-b border-line bg-green-950 text-white overflow-hidden"
    >
      {/* Background Image with Overlays */}
      <div className="absolute inset-0 z-0">
        <img
          src="/yca_hero_bg.jpg"
          alt="Members Group Photo Background"
          className="h-full w-full object-cover object-center"
        />
        {/* Gradient overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-green-950 via-green-950/80 to-transparent sm:w-1/2"></div>
        <div className="absolute inset-0 bg-black/10"></div>
      </div>

      <div className="container-page relative z-10 py-16 md:py-24 lg:py-32">
        <div className="max-w-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-green-100/90">
            Est. 1978 &middot; Mizoram
          </p>
          <h1
            id="hero-title"
            className="mt-4 font-display text-[32px] leading-[1.1] text-white sm:text-5xl md:text-6xl drop-shadow-md"
          >
            Young Chakma Association
            <span className="mt-3 block text-lg font-medium text-green-100 sm:text-xl drop-shadow-sm">
              Sumsilui Branch &middot; Mizoram
            </span>
          </h1>
          <p className="mt-6 max-w-prose text-lg leading-relaxed text-green-50 drop-shadow-sm">
            {introduction ??
              "The branch's notices, works and accounts appear here as its office-bearers record them."}
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Button href="/notices" size="lg" variant="inverse" className="shadow-lg">
              Read latest notices
            </Button>
            <Button 
              href="/works" 
              size="lg" 
              className="bg-white/10 text-white hover:bg-white/20 backdrop-blur-md border border-white/20 shadow-lg transition-colors"
            >
              See our works
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
