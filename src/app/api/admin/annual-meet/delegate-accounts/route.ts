import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { fail, fromError, ok, validationFail } from "@/lib/api-response";
import { requireRole } from "@/lib/auth/require-role";
import {
  createDelegateAccount,
  generateTemporaryPassword,
  getDelegateAccountById,
  listDelegateAccounts,
  toPublicDelegateAccount,
} from "@/lib/delegate-accounts";
import { DELEGATE_CLASSIFICATIONS } from "@/lib/types";

const MANAGE_ROLES = ["editor", "registration_office"] as const;

const BODY = z.object({
  registrationId: z.string().refine((value) => ObjectId.isValid(value), "registrationId is invalid.").nullable().optional(),
  delegateName: z.string().trim().min(2).max(120),
  classification: z.enum(DELEGATE_CLASSIFICATIONS as unknown as [string, ...string[]]),
  zone: z.string().trim().max(120).optional(),
  branch: z.string().trim().max(120).optional(),
  specialDesignation: z.string().trim().max(160).optional(),
  specialReason: z.string().trim().max(500).optional(),
  specialOrganization: z.string().trim().max(200).optional(),
  username: z.string().trim().min(3).max(80).optional(),
  password: z.string().min(10).max(200).optional(),
});

export async function GET(request: NextRequest) {
  return requireRole(request, MANAGE_ROLES, async () => {
    try {
      const params = request.nextUrl.searchParams;
      const result = await listDelegateAccounts({
        search: params.get("q") ?? undefined,
        status: params.get("status") ?? undefined,
        classification: params.get("classification") ?? undefined,
        page: Number(params.get("page") ?? 1),
        limit: Number(params.get("limit") ?? 20),
      });
      return ok(result);
    } catch (error) {
      return fromError(error);
    }
  });
}

export async function POST(request: NextRequest) {
  return requireRole(request, MANAGE_ROLES, async () => {
    try {
      const parsed = BODY.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return validationFail(parsed.error);
      const generatedPassword = parsed.data.password ? null : generateTemporaryPassword();
      const written = await createDelegateAccount({
        registrationId: parsed.data.registrationId ? new ObjectId(parsed.data.registrationId) : null,
        delegateName: parsed.data.delegateName,
        classification: parsed.data.classification as never,
        zone: parsed.data.zone,
        branch: parsed.data.branch,
        specialDesignation: parsed.data.specialDesignation,
        specialReason: parsed.data.specialReason,
        specialOrganization: parsed.data.specialOrganization,
        username: parsed.data.username,
        password: parsed.data.password ?? generatedPassword!,
      });
      if (written.result === "duplicate_username") {
        return fail(409, "duplicate_username", "That delegate username is already in use.");
      }
      const account = await getDelegateAccountById(written.id);
      if (!account) return fail(500, "server_error", "Delegate account was created but could not be loaded.");
      return ok(
        {
          delegate: toPublicDelegateAccount(account),
          credentials: generatedPassword
            ? { username: account.username, password: generatedPassword, oneTime: true }
            : { username: account.username, password: null, oneTime: false },
        },
        { status: 201 },
      );
    } catch (error) {
      return fromError(error);
    }
  });
}
