import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { fail, fromError, ok } from "@/lib/api-response";
import { requireDelegate } from "@/lib/auth/delegate-auth";
import { markNotificationReadForDelegate } from "@/lib/delegate-accounts";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  return requireDelegate(request, async (delegate) => {
    try {
      const { id } = await params;
      if (!ObjectId.isValid(id)) return fail(400, "invalid_id", "Notification ID is invalid.");
      await markNotificationReadForDelegate(new ObjectId(id), delegate._id);
      return ok({ id, read: true });
    } catch (error) {
      return fromError(error);
    }
  });
}
