import { MongoClient, type Db, type Document } from "mongodb";
import { env, databaseConfig } from "@/lib/env";
import {
  DatabaseConfigError,
  databaseConfigCacheKey,
  validateDatabaseConfig,
  type DatabaseConfigInput,
  type ValidatedDatabaseConfig,
} from "@/lib/database-config";
import { COLLECTIONS, INDEX_SPECS, type CollectionName } from "@/lib/index-specs";

/**
 * Connection timeout (ms) passed through to the MongoDB driver. The driver
 * own serverSelectionTimeoutMS and connectTimeoutMS are used directly;
 * no custom Promise.race wrapper is applied because it abandons in-flight
 * operations and produces misleading error messages.
 */
const CONNECT_TIMEOUT_MS = 5000;

type CacheEntry = {
  client: MongoClient | null;
  connecting: Promise<MongoClient>;
};

declare global {
  // Must be `var` to attach to globalThis in a module scope.
  // eslint-disable-next-line no-var
  var __ycaMongo: Map<string, CacheEntry> | undefined;
}

/**
 * Resolve and validate the database configuration BEFORE any client is
 * constructed (Phase 4B-2). With no argument this is the startup-validated
 * environment config; an explicit input (scripts/tests) is validated here,
 * so a mismatched environment/database pairing throws before connecting.
 * A database-disabled configuration (Vercel preview without explicit
 * testing configuration) throws here too — at call time, never silently
 * connecting anywhere.
 */
function resolveConfig(input?: DatabaseConfigInput): ValidatedDatabaseConfig {
  const config = input ? validateDatabaseConfig(input) : databaseConfig;
  if (!config.databaseEnabled) {
    throw new DatabaseConfigError(
      "Database is disabled in this environment (preview deployment without " +
        "explicit testing-database configuration); refusing to connect.",
    );
  }
  return config;
}

/**
 * Whether this deployment is configured with a database at all. False only
 * for a database-disabled preview; readiness checks report unready then.
 * Never exposes the URI itself.
 */
export function isDatabaseEnabled(): boolean {
  return databaseConfig.databaseEnabled;
}

function connectForConfig(config: ValidatedDatabaseConfig): Promise<MongoClient> {
  const key = databaseConfigCacheKey(config);
  if (!globalThis.__ycaMongo) {
    globalThis.__ycaMongo = new Map();
  }
  const cache = globalThis.__ycaMongo;

  const existing = cache.get(key);
  if (existing) return existing.connecting;

  const client = new MongoClient(config.uri, {
    serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
    connectTimeoutMS: CONNECT_TIMEOUT_MS,
    // Pool size 10 allows concurrent server-component requests (header, footer,
    // page content) to share connections without serialising. This eliminates
    // the cascading timeouts that occurred when one slow Atlas response blocked
    // all other requests against the single connection.
    maxPoolSize: env.MONGODB_MAX_POOL_SIZE ?? 10,
  });

  const connecting = client.connect().then(() => {
    const entry = cache.get(key);
    if (entry) entry.client = client;
    return client;
  });

  connecting.catch(() => {
    // A failed attempt must not be cached, or every later request inherits it.
    if (cache.get(key)?.connecting === connecting) {
      cache.delete(key);
    }
  });

  cache.set(key, { client: null, connecting });
  return connecting;
}

/**
 * One cached client per validated environment/database configuration — a
 * client built for one configuration is never reused for another.
 * The MongoDB driver owns connection timeouts (serverSelectionTimeoutMS,
 * connectTimeoutMS, socketTimeoutMS). No Promise.race wrapper is applied
 * because it abandons in-flight operations and produces misleading error
 * messages.
 */
export async function getClient(input?: DatabaseConfigInput): Promise<MongoClient> {
  const config = resolveConfig(input);
  return connectForConfig(config);
}

export async function getDb(input?: DatabaseConfigInput): Promise<Db> {
  const config = resolveConfig(input);
  return (await connectForConfig(config)).db(config.database);
}

export async function collection<T extends Document>(name: CollectionName) {
  return (await getDb()).collection<T>(COLLECTIONS[name]);
}

export async function ensureIndexes(): Promise<string[]> {
  const db = await getDb();
  const created: string[] = [];

  for (const [logicalName, specs] of Object.entries(INDEX_SPECS)) {
    const physical = COLLECTIONS[logicalName as CollectionName];
    for (const spec of specs) {
      const options: Document = {};
      if (spec.unique) options.unique = true;
      if (spec.sparse) options.sparse = true;
      if (spec.partialFilterExpression) options.partialFilterExpression = spec.partialFilterExpression;
      if (spec.expireAfterSeconds !== undefined) {
        options.expireAfterSeconds = spec.expireAfterSeconds;
      }
      await db.collection(physical).createIndex(spec.key, options);
      const suffix = spec.unique ? ":unique" : spec.expireAfterSeconds !== undefined ? ":ttl" : "";
      created.push(`${physical}.${Object.keys(spec.key).join("_")}${suffix}`);
    }
  }

  return created;
}
