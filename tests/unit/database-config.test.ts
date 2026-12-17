import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MongoClient } from "mongodb";
import {
  assertTestDatabaseConfig,
  DATABASE_BY_ENVIRONMENT,
  validateDatabaseConfig,
  type DatabaseConfigInput,
} from "@/lib/database-config";
import { getClient, getDb } from "@/lib/db";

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

const DEV: DatabaseConfigInput = {
  nodeEnv: "development",
  mongoUri: fakeUri("dev"),
  mongoDatabase: "ycasumsilui_dev",
};
const TEST: DatabaseConfigInput = {
  nodeEnv: "test",
  mongoUri: fakeUri("test"),
  mongoDatabase: "ycasumsilui_test",
};
const PROD: DatabaseConfigInput = {
  nodeEnv: "production",
  mongoUri: fakeUri("prod"),
  mongoDatabase: "ycasumsilui_production",
};

function fakeClients(): InstanceType<typeof MongoClient>[] {
  return (MongoClient as unknown as { instances: InstanceType<typeof MongoClient>[] }).instances;
}

beforeEach(() => {
  fakeClients().length = 0;
});

describe("environment contract (cases 1-3)", () => {
  it("case 1: valid development configuration is accepted", () => {
    const config = validateDatabaseConfig(DEV);
    expect(config.environment).toBe("development");
    expect(config.database).toBe("ycasumsilui_dev");
    expect(config.expectedDatabase).toBe(DATABASE_BY_ENVIRONMENT.development);
  });

  it("case 2: valid testing configuration is accepted", () => {
    const config = validateDatabaseConfig(TEST);
    expect(config.environment).toBe("test");
    expect(config.database).toBe("ycasumsilui_test");
  });

  it("case 3: valid production configuration is accepted without connecting", () => {
    const config = validateDatabaseConfig(PROD);
    expect(config.environment).toBe("production");
    expect(config.database).toBe("ycasumsilui_production");
    expect(fakeClients()).toHaveLength(0);
  });
});

