import { NextResponse } from "next/server";
import { getDb, isDatabaseEnabled } from "@/lib/db";

/**
 * Readiness probe (Phase 4B-3C, owner-approved B6). Proves the deployed
 * process can reach its environment's database: one `ping` through the
 * existing pooled client (pool size stays at the configured default of
 * 1), bounded to READY_TIMEOUT_MS end-to-end. Both outcomes return only
 * a generic body — no hostnames, connection strings, database details,
 * or error text ever leave this handler, and failures are not logged
 * with the underlying error object. A database-disabled preview (no
 * explicit testing configuration) is simply unready: 503, no connection
 * attempted. Wire platform health checks here for deploy verification;
 * do not wire it to aggressive restart/auto-recovery behaviour.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const READY_TIMEOUT_MS = 2000;

function unavailable(): NextResponse {
  return NextResponse.json(
    { status: "unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function withReadyTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ready timeout")), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

export async function GET(): Promise<NextResponse> {
  try {
    if (!isDatabaseEnabled()) {
      return unavailable();
    }
    await withReadyTimeout(
      getDb().then((db) => db.command({ ping: 1 })),
      READY_TIMEOUT_MS,
    );
    return NextResponse.json(
      { status: "ready" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return unavailable();
  }
}
