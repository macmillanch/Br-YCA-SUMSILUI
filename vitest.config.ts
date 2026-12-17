import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    env: {
      BCRYPT_ROUNDS: "4",
      NODE_ENV: "test",
      // Unit tests run entirely on in-memory fakes/mocks: the DB layer is
      // mocked in every suite that touches it, so this URI is NEVER dialed.
      // The `.invalid` host guarantees that an accidental connection fails
      // DNS instead of reaching any real database. There is deliberately no
      // localhost fallback (Phase 4B-2): the values only satisfy the startup
      // environment->database binding in src/lib/env.ts.
      MONGODB_URI: "mongodb+srv://unit-tests:unit-tests-only@unit-tests.invalid/?retryWrites=true&w=majority",
      MONGODB_DATABASE: "ycasumsilui_test",
    },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
