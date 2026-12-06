import { expect, type Page } from "@playwright/test";

export type Section =
  | "Overview"
  | "Clients"
  | "Policies"
  | "Agents & ladder"
  | "Settlements"
  | "Statement imports"
  | "Notifications"
  | "Insurers & rules"
  | "Audit log"
  | "Access";

/** Navigation that works on both layouts: sidebar on desktop, slide-out menu on phones. */
export class AppShell {
  constructor(private readonly page: Page) {}

  get menuButton() {
    return this.page.getByRole("button", { name: "Open menu" });
  }

  /** A group heading in the side navigation (not a link). */
  navGroup(name: string) {
    return this.nav.locator("div").filter({ hasText: new RegExp(`^${name}$`) }).first();
  }

  get nav() {
    return this.page.locator("aside nav");
  }

  async goTo(section: Section) {
    if (await this.menuButton.isVisible()) await this.menuButton.click();
    await this.nav.getByRole("link", { name: section, exact: true }).click();
  }

  async expectHeading(name: string | RegExp) {
    await expect(this.page.getByRole("heading", { level: 1, name })).toBeVisible();
  }

  async expectNoHorizontalOverflow() {
    const overflow = await this.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "page is wider than the viewport").toBeLessThanOrEqual(1);
  }

  async signOut() {
    if (await this.menuButton.isVisible()) await this.menuButton.click();
    await this.page.getByRole("button", { name: "Sign out" }).click();
    await expect(this.page).toHaveURL(/\/login$/);
  }
}
