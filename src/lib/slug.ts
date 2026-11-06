/**
 * A web address is the only part of a notice an editor cannot take back once it
 * has been shared on WhatsApp, so the slug is derived from the title and then
 * owned by the editor: derived once, editable afterwards, never changed
 * automatically under their feet.
 */

export const SLUG_MAX_LENGTH = 60;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSlug(value: string): boolean {
  return value.length > 0 && value.length <= SLUG_MAX_LENGTH && SLUG.test(value);
}

/** Characters a URL can carry without percent-encoding. */
function keepAscii(text: string): string {
  let out = "";
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x7f) out += character;
  }
  return out;
}

/** Lowercase ASCII words joined by single hyphens; empty when nothing qualifies. */
export function slugFromTitle(title: string): string {
  return keepAscii(title.normalize("NFKD"))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/^-+|-+$/g, "");
}

/**
 * Whether the address has been taken over by the editor: one still empty, or
 * still what the title produces, follows the title as it is typed; anything else
 * is their own, and a later change of title must not write over it.
 *
 * This is read from the two boxes as they stand rather than remembered from when
 * the screen first loaded, which is what lets an address come back out of the
 * tab holding the same ownership it had when it was written there.
 */
export function slugTypedByHand(slug: string, title: string): boolean {
  return slug !== "" && slug !== slugFromTitle(title);
}
