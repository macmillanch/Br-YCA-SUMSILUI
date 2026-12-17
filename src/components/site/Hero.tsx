import Image from "next/image";
import { Button } from "@/components/ui/Button";

/**
 * The branch's own words, from Settings, when the office-bearers have written
 * them. Until they have, the line says what this website does — a claim the page
 * can make for itself — rather than a mission statement written on the branch's
 * behalf and marked up as though the branch had issued it.
 *
 * The band bleeds up under the fixed masthead the way Stitch drew it, so the
 * deep forest runs to the top of the viewport and the seal sits in the middle
 * of it. Stitch's hero also carried a three-up strip of institutional figures
 * ("46+ Years", "100% Verified"); those are counts the homepage has to read from
 * the database, so they wait until this component is given the numbers rather
 * than being typed in as decoration.
 */
export function Hero({ introduction }: { introduction: string | null }) {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative -mt-28 w-full overflow-hidden bg-primary text-on-primary"
    >
      {/* Ambient depth, as Stitch composed it: a graded forest field rather
          than a photograph behind the words. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-primary via-primary-container/85 to-primary"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 -top-24 z-10 h-96 w-96 rounded-full bg-secondary/10 blur-3xl"
      />

      <div className="container-page relative z-20 flex flex-col items-center pb-space-3xl pt-44 text-center">
        <div className="mb-space-lg flex flex-col items-center">
          {/* Stitch's own `rounded-full` is a 12px corner, not a circle, so
              the seal sits in a white badge tile — which is what its render
              shows — and the art is contained, never cropped. */}
          <span className="mb-space-md flex h-32 w-32 items-center justify-center rounded-round-card bg-white p-3 shadow-2xl ring-1 ring-white/50 sm:h-40 sm:w-40 sm:p-4 md:h-48 md:w-48">
            <Image
              src="/yca.jpg"
              alt="YCA emblem used by Br. YCA Sumsilui: a lit oil lamp on a red field within a green ring."
              width={512}
              height={512}
              sizes="(max-width: 639px) 104px, (max-width: 767px) 128px, 160px"
              priority
              className="h-full w-full object-contain"
            />
          </span>
        </div>

        <h1
          id="hero-title"
          aria-label="Br. YCA Sumsilui, independent branch of YCA"
          className="mb-space-md max-w-4xl font-display-hero text-display-hero-mobile leading-tight tracking-tight text-on-primary md:text-display-hero"
        >
          <span aria-hidden="true" className="block tracking-[0.28em] sm:tracking-[0.38em]">
            SUMSILUI
          </span>
          <span
            aria-hidden="true"
            className="mt-3 block font-headline-md text-headline-md uppercase tracking-[0.22em] text-on-primary-container"
          >
            Branch YCA
          </span>
        </h1>

        <p className="mb-space-xl max-w-2xl font-body-lg text-body-lg leading-relaxed text-on-primary-container">
          {introduction ??
            "Br. YCA Sumsilui's branch notices, works and accounts appear here as its office-bearers record them."}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-space-md">
          <Button href="/notices" size="lg" variant="inverse">
            Read latest notices
          </Button>
          <Button href="/works" size="lg" variant="ghostInverse">
            See our works
          </Button>
        </div>
      </div>
    </section>
  );
}
