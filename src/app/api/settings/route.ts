import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { toObjectId } from "@/lib/mongo-oid";
import { READ_SETTINGS, SETTINGS_SCHEMA, getSettings, upsertSettings } from "@/lib/settings";

export async function GET(request: NextRequest) {
  try {
    return await requireRole(request, READ_SETTINGS, async () =>
      ok({ settings: await getSettings() }),
    );
  } catch (error) {
    return fromError(error);
  }
}

/**
 * The empty allowlist is the super-admin-only convention from `canAccess`.
 * This is the enforcement point for writes; the settings screen and its read
 * are gated to `READ_SETTINGS` on the server as well.
 */
export async function PATCH(request: NextRequest) {
  try {
    return await requireRole(request, [], async ({ user }) => {
      const body = await request.json().catch(() => null);
      const parsed = SETTINGS_SCHEMA.safeParse(body);
      if (!parsed.success) return validationFail(parsed.error);

      const saved = await upsertSettings(parsed.data, toObjectId(user._id));
      // Every public page carries the footer, so a corrected phone number has
      // to clear their cached HTML or it stays wrong for the revalidate window.
      revalidatePath("/", "layout");
      return ok({ settings: saved });
    });
  } catch (error) {
    return fromError(error);
  }
}
