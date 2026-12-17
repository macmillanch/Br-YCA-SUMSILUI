import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { clearDraft, readDraft, writeDraft } from "@/lib/drafts";

/**
 * A form's own fields, held in the office-bearer's tab as they are typed.
 *
 * The session can end in the middle of a notice, and the words are the part
 * nobody can recover for them. The draft is measured against what the server
 * sent, so an untouched form leaves nothing behind; it is picked up after the
 * first render, so the page the browser paints and the page the server sent
 * still match; and `discardDraft` is what a save calls, because a record that
 * has been written down is no longer something half-typed.
 *
 * Only the fields an office-bearer types belong here. A generated temporary
 * password is never mirrored to the tab, which is why the invitation form holds
 * its own state.
 */
export function useDraftedValues<T extends object>(
  key: string,
  initial: T,
): [T, Dispatch<SetStateAction<T>>, () => void] {
  const [values, setValues] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Picking up a record means putting down the one before it: the same screen
    // shows a notice and the next notice, so a tab that has no draft for this
    // address must show nothing of the last one.
    setValues(readDraft(key, initial) ?? initial);
    setLoaded(true);
    // `initial` is left out of the dependencies on purpose: it is what a draft is
    // measured against, not what replaces it. The server's copy is re-read on a
    // refresh, and the typing wins until a save.
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    // Mirrored on the way in and cleared on the way out, so nothing outlives the
    // typing it stood for: a voucher form that empties itself after a line is
    // entered must not leave that line waiting in the tab.
    if (JSON.stringify(values) === JSON.stringify(initial)) clearDraft(key);
    else writeDraft(key, values);
  }, [key, values, initial, loaded]);

  const discardDraft = useCallback(() => clearDraft(key), [key]);

  return [values, setValues, discardDraft];
}
