import { defineConfig, devices } from "@playwright/test";

// Set PW_PORT to run several projects at once, each with its own server and database.
const PORT = Number(process.env.PW_PORT ?? 3123);
// Uses the browser already on the computer. Set PW_CHANNEL=chrome where Edge is not installed.
const channel = process.env.PW_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, channel, trace: "retain-on-failure" },
  projects: [
    { name: "api", testMatch: "api.spec.ts" },
    { name: "mobile", testMatch: "ui.spec.ts", use: { ...devices["Pixel 7"], channel } },
    { name: "desktop", testMatch: "ui.spec.ts", use: { ...devices["Desktop Chrome"], channel } },
  ],
  // Run `npm run build` first. Uses a fresh in-memory database, never the one in .env.
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    env: { LOCAL_DB: "test", DATABASE_URL: "", ADMIN_PASSWORD: "local-test-only-password" },
  },
});
