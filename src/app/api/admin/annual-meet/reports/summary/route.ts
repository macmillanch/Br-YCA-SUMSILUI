import type { NextRequest } from "next/server";
import { fromError, ok } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { getPublicMealCounts } from "@/lib/annual-meet";
import type { LateArrivalRequestDoc, RegistrationDoc } from "@/lib/types";

const READ_ROLES = ["super_admin", "editor", "treasurer", "registration_office"] as const;

/** Admin: Annual Meet summary report (groups, delegates, meal counts, late arrivals). */
export async function GET(request: NextRequest) {
  return requireRole(request, READ_ROLES, async () => {
    try {
      const registrations = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const byStatus: Record<string, number> = {};
      let totalDelegatesConfirmed = 0;
      for (const r of await registrations.find({}, { projection: { status: 1, memberCount: 1 } }).toArray()) {
        const s = r.status ?? "pending";
        byStatus[s] = (byStatus[s] ?? 0) + 1;
        if (s === "confirmed") totalDelegatesConfirmed += r.memberCount;
      }

      const late = await collection<LateArrivalRequestDoc>(COLLECTIONS.lateArrivalRequests);
      const lateByStatus = {
        pending: await late.countDocuments({ status: "pending" }),
        approved: await late.countDocuments({ status: "approved" }),
        rejected: await late.countDocuments({ status: "rejected" }),
      };

      const mealCounts = await getPublicMealCounts();

      return ok({
        generatedAt: new Date().toISOString(),
        registrations: { byStatus, totalDelegatesConfirmed },
        mealCounts: {
          label: mealCounts.label,
          sessions: mealCounts.sessions,
          lastUpdatedAt: mealCounts.lastUpdatedAt,
        },
        lateArrivals: lateByStatus,
      });
    } catch (error) {
      return fromError(error);
    }
  });
}
