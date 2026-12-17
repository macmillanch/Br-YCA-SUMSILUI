import { NextResponse } from "next/server";

/**
 * Liveness probe (Phase 4B-3C, owner-approved B6). Proves only that the
 * deployed process serves traffic: it never touches MongoDB, never reads
 * configuration values, and returns a constant generic body. Deliberately
 * does not import `@/lib/db` — database readiness is `/api/ready`'s job.
 * No auth, no diagnostics, nothing secret-bearing can appear here.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { status: "ok" },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
