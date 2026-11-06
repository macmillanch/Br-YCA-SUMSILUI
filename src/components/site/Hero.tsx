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
          <span className="mb-space-md flex h-24 w-24 items-center justify-center rounded-round-card bg-surface-container-lowest p-2 shadow-2xl">
            <Image
              src="/yca.jpg"
              alt="Official seal of the Young Chakma Association, Mizoram: a lit oil lamp on a red field within a green ring."
              width={88}
              height={88}
              priority
              className="h-full w-full object-contain"
            />
          </span>
          <span className="inline-flex items-center gap-2 rounded-round-card bg-on-primary/10 px-space-md py-1.5 backdrop-blur-md">
            <span
              aria-hidden
              className="inline-block h-2 w-2 rounded-full bg-secondary-fixed"
            />
            <span className="font-label-caps text-label-caps uppercase tracking-wider text-on-primary">
              Young Chakma Association · Sumsilui Branch · Estd. 1978
            </span>
          </span>
        </div>

        <h1
          id="hero-title"
          className="mb-space-md max-w-4xl font-display-hero text-display-hero-mobile leading-tight tracking-tight text-on-primary md:text-display-hero"
        >
          Young Chakma Association
          <span className="mt-3 block font-headline-md text-headline-md text-on-primary-container">
            Sumsilui Branch · Mizoram
          </span>
        </h1>

        <p className="mb-space-xl max-w-2xl font-body-lg text-body-lg leading-relaxed text-on-primary-container">
          {introduction ??
            "The branch's notices, works and accounts appear here as its office-bearers record them."}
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