describe("fail-closed validation (cases 4-6, 13-14)", () => {
  it("case 4: missing URI is rejected explicitly", () => {
    expect(() => validateDatabaseConfig({ ...DEV, mongoUri: undefined })).toThrow(/MONGODB_URI/);
    expect(() => validateDatabaseConfig({ ...DEV, mongoUri: "" })).toThrow(/MONGODB_URI/);
    expect(() => validateDatabaseConfig({ ...DEV, mongoUri: "   " })).toThrow(/MONGODB_URI/);
  });

  it("case 5: missing database name is rejected explicitly", () => {
    expect(() => validateDatabaseConfig({ ...DEV, mongoDatabase: undefined })).toThrow(
      /MONGODB_DATABASE/,
    );
    expect(() => validateDatabaseConfig({ ...DEV, mongoDatabase: "" })).toThrow(/MONGODB_DATABASE/);
  });

  it("case 6: unknown or missing environment is rejected", () => {
    expect(() => validateDatabaseConfig({ ...DEV, nodeEnv: "staging" })).toThrow(/NODE_ENV/);
    expect(() => validateDatabaseConfig({ ...DEV, nodeEnv: undefined })).toThrow(/NODE_ENV/);
    expect(() => validateDatabaseConfig({ ...DEV, nodeEnv: "" })).toThrow(/NODE_ENV/);
  });

  it("case 13: legacy database names are rejected for every environment", () => {
    for (const legacy of ["yca_sumsilui", "yca_sumsilui_test", "yca_mp_test"]) {
      expect(() => validateDatabaseConfig({ ...DEV, mongoDatabase: legacy })).toThrow(
        /MONGODB_DATABASE/,
      );
      expect(() => validateDatabaseConfig({ ...TEST, mongoDatabase: legacy })).toThrow(
        /MONGODB_DATABASE/,
      );
      expect(() => validateDatabaseConfig({ ...PROD, mongoDatabase: legacy })).toThrow(
        /MONGODB_DATABASE/,
      );
    }
  });

  it("case 14: missing configuration never silently selects localhost", () => {
    expect(() => validateDatabaseConfig({})).toThrow();
    expect(() =>
      validateDatabaseConfig({
        nodeEnv: "development",
        mongoUri: "mongodb://localhost:27017",
        mongoDatabase: "ycasumsilui_dev",
      }),
    ).toThrow(/loopback|localhost/i);
    expect(() =>
      validateDatabaseConfig({
        nodeEnv: "test",
        mongoUri: "mongodb://127.0.0.1:27017",
        mongoDatabase: "ycasumsilui_test",
      }),
    ).toThrow(/loopback|localhost/i);
  });

  it("rejects a URI that embeds a database name (no implicit selection from the URI)", () => {
    expect(() =>
      validateDatabaseConfig({
        ...DEV,
        mongoUri:
          "mongodb+srv://user-dev:fake-password-dev@cluster0.example.mongodb.net/ycasumsilui_dev?retryWrites=true",
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it("error messages never contain the URI or its password", () => {
    let message = "";
    try {
      validateDatabaseConfig({ ...DEV, mongoDatabase: "ycasumsilui_production" });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    expect(message).toContain("ycasumsilui_dev");
    expect(message).not.toContain("fake-password-dev");
    expect(message).not.toContain("cluster0.example.mongodb.net");
    expect(message).not.toContain("mongodb+srv://");
  });
});

describe("environment/database pairing (cases 7-12)", () => {
  it("case 7: development pointing to testing is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...DEV, mongoDatabase: DATABASE_BY_ENVIRONMENT.test }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("case 8: development pointing to production is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...DEV, mongoDatabase: DATABASE_BY_ENVIRONMENT.production }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("case 9: testing pointing to development is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...TEST, mongoDatabase: DATABASE_BY_ENVIRONMENT.development }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("case 10: testing pointing to production is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...TEST, mongoDatabase: DATABASE_BY_ENVIRONMENT.production }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("case 11: production pointing to development is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...PROD, mongoDatabase: DATABASE_BY_ENVIRONMENT.development }),
    ).toThrow(/MONGODB_DATABASE/);
  });

  it("case 12: production pointing to testing is rejected", () => {
    expect(() =>
      validateDatabaseConfig({ ...PROD, mongoDatabase: DATABASE_BY_ENVIRONMENT.test }),
    ).toThrow(/MONGODB_DATABASE/);
  });
});

describe("connection safety (cases 15-17)", () => {
  it("case 15: no database client is constructed after validation failure", async () => {
    await expect(
      getClient({ nodeEnv: "development", mongoUri: "", mongoDatabase: "ycasumsilui_production" }),
    ).rejects.toThrow();
    expect(fakeClients()).toHaveLength(0);
  });

  it("case 16: clients are cached per configuration and never shared across environments", async () => {
    const devInput: DatabaseConfigInput = { ...DEV, mongoUri: fakeUri("cache-dev") };
    const testInput: DatabaseConfigInput = { ...TEST, mongoUri: fakeUri("cache-test") };

    const devA = await getClient(devInput);
    const devB = await getClient(devInput);
    const testA = await getClient(testInput);

    expect(devB).toBe(devA);
    expect(testA).not.toBe(devA);
    expect(fakeClients()).toHaveLength(2);

    const devDb = await getDb(devInput);
    expect(devDb.databaseName).toBe("ycasumsilui_dev");
  });

  it("case 17: unit-test environment uses fake mocks and never dials Atlas", async () => {
    expect(process.env.NODE_ENV).toBe("test");
    expect(process.env.MONGODB_DATABASE).toBe("ycasumsilui_test");
    expect(process.env.MONGODB_URI).toContain(".invalid");
    const config = validateDatabaseConfig({
      nodeEnv: process.env.NODE_ENV,
      mongoUri: process.env.MONGODB_URI,
      mongoDatabase: process.env.MONGODB_DATABASE,
    });
    expect(config.database).toBe("ycasumsilui_test");
    expect(fakeClients()).toHaveLength(0);
  });
});

describe("integration/test configuration isolation (cases 18-20)", () => {
  it("case 18: integration-test configuration cannot select production", () => {
    expect(() => assertTestDatabaseConfig(PROD)).toThrow();
    expect(() =>
      assertTestDatabaseConfig({ ...TEST, mongoDatabase: DATABASE_BY_ENVIRONMENT.production }),
    ).toThrow();
    expect(() => assertTestDatabaseConfig(DEV)).toThrow();
    expect(assertTestDatabaseConfig(TEST).database).toBe("ycasumsilui_test");
  });

  it("case 19: Playwright configuration has no localhost fallback", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../../playwright.config.ts", import.meta.url)),
      "utf8",
    );
    expect(source).not.toContain("27017");
    expect(source).not.toContain("yca_sumsilui_test");
    expect(source).not.toContain("??");
    expect(source).toContain("ycasumsilui_test");
    expect(source).toContain("assertTestDatabaseConfig");
  });

  it("case 20: test seed configuration cannot select production and has no escape hatch", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../../scripts/seed-test-db.ts", import.meta.url)),
      "utf8",
    );
    expect(source).not.toContain("ALLOW_ANY_DB");
    expect(source).not.toContain("MONGODB_DB_TEST");
    expect(source).not.toContain("ycasumsilui_production");
    expect(source).toContain("DATABASE_BY_ENVIRONMENT.test");
    expect(() =>
      assertTestDatabaseConfig({ ...TEST, mongoDatabase: "ycasumsilui_production" }),
    ).toThrow();
  });
});
