import { defineConfig, devices } from "@playwright/test";
import { config as loadDotenv } from "dotenv";
import { assertTestDatabaseConfig, DATABASE_BY_ENVIRONMENT } from "./src/lib/database-config";

// Load the same local file the scripts use (shell values still win), then
// fail closed BEFORE any server starts: Playwright may only ever run against
// the explicit test binding (NODE_ENV=test + ycasumsilui_test). There is no
// localhost/database fallback of any kind (Phase 4B-2).
loadDotenv({ path: ".env.local" });

const testDatabase = assertTestDatabaseConfig({
  nodeEnv: "test",
  mongoUri: process.env.MONGODB_URI,
  mongoDatabase: DATABASE_BY_ENVIRONMENT.test,
});

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  // Every spec shares one test database and truncates it.
  workers: 1,
  // The suite runs against `npm run dev`, which compiles a route the first time
  // it is opened. On a cold cache that alone outlasts Playwright's 30s default.
  timeout: 120_000,
  reporter: [["list"]],
  // Assertions wait on `router.refresh()` and on a route the dev server has to
  // compile on first visit, both of which outrun the 5s default here.
  expect: { timeout: 20_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    // Unset, Playwright downloads its own pinned Chromium. Set
    // PLAYWRIGHT_CHANNEL=chrome locally to drive the installed browser
    // instead. CI leaves it unset so the pinned build stays authoritative.
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    env: {
      NODE_ENV: "test",
      MONGODB_URI: testDatabase.uri,
      MONGODB_DATABASE: DATABASE_BY_ENVIRONMENT.test,
      BCRYPT_ROUNDS: "4",
      // The suite proves what the upload screen does *without* an image store, so
      // it must not depend on whether this machine's .env.local has keys in it.
      // A real upload is exercised once the branch's own credentials exist.
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
    },
  },
});
