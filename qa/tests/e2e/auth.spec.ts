import { expect, test } from "@playwright/test";
import { AppShell } from "../../pages/AppShell";
import { DEMO_USER, nonexistentUsername } from "../../pages/data";
import { LoginPage } from "../../pages/LoginPage";

// These tests start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Authentication", () => {
  test("demo/demo signs in and lands on the agency overview", async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(DEMO_USER.username, DEMO_USER.password);
    await login.expectSignedIn();
    await expect(page.getByText("Agency-wide figures")).toBeVisible();
    await expect(page.getByText("Demo visitor").first()).toBeAttached();
  });

  test("a wrong password is rejected with a generic message", async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(DEMO_USER.username, "definitely-not-the-password");
    await login.expectError("Invalid username or password");
  });

  test("an unknown user gets the same message as a wrong password (no user enumeration)", async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(nonexistentUsername(), "whatever-password");
    await login.expectError("Invalid username or password");
  });

  test("protected pages redirect to sign-in when signed out", async ({ page }) => {
    for (const path of ["/", "/clients", "/periods/2026-10", "/insurers", "/access"]) {
      await page.goto(path);
      await expect(page, `${path} should redirect`).toHaveURL(/\/login$/);
    }
  });

  test("sign-out ends the session", async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(DEMO_USER.username, DEMO_USER.password);
    await login.expectSignedIn();
    await new AppShell(page).signOut();
    await page.goto("/clients");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("forgot-password never issues a reset link for the shared demo account", async ({ page }) => {
    await page.goto("/forgot");
    await page.getByLabel("Username or email").fill(DEMO_USER.username);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("status")).toContainText("If that account exists");
    await expect(page.getByRole("status")).not.toContainText("/reset?token=");
  });
});

/**
 * Rate limiting. The demo limits failed attempts per IP + login name (8 per 15 min) and per IP (20 per 15 min).
 * To keep this safe on a shared public demo:
 *  - the login name is random and does not exist, so the real demo account is never locked;
 *  - only the per-name limit is exercised (8 attempts), well below the per-IP limit,
 *    and a successful sign-in afterwards clears the IP counter, so the runner IP is never locked;
 *  - the test runs once per run (desktop project only), serially.
 */
test.describe("Login rate limiting", () => {
  test.describe.configure({ mode: "serial" });

  test("repeated failures for one login name are locked out, while demo/demo still works", async ({ page }) => {
    const login = new LoginPage(page);
    const ghost = nonexistentUsername();
    await login.open();
    let lockedAfter = 0;
    for (let attempt = 1; attempt <= 8; attempt++) {
      await login.signInAndWait(ghost, `wrong-${attempt}`);
      await expect(login.status).toHaveText(/Invalid username or password|Too many attempts/);
      if (/Too many attempts/.test(await login.status.innerText())) {
        lockedAfter = attempt;
        break;
      }
    }
    expect(lockedAfter, "lock-out should kick in within 8 attempts").toBeGreaterThan(0);

    // The lock is scoped to that login name: the public demo account is unaffected.
    await login.open();
    await login.signIn(DEMO_USER.username, DEMO_USER.password);
    await login.expectSignedIn();
  });
});
