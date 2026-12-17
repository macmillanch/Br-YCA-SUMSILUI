import { beforeEach, describe, expect, it, vi } from "vitest";
import { MongoClient } from "mongodb";
import {
  assertTestDatabaseConfig,
  validateDatabaseConfig,
  type DatabaseConfigInput,
} from "@/lib/database-config";
import { getClient, getDb, isDatabaseEnabled } from "@/lib/db";

vi.mock("mongodb", () => {
  class FakeMongoClient {
    static instances: FakeMongoClient[] = [];
    readonly uri: string;
    connected = false;
    constructor(uri: string) {
      this.uri = uri;
      FakeMongoClient.instances.push(this);
    }
    async connect() {
      this.connected = true;
      return this;
    }
    db(name: string) {
      return { databaseName: name };
    }
    async close() {}
  }
  return { MongoClient: FakeMongoClient };
});

const fakeUri = (label: string) =>
  `mongodb+srv://user-${label}:fake-password-${label}@cluster0.example.mongodb.net/?retryWrites=true&w=majority`;

const VERCEL_PROD: DatabaseConfigInput = {
  vercelEnv: "production",
  nodeEnv: "production",
  mongoUri: fakeUri("vercel-prod"),
  mongoDatabase: "ycasumsilui_production",
};
const VERCEL_PREVIEW_TEST: DatabaseConfigInput = {
  vercelEnv: "preview",
  nodeEnv: "production",
  mongoUri: fakeUri("vercel-preview-test"),
  mongoDatabase: "ycasumsilui_test",
};
const VERCEL_DEV: DatabaseConfigInput = {
  vercelEnv: "development",
  nodeEnv: "development",
  mongoUri: fakeUri("vercel-dev"),
  mongoDatabase: "ycasumsilui_dev",
};

function fakeClients(): InstanceType<typeof MongoClient>[] {
  return (MongoClient as unknown as { instances: InstanceType<typeof MongoClient>[] }).instances;
}

beforeEach(() => {
  fakeClients().length = 0;
});

describe("VERCEL_ENV=production pairing", () => {
  it("accepts the exact production pairing", () => {
    const config = validateDatabaseConfig(VERCEL_PROD);
    expect(config.databaseEnabled).toBe(true);
    expect(config.environment).toBe("production");
    expect(config.database).toBe("ycasumsilui_production");
    if (config.databaseEnabled) {
      expect(config.vercelEnvironment).toBe("production");
    }
    expect(fakeClients()).toHaveLength(0);
  });

  it("rejects production pointing at the testing or development database", () => {
    expect(() =>
      validateDatabaseConfig({ ...VERCEL_PROD, mongoDatabase: "ycasumsilui_test" }),
    ).toThrow(/MONGODB_DATABASE/);
    expect(() =>
      validateDatabaseConfig({ ...VERCEL_PROD, mongoDatabase: "ycasumsilui_dev" }),
    ).toThrow(/MONGODB_DATABASE/);
    expect(() => validateDatabaseConfig({ ...VERCEL_PROD, mongoUri: undefined })).toThrow(
      /MONGODB_URI/,
    );
  });

  it("still validates the startup (vitest) binding as enabled", () => {
    expect(isDatabaseEnabled()).toBe(true);
    const config = validateDatabaseConfig({
      nodeEnv: process.env.NODE_ENV,
      mongoUri: process.env.MONGODB_URI,
      mongoDatabase: process.env.MONGODB_DATABASE,
    });
    expect(config.databaseEnabled).toBe(true);
    expect(config.environment).toBe("test");
  });
});

