import { defineConfig, devices } from "@playwright/test";

const PORTA = Number(process.env.PORT_E2E ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Serve a build de produção: rode `pnpm build` antes.
  webServer: {
    command: `pnpm exec next start -H 127.0.0.1 -p ${PORTA}`,
    url: `http://127.0.0.1:${PORTA}/_design`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
