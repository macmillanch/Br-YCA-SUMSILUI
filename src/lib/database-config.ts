/**
 * Single source of truth for environment -> database binding (Phase 4B-2).
 *
 * Pure and side-effect free: importing this module never reads `process.env`
 * and never connects anywhere, so seed/Playwright/test configuration can reuse
 * the same validator before any client is constructed. `src/lib/env.ts`
 * applies it to the real environment at startup (fail-closed); `src/lib/db.ts`
 * re-validates before connecting.
 *
 * Rules:
 * - Without VERCEL_ENV (local development/test/CI), NODE_ENV must be exactly
 *   development, test, or production, as in Phase 4B-2.
 * - With VERCEL_ENV set (Vercel deployments), VERCEL_ENV is the discriminator
 *   and must be exactly production, preview, or development — anything else
 *   fails closed. NODE_ENV is deliberately ignored in this branch because
 *   Vercel sets NODE_ENV=production for preview deployments too, so it
 *   cannot distinguish preview from production:
 *   - production -> production pairing only (production database).
 *   - preview -> testing pairing only, and database-DISABLED by default:
 *     with neither MONGODB_URI nor MONGODB_DATABASE set the result is a
 *     disabled configuration (no connection is ever attempted). Both
 *     variables set explicitly enable the testing database; exactly one
 *     set fails closed. Preview can never select the production database,
 *     not even by changing only MONGODB_DATABASE.
 *   - development -> development pairing only.
 * - `NODE_ENV` must never be manually overridden in hosting dashboards.
 * - MONGODB_URI and MONGODB_DATABASE must both be supplied explicitly when
 *   a database is enabled. There is no fallback to localhost, to a legacy
 *   database name, or to another environment.
 * - The database name must match the environment exactly:
 *   development -> ycasumsilui_dev, test -> ycasumsilui_test,
 *   production -> ycasumsilui_production.
 * - The URI must not embed a database name in its path; the database is
 *   selected only via MONGODB_DATABASE.
 * - Loopback hosts are rejected: every environment uses its Atlas
 *   credential explicitly (unit tests use in-memory fakes instead).
 *
 * Error messages never contain the URI, its password, or its hostname.
 * Database names and environment names are not secrets and are named so an
 * operator can correct the configuration without guessing.
 */

export const APP_ENVIRONMENTS = ["development", "test", "production"] as const;

export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

export const DATABASE_BY_ENVIRONMENT: Record<AppEnvironment, string> = {
  development: "ycasumsilui_dev",
  test: "ycasumsilui_test",
  production: "ycasumsilui_production",
};

export const VERCEL_ENVIRONMENTS = ["production", "preview", "development"] as const;

export type VercelEnvironment = (typeof VERCEL_ENVIRONMENTS)[number];

export interface DatabaseConfigInput {
  nodeEnv?: string | null;
  vercelEnv?: string | null;
  mongoUri?: string | null;
  mongoDatabase?: string | null;
}

export interface ValidatedDatabaseConfig {
  environment: AppEnvironment;
  /** Exact database selected for this environment (== expectedDatabase). */
  database: string;
  expectedDatabase: string;
  /** The validated connection string. Never log this value. */
  uri: string;
  databaseEnabled: true;
  vercelEnvironment: VercelEnvironment | null;
}

/**
 * Preview deployment with no database variables configured: the app boots
 * and serves (pages render their fallbacks, `/api/health` answers), but no
 * database connection is ever attempted. Explicitly configuring the testing
 * pairing (both variables) is the only way out of this state.
 */
export interface DisabledPreviewDatabaseConfig {
  environment: "test";
  database: null;
  expectedDatabase: string;
  uri: null;
  databaseEnabled: false;
  vercelEnvironment: "preview";
}

export type ResolvedDatabaseConfig = ValidatedDatabaseConfig | DisabledPreviewDatabaseConfig;

export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

function fail(detail: string): never {
  throw new DatabaseConfigError(`Invalid database configuration: ${detail}`);
}

function isAppEnvironment(value: string): value is AppEnvironment {
  return (APP_ENVIRONMENTS as readonly string[]).includes(value);
}

function isVercelEnvironment(value: string): value is VercelEnvironment {
  return (VERCEL_ENVIRONMENTS as readonly string[]).includes(value);
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.startsWith("127.")
  );
}

function validateUri(rawUri: string): string {
  const uri = rawUri.trim();
  if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
    fail("MONGODB_URI must start with mongodb:// or mongodb+srv://.");
  }

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    fail("MONGODB_URI is malformed and cannot be parsed.");
  }

  if (!parsed.hostname) {
    fail("MONGODB_URI is malformed and has no host.");
  }

  if (isLoopbackHost(parsed.hostname)) {
    fail(
      "MONGODB_URI must not point at a loopback/localhost address; " +
        "supply the explicit Atlas connection string for this environment " +
        "(unit tests use in-memory fakes and never dial a database).",
    );
  }

  const pathDb = parsed.pathname.replace(/^\//, "");
  if (pathDb.length > 0) {
    fail(
      "MONGODB_URI must not embed a database name in its path; " +
        "select the database only with MONGODB_DATABASE.",
    );
  }

  return uri;
}

