import { mkdirSync } from "node:fs";
import { test as setup } from "@playwright/test";
import { DEMO_STATE } from "../playwright.config";
import { LoginPage } from "../pages/LoginPage";
import { DEMO_USER } from "../pages/data";

/** Sign in once with the public demo account and reuse the session in every authenticated test. */
setup("sign in as the public demo account", async ({ page }) => {
  mkdirSync(".auth", { recursive: true });
  const login = new LoginPage(page);
  await login.open();
  await login.signIn(DEMO_USER.username, DEMO_USER.password);
  await login.expectSignedIn();
  await page.context().storageState({ path: DEMO_STATE });
});
