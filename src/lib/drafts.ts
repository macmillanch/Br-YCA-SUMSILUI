/**
 * What an office-bearer has typed but not saved is kept in their own tab, not on
 * the server: the session can end in the middle of a notice, and the words are
 * the one thing that has to be there when they sign in again. `sessionStorage`
 * is the only place that is per-tab, dies with the tab, and is never sent to the
 * branch — so a shared office computer holds nobody's half-written record after
 * the window closes.
 */
const PREFIX = "yca:draft:";

/** A new record and a stored one are different drafts of different things. */
export function draftKey(resource: string, id: string | null | undefined): string {
  return `${resource}:${id ?? "new"}`;
}

function tab(): Storage | null {
  return typeof globalThis.sessionStorage === "undefined" ? null : globalThis.sessionStorage;
}

/**
 * The draft, filled up with whatever the screen's own fields default to, so a
 * record that gained a column since the draft was written still arrives whole.
 * `null` means there is nothing to pick up, which is not the same as an empty
 * draft: the caller leaves what the server sent alone.
 */
export function readDraft<T extends object>(key: string, base: T): T | null {
  const store = tab();
  if (!store) return null;
  const raw = store.getItem(PREFIX + key);
  if (raw === null) return null;
  try {
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return null;
    return { ...base, ...(stored as Partial<T>) };
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: unknown): void {
  const store = tab();
  if (!store) return;
  try {
    store.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // A tab that will not hold the draft — private mode, or a notice body past
    // its quota — still lets the record be typed and saved.
  }
}

export function clearDraft(key: string): void {
  tab()?.removeItem(PREFIX + key);
}

/** An explicit sign-out leaves no half-written record behind in the tab. */
export function clearEveryDraft(): void {
  const store = tab();
  if (!store) return;
  const names: string[] = [];
  for (let at = 0; at < store.length; at += 1) {
    const name = store.key(at);
    if (name?.startsWith(PREFIX)) names.push(name);
  }
  for (const name of names) store.removeItem(name);
}
