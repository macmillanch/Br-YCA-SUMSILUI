import type { NextRequest } from "next/server";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import { REGISTRATION_SCHEMA } from "@/lib/validation/registrations";
import { registerDelegation } from "@/lib/registrations";
import { logRegistrationAudit, setRegistrationStatus } from "@/lib/registrations";
import { readRegistrations } from "@/lib/registrations";
import { createUser } from "@/lib/users";
import type { RegistrationStatus } from "@/lib/types";

/**
 * GET /api/registrations — List delegations (admin dashboard).
 * Query: ?page=1&limit=20&status=confirmed
 */
export async function GET(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer"],
    async ({ user }) => {
      try {
        const params = request.nextUrl.searchParams;
        const page = Math.max(1, Number(params.get("page") ?? 1));
        const limit = Math.min(100, Math.max(1, Number(params.get("limit") ?? 20)));
        const status = params.get("status") ?? undefined;

        const result = await readRegistrations(status as RegistrationStatus | undefined);
        if (result.state === "unavailable") {
          return fail(503, "unavailable", "Registrations unavailable.");
        }
        const items = result.items.slice((page - 1) * limit, page * limit);
        return ok({
          items,
          total: result.total,
          page,
          limit,
          counts: result.counts,
        });
      } catch (error) {
        return fromError(error);
      }
    },
  );
}

/**
 * POST /api/registrations — Registration Office creates a new delegation.
 * Automatically confirms the delegation (Master Backend §2.3): no Admin
 * approval required.
 */
export async function POST(request: NextRequest) {
  return requireRole(
    request,
    ["registration_office", "editor", "treasurer"],
    async ({ user }) => {
      try {
        const parsed = REGISTRATION_SCHEMA.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return validationFail(parsed.error);

        const input = parsed.data;
        const result = await registerDelegation(input);

        if (result.result !== "written") {
          const message =
            result.result === "duplicate_name"
              ? "A delegation with this name is already registered."
              : "One of the provided phone numbers is already registered.";
          return fail(409, "duplicate", message);
        }

        const registrationId = result.id;

        // Auto-confirm the delegation (Master Backend §2.3 step 3)
        await setRegistrationStatus(
          registrationId,
          "confirmed",
          user._id,
          new Date(),
          { id: user._id, role: user.role, name: user.name },
        );

        // Log the confirmation
        await logRegistrationAudit(
          registrationId,
          "status_changed",
          { id: user._id, role: user.role, name: user.name },
          { reason: "Auto-confirmed on Registration Office registration", details: { from: "pending", to: "confirmed" } },
        );

        // Create Group Leader account (Master Backend §2.1)
        const groupLeaderEmailRaw = input.groupLeaderEmail;
        const groupLeaderEmail = groupLeaderEmailRaw ? groupLeaderEmailRaw.trim() : "";
        const groupLeaderPassword = input.groupLeaderPassword;
        if (groupLeaderEmail) {
          const existingLeader = await (await import("@/lib/users")).findUserByEmail(groupLeaderEmail);
          if (!existingLeader) {
            const leaderPassword = groupLeaderPassword || Math.random().toString(36).slice(-12);
            await (await import("@/lib/users")).createUser({
              email: groupLeaderEmail,
              name: input.delegateName,
              role: "group_leader",
              password: leaderPassword,
              phone: input.presidentPhone || input.gsPhone || undefined,
            });
            await logRegistrationAudit(
              registrationId,
              "details_edited",
              { id: user._id, role: user.role, name: user.name },
              { reason: "Group Leader account auto-created", details: { email: groupLeaderEmail } },
            );
          }
        }

        return ok(
          {
            registrationId: registrationId.toHexString(),
            status: "confirmed",
            groupLeaderEmail: groupLeaderEmail || null,
            groupLeaderPasswordSet: Boolean(groupLeaderPassword),
            message: "Delegation registered and confirmed. Group QR credential available.",
          },
          { status: 201 },
        );
      } catch (error) {
        return fromError(error);
      }
    },
  );
}
