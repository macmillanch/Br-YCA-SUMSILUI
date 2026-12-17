import { afterEach, beforeEach, describe, expect, it, test } from "vitest";

import { clearDraft, clearEveryDraft, draftKey, readDraft, writeDraft } from "@/lib/drafts";

/**
 * The office-bearer's own browser keeps the tab's storage; this stands in for
 * it in a test run that has no browser. Node leaves `sessionStorage` undefined,
 * so the module's guard for that case is reachable too (see the last test).
 */
function useStorage(): Map<string, string> {
  const stored = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => {
        stored.set(key, value);
      },
      removeItem: (key: string) => {
        stored.delete(key);
      },
      key: (index: number) => [...stored.keys()][index] ?? null,
      get length() {
        return stored.size;
      },
    },
  });
  return stored;
}

function dropStorage() {
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: undefined,
  });
}

type NoticeDraft = { titleEn: string; bodyEn: string; kind: string };

const BASE: NoticeDraft = { titleEn: "", bodyEn: "", kind: "notice" };

beforeEach(() => dropStorage());
afterEach(() => dropStorage());

describe("draftKey", () => {
  test("a new record and a stored one never share a draft", () => {
    expect(draftKey("notice", null)).toBe("notice:new");
    expect(draftKey("notice", "649f2c")).toBe("notice:649f2c");
    expect(draftKey("member", "649f2c")).toBe("member:649f2c");
    expect(draftKey("notice", null)).not.toBe(draftKey("notice", "649f2c"));
  });
});

describe("writeDraft", () => {
  it("keeps the draft under the branch's own prefix, so nothing else in the tab is touched", () => {
    const stored = useStorage();
    writeDraft(draftKey("notice", null), { ...BASE, titleEn: "Diya Festival" });
    expect([...stored.keys()]).toEqual(["yca:draft:notice:new"]);
  });

  it("survives a browser that refuses the write, because the form itself still works", () => {
    const stored = useStorage();
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      value: {
        ...stored,
        setItem: () => {
          throw new Error("quota");
        },
      },
    });
    expect(() => writeDraft(draftKey("notice", null), { ...BASE, titleEn: "Diya Festival" })).not.toThrow();
  });
});

describe("readDraft", () => {
  it("says there is no draft when nothing was written", () => {
    useStorage();
    expect(readDraft(draftKey("notice", null), BASE)).toBeNull();
  });

  it("hands back what the office-bearer had typed", () => {
    useStorage();
    writeDraft(draftKey("notice", null), { ...BASE, titleEn: "Diya Festival", kind: "press_release" });
    expect(readDraft(draftKey("notice", null), BASE)).toEqual({
      titleEn: "Diya Festival",
      bodyEn: "",
      kind: "press_release",
    });
  });

  it("fills in a field the record gained after the draft was written", () => {
    const stored = useStorage();
    stored.set("yca:draft:notice:new", JSON.stringify({ titleEn: "Diya Festival" }));
    expect(readDraft(draftKey("notice", null), BASE)?.bodyEn).toBe("");
    expect(readDraft(draftKey("notice", null), BASE)?.titleEn).toBe("Diya Festival");
  });

  it("ignores a draft it cannot read, rather than blocking the screen", () => {
    const stored = useStorage();
    stored.set("yca:draft:notice:new", "{not json");
    expect(readDraft(draftKey("notice", null), BASE)).toBeNull();
  });

  it("ignores a stored value that is not a form's worth of fields", () => {
    const stored = useStorage();
    stored.set("yca:draft:notice:new", JSON.stringify(7));
    expect(readDraft(draftKey("notice", null), BASE)).toBeNull();
  });

  it("keeps one record's draft out of another's form", () => {
    useStorage();
    writeDraft(draftKey("notice", "aaa"), { ...BASE, titleEn: "For the notice" });
    expect(readDraft(draftKey("notice", "bbb"), BASE)).toBeNull();
    expect(readDraft(draftKey("member", "aaa"), { name: "" })).toBeNull();
  });
});

describe("clearDraft", () => {
  it("takes the saved record's draft away, so the next edit starts from the record", () => {
    const stored = useStorage();
    writeDraft(draftKey("notice", "aaa"), { ...BASE, titleEn: "Half-typed" });
    writeDraft(draftKey("notice", "bbb"), { ...BASE, titleEn: "Still typing" });
    clearDraft(draftKey("notice", "aaa"));
    expect(readDraft(draftKey("notice", "aaa"), BASE)).toBeNull();
    expect(readDraft(draftKey("notice", "bbb"), BASE)?.titleEn).toBe("Still typing");
  });
});

describe("clearEveryDraft", () => {
  it("leaves the office area holding no half-written record after an explicit sign-out", () => {
    const stored = useStorage();
    writeDraft(draftKey("notice", null), { ...BASE, titleEn: "Private" });
    writeDraft(draftKey("member", null), { name: "Private" });
    stored.set("something-else", "not ours");
    clearEveryDraft();
    expect(readDraft(draftKey("notice", null), BASE)).toBeNull();
    expect(stored.get("something-else")).toBe("not ours");
  });
});

describe("a browser with no sessionStorage", () => {
  it("reads no draft and writes nothing without throwing, so the server render survives", () => {
    dropStorage();
    expect(readDraft(draftKey("notice", null), BASE)).toBeNull();
    expect(() => writeDraft(draftKey("notice", null), BASE)).not.toThrow();
    expect(() => clearDraft(draftKey("notice", null))).not.toThrow();
    expect(() => clearEveryDraft()).not.toThrow();
  });
});
