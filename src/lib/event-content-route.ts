import { revalidatePath } from "next/cache";
import type { AuthContext } from "@/lib/types";
import type { EventContentActor } from "@/lib/event-content";

export const EVENT_CONTENT_ROLES = ["editor"] as const;

export function eventContentActor(ctx: AuthContext): EventContentActor {
  return { id: ctx.user._id, name: ctx.user.name, role: ctx.user.role };
}

export function revalidateEventContent(): void {
  revalidatePath("/annual-meet-2027");
  revalidatePath("/annual-meet-2027/delegate");
  revalidatePath("/annual-meet-2027/delegate/event-info");
}
