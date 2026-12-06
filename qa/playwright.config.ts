import { defineConfig, devices } from "@playwright/test";

/**
 * Black-box suite against the public Covelyn demo. Nothing here needs the app
 * source or any secret: the only credential is the public demo/demo account.
 */
export const BASE_URL = process.env.BASE_URL ?? "https://covelyn.vercel.app";
export const DEMO_STATE = ".auth/demo.json";
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "tests",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // Keep the load on the shared demo light.
  workers: CI ? 2 : 3,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["junit", { outputFile: "results/junit.xml" }],
    ...(CI ? ([["github"]] as const) : []),
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // QA_VIDEO=1 records every test (used to make the README animation).
    video: process.env.QA_VIDEO ? "on" : "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "api",
      testDir: "tests/api",
      dependencies: ["setup"],
    },
    {
      name: "desktop",
      testDir: "tests/e2e",
      dependencies: ["setup"],
      grepInvert: /@mobile/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, storageState: DEMO_STATE },
    },
    {
      name: "mobile",
      testDir: "tests/e2e",
      dependencies: ["setup"],
      grep: /@mobile/,
      use: { ...devices["Pixel 7"], storageState: DEMO_STATE },
    },
  ],
});
