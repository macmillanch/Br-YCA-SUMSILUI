import { z } from "zod";
import { validateDatabaseConfig } from "@/lib/database-config";

const schema = z.object({
  MONGODB_URI: z.string().optional(),
  MONGODB_DATABASE: z.string().optional(),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(1),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  NODE_ENV: z.string().optional(),
  VERCEL_ENV: z.string().optional(),
  // Optional AES-256 key (base64, 32 bytes) enabling same-credential QR
  // reprints; read at call time by src/lib/qr-token-crypto.ts. Declared
  // here so the variable is part of the documented env contract.
  QR_TOKEN_ENCRYPTION_KEY: z.string().optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const paths = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(
    `Invalid environment (${paths}). See .env.example for the explicit per-environment contract; ` +
      "credentials are supplied outside the repository and never committed.",
  );
}

/**
 * Fail-closed environment -> database binding (Phase 4B-2, extended for
 * Vercel in Phase 4B-3C). Throws before any database client can be
 * constructed when the environment, MONGODB_URI, or MONGODB_DATABASE is
 * missing, unknown, or mismatched — with one deliberate exception: a
 * Vercel preview deployment with no database variables configured yields
 * a database-DISABLED configuration (app boots, `/api/health` answers,
 * every database call fails closed at call time in `db.ts`). There is
 * deliberately no default database name and no localhost fallback.
 */
const databaseConfig = validateDatabaseConfig({
  nodeEnv: parsed.data.NODE_ENV,
  vercelEnv: parsed.data.VERCEL_ENV,
  mongoUri: parsed.data.MONGODB_URI,
  mongoDatabase: parsed.data.MONGODB_DATABASE,
});

export { databaseConfig };

export const env = {
  MONGODB_URI: databaseConfig.databaseEnabled ? databaseConfig.uri : null,
  MONGODB_DATABASE: databaseConfig.databaseEnabled ? databaseConfig.database : null,
  MONGODB_MAX_POOL_SIZE: parsed.data.MONGODB_MAX_POOL_SIZE,
  BCRYPT_ROUNDS: parsed.data.BCRYPT_ROUNDS,
  NODE_ENV: databaseConfig.environment,
  VERCEL_ENV: databaseConfig.vercelEnvironment,
  QR_TOKEN_ENCRYPTION_KEY: parsed.data.QR_TOKEN_ENCRYPTION_KEY ?? null,
  databaseEnabled: databaseConfig.databaseEnabled,
  isProduction: databaseConfig.environment === "production",
};