function validateEnabledPairing(args: {
  environment: AppEnvironment;
  /** Human-readable discriminator for error messages, e.g. `NODE_ENV=production`. */
  source: string;
  vercelEnvironment: VercelEnvironment | null;
  input: DatabaseConfigInput;
}): ValidatedDatabaseConfig {
  const { environment, source, vercelEnvironment, input } = args;
  const expectedDatabase = DATABASE_BY_ENVIRONMENT[environment];

  const rawUri = input.mongoUri ?? "";
  if (!rawUri.trim()) {
    fail(
      "MONGODB_URI is required and must be supplied explicitly for this environment; " +
        "there is no localhost or default fallback.",
    );
  }
  const uri = validateUri(rawUri);

  const database = (input.mongoDatabase ?? "").trim();
  if (!database) {
    fail(
      `MONGODB_DATABASE is required; ${source} must use "${expectedDatabase}". ` +
        "There is no default database name.",
    );
  }

  if (database !== expectedDatabase) {
    fail(
      `${source} requires MONGODB_DATABASE="${expectedDatabase}" ` +
        `(received "${database}"); refusing to start against the wrong database.`,
    );
  }

  return Object.freeze({
    environment,
    database,
    expectedDatabase,
    uri,
    databaseEnabled: true as const,
    vercelEnvironment,
  });
}

function validateVercelBinding(
  input: DatabaseConfigInput,
  rawVercelEnv: string,
): ResolvedDatabaseConfig {
  const vercelEnv = rawVercelEnv.trim();
  if (!isVercelEnvironment(vercelEnv)) {
    fail(
      `VERCEL_ENV must be exactly one of ${VERCEL_ENVIRONMENTS.join(", ")}; ` +
        "refusing to guess the deployment environment.",
    );
  }

  if (vercelEnv === "production") {
    return validateEnabledPairing({
      environment: "production",
      source: "VERCEL_ENV=production",
      vercelEnvironment: vercelEnv,
      input,
    });
  }

  if (vercelEnv === "development") {
    return validateEnabledPairing({
      environment: "development",
      source: "VERCEL_ENV=development",
      vercelEnvironment: vercelEnv,
      input,
    });
  }

  // preview: database-disabled unless explicitly configured with the
  // testing pairing. Partial configuration fails closed; the production
  // database is unreachable from here by construction (the enabled
  // pairing below expects the testing database exactly).
  const uriPresent = (input.mongoUri ?? "").trim().length > 0;
  const databasePresent = (input.mongoDatabase ?? "").trim().length > 0;

  if (!uriPresent && !databasePresent) {
    return Object.freeze({
      environment: "test" as const,
      database: null,
      expectedDatabase: DATABASE_BY_ENVIRONMENT.test,
      uri: null,
      databaseEnabled: false as const,
      vercelEnvironment: "preview" as const,
    });
  }

  if (uriPresent !== databasePresent) {
    fail(
      "VERCEL_ENV=preview is only partially configured: MONGODB_URI and " +
        'MONGODB_DATABASE must both be set to enable the testing database ' +
        `("${DATABASE_BY_ENVIRONMENT.test}"), or both be unset to keep preview ` +
        "database-disabled; refusing a partial configuration.",
    );
  }

  return validateEnabledPairing({
    environment: "test",
    source: "VERCEL_ENV=preview",
    vercelEnvironment: vercelEnv,
    input,
  });
}

export function validateDatabaseConfig(input: DatabaseConfigInput): ResolvedDatabaseConfig {
  if (input.vercelEnv !== undefined && input.vercelEnv !== null) {
    return validateVercelBinding(input, input.vercelEnv);
  }

  const nodeEnv = (input.nodeEnv ?? "").trim();
  if (!isAppEnvironment(nodeEnv)) {
    fail(
      `NODE_ENV must be exactly one of ${APP_ENVIRONMENTS.join(", ")}; refusing to guess the environment.`,
    );
  }

  return validateEnabledPairing({
    environment: nodeEnv,
    source: `NODE_ENV=${nodeEnv}`,
    vercelEnvironment: null,
    input,
  });
}

/**
 * Integration-test / test-seed gate: the configuration must be bound to the
 * test environment AND the test database. A development or production
 * binding — even a self-consistent one — is rejected here.
 */
export function assertTestDatabaseConfig(input: DatabaseConfigInput): ValidatedDatabaseConfig {
  const config = validateDatabaseConfig(input);
  if (!config.databaseEnabled) {
    fail(
      `test/integration access requires an enabled testing database binding; ` +
        `this configuration is database-disabled (VERCEL_ENV=preview without explicit ` +
        `testing configuration), refusing to run tests without a database.`,
    );
  }
  if (config.environment !== "test" || config.database !== DATABASE_BY_ENVIRONMENT.test) {
    fail(
      `test/integration access requires NODE_ENV=test with ` +
        `MONGODB_DATABASE="${DATABASE_BY_ENVIRONMENT.test}"; refusing to use the ` +
        `${config.environment} database for tests.`,
    );
  }
  return config;
}

/**
 * Internal cache key for one validated configuration. Uses a small FNV-1a
 * fingerprint so distinct clients are never shared across configurations
 * without exposing the URI in keys, logs, or errors.
 */
export function databaseConfigCacheKey(config: ValidatedDatabaseConfig): string {
  const material = `${config.environment}\n${config.database}\n${config.uri}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < material.length; i += 1) {
    hash ^= material.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${config.environment}:${config.database}:${hash.toString(16).padStart(8, "0")}`;
}
