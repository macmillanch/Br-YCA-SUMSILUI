import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  editRegistrationDetails,
  getDelegationDetail,
  regenerateQr,
  reportCorrection,
  retrieveQr,
  reviewArrival,
  verifyArrival,
  verifyPhone,
  correctDelegateCount,
  setWorkflowStatus,
  type WorkflowActor,
} from "@/lib/registration-workflow";
import { REGISTRATION_STATUSES } from "@/lib/types";

const READ_ROLES = ["receptionist", "registration_office", "editor", "treasurer"] as const;
const DESK_ROLES = ["receptionist", "registration_office"] as const;

const phoneField = z.string().trim().max(20).optional();
const reasonField = z.string().trim().max(500).optional();

const WORKFLOW_SCHEMA = z.discriminatedUnion("action", [
  z.object({ action: z.literal("phone_verify") }),
  z.object({ action: z.literal("arrival_verify") }),
  z.object({
    action: z.literal("arrival_review"),
    decision: z.enum(["accepted", "rejected"]),
    reason: reasonField,
  }),
  z.object({
    action: z.literal("edit"),
    orgType: z.enum(["branch", "zonal"]).optional(),
    orgName: z.string().trim().min(2).max(120).optional(),
    delegateName: z.string().trim().min(2).max(120).optional(),
    presidentPhone: phoneField,
    gsPhone: phoneField,
    accommodation: z.enum(["yes", "no"]).optional(),
    reason: reasonField,
  }),
  z.object({
    action: z.literal("correct_count"),
    memberCount: z.number().int().min(1).max(500),
    reason: z.string().trim().min(3, "Give a reason for the correction.").max(500),
  }),
  z.object({
    action: z.literal("report_correction"),
    proposedMemberCount: z.number().int().min(1).max(500).nullable().optional(),
    note: z.string().trim().min(3, "Describe the correction needed.").max(500),
  }),
  z.object({ action: z.literal("qr_retrieve") }),
  z.object({ action: z.literal("qr_regenerate") }),
  z.object({
    action: z.literal("set_status"),
    status: z.enum(REGISTRATION_STATUSES as unknown as [string, ...string[]]),
  }),
]);

function actorOf(user: { _id: ObjectId; role: WorkflowActor["role"]; name: string }): WorkflowActor {
  return { id: user._id, role: user.role, name: user.name };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, READ_ROLES, async ({ user }) => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) return fail(400, "invalid_id", "Invalid delegation ID.");
      const detail = await getDelegationDetail(actorOf(user), new ObjectId(id));
      return ok(detail);
    } catch (error) {
      return fromError(error);
    }
  });
}

/**
 * Every desk action in one discriminated route. The route allowlist admits
 * the two desk roles; the service then refuses per-action (a receptionist
 * cannot verify phones or approve; the office cannot file a report-only
 * correction in place of correcting). Role checks are enforced twice, in
 * the route and again in the service function.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireRole(request, DESK_ROLES, async ({ user }) => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) return fail(400, "invalid_id", "Invalid delegation ID.");
      const parsed = WORKFLOW_SCHEMA.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const actor = actorOf(user);
      const registrationId = new ObjectId(id);
      const body = parsed.data;

      switch (body.action) {
        case "phone_verify":
          return ok(await verifyPhone(registrationId, actor));
        case "arrival_verify":
          return ok(await verifyArrival(registrationId, actor));
        case "arrival_review":
          return ok(
            await reviewArrival(registrationId, actor, body.decision, body.reason ?? null),
          );
        case "edit":
          return ok(
            await editRegistrationDetails(
              registrationId,
              actor,
              {
                orgType: body.orgType,
                orgName: body.orgName,
                delegateName: body.delegateName,
                presidentPhone: body.presidentPhone,
                gsPhone: body.gsPhone,
                accommodation: body.accommodation,
              },
              body.reason ?? null,
            ),
          );
        case "correct_count":
          return ok(
            await correctDelegateCount(registrationId, actor, body.memberCount, body.reason),
          );
        case "report_correction":
          return ok(
            await reportCorrection(
              registrationId,
              actor,
              body.proposedMemberCount ?? null,
              body.note,
            ),
          );
        case "qr_retrieve":
          return ok(await retrieveQr(registrationId, actor));
        case "qr_regenerate":
          return ok(await regenerateQr(registrationId, actor));
        case "set_status": {
          const saved = await setWorkflowStatus(
            registrationId,
            actor,
            body.status as (typeof REGISTRATION_STATUSES)[number],
          );
          if (saved.result === "not_found") {
            return fail(404, "not_found", "No such delegation registration.");
          }
          return ok({ status: body.status });
        }
      }
    } catch (error) {
      return fromError(error);
    }
  });
}
