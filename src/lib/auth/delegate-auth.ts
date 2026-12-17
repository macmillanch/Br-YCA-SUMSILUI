import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { fail } from "@/lib/api-response";
import { ipOf } from "@/lib/auth/client-ip";
import { attemptKey, checkLocked, clearAttempts, recordFailure } from "@/lib/auth/login-attempts";
import { hashToken, SESSION_TTL_MS } from "@/lib/auth/session";
import { csrfBlocked } from "@/lib/auth/require-role";
import { getDelegateAccountById, touchDelegateLastLogin, verifyDelegateCredentials } from "@/lib/delegate-accounts";
import type { DelegateAccountDoc, DelegateSessionDoc } from "@/lib/types";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";

export const DELEGATE_SESSION_COOKIE = "yca_delegate_session";
export const DELEGATE_SESSION_TTL_MS = SESSION_TTL_MS;

export function newDelegateSessionToken(): string {
  return `yca_delegate_${randomBytes(32).toString("base64url")}`;
}

export function hashDelegateToken(token: string): string {
  return hashToken(token);
}

export async function createDelegateSession(
  delegateId: ObjectId,
  userAgent: string | undefined,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = newDelegateSessionToken();
  const expiresAt = new Date(now.getTime() + DELEGATE_SESSION_TTL_MS);
  const sessions = await collection<DelegateSessionDoc>(COLLECTIONS.delegateSessions);
  const doc: DelegateSessionDoc = {
    _id: new ObjectId(),
    tokenHash: hashDelegateToken(token),
    delegateId,
    expiresAt,
    createdAt: now,
    userAgent: userAgent?.slice(0, 200),
  };
  await sessions.insertOne(doc);
  return { token, expiresAt };
}

export async function resolveDelegateSession(token: string, now = new Date()): Promise<{
  delegate: DelegateAccountDoc;
  sessionId: ObjectId;
} | null> {
  const sessions = await collection<DelegateSessionDoc>(COLLECTIONS.delegateSessions);
  const session = await sessions.findOne({ tokenHash: hashDelegateToken(token) });
  if (!session) return null;

  const delegate = await getDelegateAccountById(session.delegateId);
  if (!delegate) {
    await sessions.deleteOne({ _id: session._id }).catch(() => undefined);
    return null;
  }
  if (!isDelegateSessionLive({ expiresAt: session.expiresAt, active: delegate.status === "active" }, now)) {
    await sessions.deleteOne({ _id: session._id }).catch(() => undefined);
    return null;
  }
  return { delegate, sessionId: session._id };
}

export function delegateCredentialFromRequest(
  request: NextRequest,
): { token: string; source: "cookie" | "bearer" } | null {
  const cookieToken = request.cookies.get(DELEGATE_SESSION_COOKIE)?.value;
  if (cookieToken) return { token: cookieToken, source: "cookie" };
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice(7).trim();
    if (token) return { token, source: "bearer" };
  }
  return null;
}

export function delegateTokenFromRequest(request: NextRequest): string | undefined {
  return delegateCredentialFromRequest(request)?.token;
}

export async function requireDelegate(
  request: NextRequest,
  handler: (delegate: DelegateAccountDoc, sessionId: ObjectId) => Promise<Response>,
): Promise<Response> {
  const credential = delegateCredentialFromRequest(request);
  if (credential && csrfBlocked(request, credential.source)) {
    return fail(403, "csrf", "Cross-site request blocked.");
  }
  if (!credential) return fail(401, "unauthenticated", "Please sign in as a delegate.");
  const resolved = await resolveDelegateSession(credential.token);
  if (!resolved) return fail(401, "session_expired", "Your delegate session has expired. Please sign in again.");
  return handler(resolved.delegate, resolved.sessionId);
}

export async function readDelegateContext(): Promise<{
  delegate: DelegateAccountDoc;
  sessionId: ObjectId;
} | null> {
  const store = await cookies();
  const token = store.get(DELEGATE_SESSION_COOKIE)?.value;
  if (!token) return null;
  return resolveDelegateSession(token);
}

export async function destroyDelegateSession(token: string): Promise<void> {
  const sessions = await collection<DelegateSessionDoc>(COLLECTIONS.delegateSessions);
  await sessions.deleteOne({ tokenHash: hashDelegateToken(token) });
}

export async function destroyDelegateSessionsForId(delegateId: ObjectId): Promise<number> {
  const sessions = await collection<DelegateSessionDoc>(COLLECTIONS.delegateSessions);
  const result = await sessions.deleteMany({ delegateId });
  return result.deletedCount;
}

export async function delegateLogin(
  request: NextRequest,
): Promise<{ token: string; expiresAt: Date; delegate: DelegateAccountDoc } | { error: string; code: string }> {
  // Delegate login doesn't use CSRF protection because:
  // 1. It's not a mutating operation
  // 2. It's a public endpoint for login only
  // 3. Session cookies are SameSite=Lax which already blocks cross-site POSTs

  const parsedDelegate = z
    .object({
      username: z.string().trim().min(1).max(200),
      password: z.string().min(1).max(200),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsedDelegate.success) {
    return { error: "Username and password are required.", code: "validation_failed" };
  }
  const { username, password } = parsedDelegate.data;
  const key = attemptKey(username, ipOf(request));

  const lock = await checkLocked(key);
  if (!lock.allowed) {
    const minutes = Math.ceil(lock.retryAfterSec / 60);
    return {
      error: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      code: "rate_limited",
    };
  }

  const result = await verifyDelegateCredentials(username, password);
  if (!result) {
    await recordFailure(key);
    return { error: "Username or password is incorrect.", code: "invalid_credentials" };
  }

  await clearAttempts(key);
  const { token, expiresAt } = await createDelegateSession(
    result.account._id,
    request.headers.get("user-agent") ?? undefined,
  );
  await touchDelegateLastLogin(result.account._id);

  return { token, expiresAt, delegate: result.account };
}

export async function delegateLogout(token: string): Promise<void> {
  await destroyDelegateSession(token);
}

export function isDelegateSessionLive(
  input: { expiresAt: Date; active: boolean },
  now: Date,
): boolean {
  return input.active && now.getTime() < input.expiresAt.getTime();
}

