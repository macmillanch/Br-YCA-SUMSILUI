import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import type { RegistrationAuditDoc } from "@/lib/types";

const READ_ROLES = ["super_admin", "editor", "treasurer", "registration_office"] as const;

/** Admin: audit-log search across registration, QR, meal-count, and late-arrival actions. */
export async function GET(request: NextRequest) {
  return requireRole(request, READ_ROLES, async () => {
    try {
      const params = request.nextUrl.searchParams;
      const page = Math.max(1, Math.floor(Number(params.get("page") ?? 1)));
      const limit = Math.min(100, Math.max(1, Math.floor(Number(params.get("limit") ?? 20))));
      const filter: Record<string, unknown> = {};
      const registrationIdParam = params.get("registrationId");
      if (registrationIdParam) {
        if (!ObjectId.isValid(registrationIdParam)) {
          return fail(400, "invalid_registration_id", "registrationId is invalid.");
        }
        filter.registrationId = new ObjectId(registrationIdParam);
      }
      const action = params.get("action");
      if (action) filter.action = action;

      const audit = await collection<RegistrationAuditDoc>(COLLECTIONS.registrationAudit);
      const total = await audit.countDocuments(filter as never);
      const docs = await audit.find(filter as never).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray();

      return ok({
        items: docs.map((d) => ({
          id: d._id.toHexString(),
          registrationId: d.registrationId?.toHexString() ?? null,
          action: d.action,
          actorId: d.actorId?.toHexString() ?? null,
          actorRole: d.actorRole ?? null,
          actorName: d.actorName ?? null,
          reason: d.reason ?? null,
          details: d.details ?? null,
          createdAt: d.createdAt.toISOString(),
        })),
        total,
        page,
        limit,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
