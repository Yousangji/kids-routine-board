import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const PORT = 3101;

/**
 * Fake secrets for the test server, generated per run in the parent process. Workers inherit them
 * through the environment, so every process agrees and nothing credential-like is committed.
 */
process.env.E2E_PASSPHRASE ??= randomBytes(12).toString("hex");
process.env.E2E_SESSION_SECRET ??= randomBytes(32).toString("hex");

const next = "node node_modules/next/dist/bin/next";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  expect: { timeout: 5000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: "webkit",
    timezoneId: "Asia/Seoul",
    locale: "ko-KR",
    hasTouch: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "ipad-landscape", use: { viewport: { width: 1180, height: 820 } } },
    { name: "ipad-portrait", use: { viewport: { width: 820, height: 1180 } } },
  ],
  webServer: {
    // A production build, because the service worker only exists there.
    command: `${next} build --webpack && ${next} start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      BOARD_PASSPHRASE: process.env.E2E_PASSPHRASE,
      SESSION_SECRET: process.env.E2E_SESSION_SECRET,
    },
  },
});
