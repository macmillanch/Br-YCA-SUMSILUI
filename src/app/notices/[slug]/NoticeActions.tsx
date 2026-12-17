"use client";

import { useEffect, useState } from "react";

/**
 * Citation copy row for the notice detail page. This must be a Client
 * Component: the page itself is a Server Component, and neither an inline
 * `onClick` handler nor `window.location` is available there.
 */
export function CitationCopy() {
  const [url, setUrl] = useState("");

  useEffect(() => {
    setUrl(window.location.href);
  }, []);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
      <input
        readOnly
        value={url}
        className="flex-1 px-space-md py-2 border border-border-strong rounded-lg font-data-mono text-data-mono text-muted shadow-sm focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
      />
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-space-md py-2 font-label-caps text-label-caps uppercase text-on-primary shadow-sm hover:bg-primary-container"
        onClick={() => {
          if (typeof navigator?.clipboard?.writeText === "function") {
            navigator.clipboard.writeText(window.location.href);
          }
        }}
      >
        Copy URL
      </button>
    </div>
  );
}

/** Print action for the notice detail page (Client Component; see above). */
export function PrintDispatchButton() {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-surface-container-lowest px-space-md py-2 font-label-caps text-label-caps uppercase text-forest hover:bg-surface-container hover:text-forest-deep"
      onClick={() => {
        if (typeof window !== "undefined" && typeof window.print === "function") {
          window.print();
        }
      }}
    >
      <span aria-hidden>Print Dispatch</span>
    </button>
  );
}
