import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  isDatabaseEnabled: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  getDb: mocks.getDb,
  isDatabaseEnabled: mocks.isDatabaseEnabled,
  // Faithful stand-in for the real withTimeout race, small enough to test.
  withTimeout: <T>(promise: Promise<T>, ms = 5000): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    }),
}));

const SECRET_MESSAGE =
  "connect failed: mongodb+srv://dbuser:fake-password-secret@cluster0.example.mongodb.net/ycasumsilui_test";

let healthGET: () => Promise<Response>;
let readyGET: () => Promise<Response>;

beforeAll(async () => {
  ({ GET: healthGET } = await import("@/app/api/health/route"));
  ({ GET: readyGET } = await import("@/app/api/ready/route"));
});

beforeEach(() => {
  mocks.getDb.mockReset();
  mocks.isDatabaseEnabled.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/health (liveness)", () => {
  it("returns a generic 200 without touching the database", async () => {
    mocks.getDb.mockRejectedValue(new Error(SECRET_MESSAGE));
    mocks.isDatabaseEnabled.mockReturnValue(true);

    const res = await healthGET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("still answers 200 when the database is disabled (preview default)", async () => {
    mocks.isDatabaseEnabled.mockReturnValue(false);

    const res = await healthGET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("GET /api/ready (readiness)", () => {
  it("returns generic ready when the ping succeeds via the pooled client", async () => {
    const command = vi.fn(async () => ({ ok: 1 }));
    mocks.isDatabaseEnabled.mockReturnValue(true);
    mocks.getDb.mockResolvedValue({ command });

    const res = await readyGET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ready" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(command).toHaveBeenCalledWith({ ping: 1 });
  });

  it("returns generic 503 on database failure and leaks no secret material", async () => {
    mocks.isDatabaseEnabled.mockReturnValue(true);
    mocks.getDb.mockRejectedValue(new Error(SECRET_MESSAGE));

    const res = await readyGET();
    const text = await res.text();

    expect(res.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ status: "unavailable" });
    expect(text).not.toContain("fake-password-secret");
    expect(text).not.toContain("cluster0.example.mongodb.net");
    expect(text).not.toContain("mongodb+srv");
    expect(text).not.toContain("dbuser");
  });

  it("returns generic 503 when the ping itself fails with a secret-laden error", async () => {
    mocks.isDatabaseEnabled.mockReturnValue(true);
    mocks.getDb.mockResolvedValue({
      command: async () => {
        throw new Error(SECRET_MESSAGE);
      },
    });

    const res = await readyGET();
    const text = await res.text();

    expect(res.status).toBe(503);
    expect(JSON.parse(text)).toEqual({ status: "unavailable" });
    expect(text).not.toContain("fake-password-secret");
    expect(text).not.toContain("cluster0.example.mongodb.net");
  });

  it("times out within the readiness bound and returns generic 503", async () => {
    vi.useFakeTimers();
    mocks.isDatabaseEnabled.mockReturnValue(true);
    mocks.getDb.mockResolvedValue({
      command: () => new Promise(() => {}),
    });

    const pending = readyGET();
    await vi.advanceTimersByTimeAsync(2000);
    const res = await pending;

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
  });

  it("returns 503 without connecting when the database is disabled (preview default)", async () => {
    mocks.isDatabaseEnabled.mockReturnValue(false);

    const res = await readyGET();

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("bounds the readiness timeout at 2 seconds (route constant)", async () => {
    // Behavioral bound: an unresolved ping must settle as 503 by 2000 ms.
    // The route's READY_TIMEOUT_MS is intentionally not exported (Next.js
    // route files may only export handlers/config), so pin the value by
    // watching the clock: still pending at 1999 ms, settled at 2000 ms.
    vi.useFakeTimers();
    mocks.isDatabaseEnabled.mockReturnValue(true);
    mocks.getDb.mockResolvedValue({
      command: () => new Promise(() => {}),
    });

    const pending = readyGET();
    let settled = false;
    void pending.then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(1999);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const res = await pending;
    expect(settled).toBe(true);
    expect(res.status).toBe(503);
  });
});
