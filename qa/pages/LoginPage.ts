import { expect, type Locator, type Page } from "@playwright/test";

export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly status: Locator;
  readonly passkeyButton: Locator;
  readonly forgotLink: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByLabel("Username or email");
    this.password = page.getByLabel("Password");
    this.submit = page.getByRole("button", { name: "Sign in", exact: true });
    this.status = page.getByRole("status");
    this.passkeyButton = page.getByRole("button", { name: "Sign in with a passkey" });
    this.forgotLink = page.getByRole("link", { name: "Forgot password?" });
  }

  async open() {
    await this.page.goto("/login");
    await expect(this.page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  }

  async signIn(username: string, password: string) {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }

  /** Submit and wait for the server action round-trip, so repeated attempts are not raced. */
  async signInAndWait(username: string, password: string) {
    await this.username.fill(username);
    await this.password.fill(password);
    const done = this.page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/login");
    await this.submit.click();
    await done;
  }

  async expectSignedIn() {
    await expect(this.page.getByRole("heading", { name: "Overview" })).toBeVisible();
  }

  async expectError(message: string | RegExp) {
    await expect(this.status).toHaveText(message);
    await expect(this.page).toHaveURL(/\/login$/);
  }
}
