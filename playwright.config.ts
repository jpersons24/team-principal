import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:3210";

export default defineConfig({
  testDir: "e2e",
  // The test takes about 20 seconds on a fast machine, and longer on GitHub’s machines.
  timeout: 180_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: url, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  // Plays the last production build. Stops if something else has the port.
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3210",
    url,
    reuseExistingServer: false,
  },
});
