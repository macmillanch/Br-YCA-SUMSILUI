export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-space-lg shadow-card">
      <h2 className="font-headline-sm text-headline-sm text-primary">{title}</h2>
      <p className="mt-2 max-w-prose font-body-md text-body-md leading-relaxed text-on-surface-variant">
        {body}
      </p>
      {action ? (
        <p className="mt-4 font-label-caps text-label-caps uppercase tracking-wider">
          <a href={action.href} className="text-forest underline decoration-2 underline-offset-4">
            {action.label}
          </a>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Spec §9: when a public read fails, the page keeps its layout and navigation
 * and only the affected section says so. An error page for a photo strip would
 * read as though the branch had closed.
 *
 * `what` is the reader's name for the section, and `many` agrees the verb with
 * it — half the sections are a plural list and half are one thing the branch
 * keeps, and "this notice are temporarily unavailable" is not something to put
 * in front of a member who came for one answer.
 */
export function SectionUnavailable({ what, many = true }: { what: string; many?: boolean }) {
  return (
    <p
      role="status"
      className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-space-lg font-body-md text-body-md text-on-surface-variant shadow-card"
    >
      {what} {many ? "are" : "is"} temporarily unavailable — please try again.
    </p>
  );
}

/**
 * The page opening Stitch gives every interior screen: an eyebrow set as a
 * label chip on the canvas, the page's name in the headline role, and the
 * description in body-lg beneath it — no rule, no background band.
 */
export function PageHeader({
  title,
  description,
  eyebrow,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
}) {
  return (
    <header className="flex flex-col gap-space-sm">
      {eyebrow ? (
        <span className="inline-flex w-fit items-center gap-2 rounded-editorial bg-surface-container px-space-sm py-1">
          <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-primary" />
          <span className="font-label-caps text-label-caps uppercase tracking-wider text-primary">
            {eyebrow}
          </span>
        </span>
      ) : null}
      <h1 className="max-w-4xl font-headline-lg-mobile text-headline-lg-mobile tracking-tight text-primary md:font-headline-lg md:text-headline-lg">
        {title}
      </h1>
      {description ? (
        <p className="max-w-3xl font-body-lg text-body-lg leading-relaxed text-on-surface-variant">
          {description}
        </p>
      ) : null}
    </header>
  );
}