describe("VERCEL_ENV=preview isolation", () => {
  it("is database-disabled by default when nothing is configured", () => {
    const config = validateDatabaseConfig({ vercelEnv: "preview", nodeEnv: "production" });
    expect(config.databaseEnabled).toBe(false);
    expect(config.database).toBeNull();
    expect(config.uri).toBeNull();
    expect(config.expectedDatabase).toBe("ycasumsilui_test");
    expect(config.vercelEnvironment).toBe("preview");
  });

  it("database-disabled preview never constructs a client", async () => {
    await expect(getClient({ vercelEnv: "preview", nodeEnv: "production" })).rejects.toThrow(
      /disabled/,
    );
    await expect(getDb({ vercelEnv: "preview", nodeEnv: "production" })).rejects.toThrow(
      /disabled/,
    );
    expect(fakeClients()).toHaveLength(0);
  });

  it("enables the testing database only with the explicit testing pairing", async () => {
    const config = validateDatabaseConfig(VERCEL_PREVIEW_TEST);
    expect(config.databaseEnabled).toBe(true);
    expect(config.environment).toBe("test");
    expect(config.database).toBe("ycasumsilui_test");

    const db = await getDb(VERCEL_PREVIEW_TEST);
    expect(db.databaseName).toBe("ycasumsilui_test");
    expect(fakeClients()).toHaveLength(1);
  });

  it("preview-to-production denial: changing only MONGODB_DATABASE still fails closed", async () => {
    expect(() =>
      validateDatabaseConfig({
        ...VERCEL_PREVIEW_TEST,
        mongoDatabase: "ycasumsilui_production",
      }),
    ).toThrow(/MONGODB_DATABASE/);
    await expect(
      getClient({ ...VERCEL_PREVIEW_TEST, mongoDatabase: "ycasumsilui_production" }),
    ).rejects.toThrow();
    expect(fakeClients()).toHaveLength(0);
  });

  it("preview pointing at the development database is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...VERCEL_PREVIEW_TEST, mongoDatabase: "ycasumsilui_dev" }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("partial preview configuration (exactly one variable) fails closed", () => {
    expect(() =>
      validateDatabaseConfig({
        vercelEnv: "preview",
        nodeEnv: "production",
        mongoUri: fakeUri("preview-partial"),
      }),
    ).toThrow(/partially configured/);
    expect(() =>
      validateDatabaseConfig({
        vercelEnv: "preview",
        nodeEnv: "production",
        mongoDatabase: "ycasumsilui_test",
      }),
    ).toThrow(/partially configured/);
  });

  it("database-disabled preview cannot satisfy the test gate", () => {
    expect(() =>
      assertTestDatabaseConfig({ vercelEnv: "preview", nodeEnv: "production" }),
    ).toThrow(/disabled/);
    expect(assertTestDatabaseConfig(VERCEL_PREVIEW_TEST).database).toBe("ycasumsilui_test");
  });
});

describe("VERCEL_ENV=development and unknown environments", () => {
  it("accepts the exact development pairing only", () => {
    const config = validateDatabaseConfig(VERCEL_DEV);
    expect(config.databaseEnabled).toBe(true);
    expect(config.database).toBe("ycasumsilui_dev");
    expect(() =>
      validateDatabaseConfig({ ...VERCEL_DEV, mongoDatabase: "ycasumsilui_test" }),
    ).toThrow(/MONGODB_DATABASE/);
    expect(() =>
      validateDatabaseConfig({ ...VERCEL_DEV, mongoDatabase: "ycasumsilui_production" }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("unknown or empty VERCEL_ENV fails closed before any pairing is accepted", () => {
    for (const bad of ["staging", "test", "Production", "PREVIEW", ""]) {
      expect(() => validateDatabaseConfig({ ...VERCEL_PROD, vercelEnv: bad })).toThrow(
        /VERCEL_ENV/,
      );
    }
    expect(fakeClients()).toHaveLength(0);
  });

  it("local behavior is preserved when VERCEL_ENV is unset", () => {
    const config = validateDatabaseConfig({
      nodeEnv: "development",
      mongoUri: fakeUri("local-dev"),
      mongoDatabase: "ycasumsilui_dev",
    });
    expect(config.databaseEnabled).toBe(true);
    expect(config.vercelEnvironment).toBeNull();
    expect(config.database).toBe("ycasumsilui_dev");
  });

  it("error messages never contain the URI, password, or hostname", () => {
    let message = "";
    try {
      validateDatabaseConfig({
        ...VERCEL_PREVIEW_TEST,
        mongoDatabase: "ycasumsilui_production",
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("ycasumsilui_test");
    expect(message).not.toContain("fake-password-vercel-preview-test");
    expect(message).not.toContain("cluster0.example.mongodb.net");
    expect(message).not.toContain("mongodb+srv://");
  });
});
