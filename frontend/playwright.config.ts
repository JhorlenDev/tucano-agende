import { defineConfig, devices } from "@playwright/test";

/**
 * E2E contra a stack local (docker compose up). Prioriza viewport de celular.
 * BASE_URL padrão: http://127.0.0.1:3010. O setup global recria os dados de demonstração.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:3010",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /(public-booking|panel-smoke|platform)\.spec\.ts/ },
  ],
});
