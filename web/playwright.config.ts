import { defineConfig, devices } from "@playwright/test";

const PORTA = Number(process.env.PORT_E2E ?? 3100);
/** A API dos e2e sobe numa porta própria, separada da 8000 do desenvolvimento. */
const PORTA_API = Number(process.env.PORT_E2E_API ?? 8765);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    // Os e2e existentes foram escritos para o tema escuro; o tema claro tem o seu spec (tema-claro.spec.ts).
    colorScheme: "dark",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // API real com o release ativo; sempre --no-access-log (o log de acesso do uvicorn traz a query).
      // Sem rate limit: os testes rodam em paralelo a partir do mesmo IP.
      command: `uv run uvicorn app.main:app --host 127.0.0.1 --port ${PORTA_API} --no-access-log`,
      cwd: "../api",
      url: `http://127.0.0.1:${PORTA_API}/api/v1/saude`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { CALC_RATE_LIMIT: "0" },
    },
    {
      // Serve a build de produção: rode `pnpm build` antes. API_URL é lida em tempo de execução pelo
      // middleware, então a mesma build serve a API dos e2e.
      command: `pnpm exec next start -H 127.0.0.1 -p ${PORTA}`,
      url: `http://127.0.0.1:${PORTA}/_design`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { NEXT_TELEMETRY_DISABLED: "1", API_URL: `http://127.0.0.1:${PORTA_API}` },
    },
  ],
});
