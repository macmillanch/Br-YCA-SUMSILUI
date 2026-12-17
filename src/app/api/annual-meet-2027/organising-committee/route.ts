import type { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ok, fromError } from "@/lib/api-response";

/**
 * GET /api/annual-meet-2027/organising-committee — Shared source of truth
 * for the Annual Meet 2027 Organising Committee. Served to both the public
 * website and the Delegate Registration PWA.
 */
export async function GET(_request: NextRequest) {
  try {
    const filePath = join(process.cwd(), "data", "organising-committee-2027.json");
    const raw = JSON.parse(readFileSync(filePath, "utf8"));
    return ok(raw);
  } catch (error) {
    return fromError(error);
  }
}
