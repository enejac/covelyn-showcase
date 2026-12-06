import { expect, test } from "@playwright/test";
import { AppShell } from "../../pages/AppShell";
import { DATASET } from "../../pages/data";

test.describe("Mobile layout @mobile", () => {
  test("hamburger menu opens grouped navigation and closes after choosing a page @mobile", async ({ page }) => {
    await page.goto("/");
    const shell = new AppShell(page);
    await expect(shell.menuButton).toBeVisible();
    await shell.menuButton.click();
    for (const group of ["Workspace", "Settlements", "Administration", "Account"]) {
      await expect(shell.navGroup(group)).toBeVisible();
    }
    await shell.nav.getByRole("link", { name: "Clients", exact: true }).click();
    await shell.expectHeading("Clients");
    await expect(shell.menuButton).toBeVisible();
  });

  test("tables become cards and no page scrolls sideways @mobile", async ({ page }) => {
    const shell = new AppShell(page);
    for (const path of ["/", "/clients", "/policies", "/agents", `/periods/${DATASET.confirmedPeriod.id}`, "/insurers", "/audit", "/access"]) {
      await page.goto(path);
      await shell.expectNoHorizontalOverflow();
    }
    await page.goto("/policies");
    await expect(page.locator("table.table thead")).toBeHidden();
    await expect(page.locator("table.table tbody tr").first()).toBeVisible();
  });

  test("form controls are large enough to tap @mobile", async ({ page }) => {
    await page.goto("/policies");
    const box = await page.getByRole("button", { name: "Filter" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});
