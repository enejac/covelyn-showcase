import { expect, test } from "@playwright/test";
import { AppShell } from "../../pages/AppShell";
import { ClientsPage } from "../../pages/ClientsPage";
import { DATASET } from "../../pages/data";
import { PoliciesPage } from "../../pages/PoliciesPage";
import { PeriodPage, SettlementsPage } from "../../pages/SettlementsPage";

test.describe("Navigation and core screens", () => {
  test("sidebar reaches every section the demo account can see", async ({ page }) => {
    await page.goto("/");
    const shell = new AppShell(page);
    const sections = [
      ["Clients", "Clients"],
      ["Policies", "Policies"],
      ["Agents & ladder", "Agents & career ladder"],
      ["Settlements", "Monthly settlements"],
      ["Statement imports", "Statement imports"],
      ["Notifications", "Notifications"],
      ["Insurers & rules", "Insurers & commission rules"],
      ["Audit log", "Audit log"],
      ["Access", "Access"],
    ] as const;
    for (const [link, heading] of sections) {
      await shell.goTo(link);
      await shell.expectHeading(heading);
    }
  });

  // Regression: a component CSS class once overrode the md:hidden utility and showed the drawer's
  // "Close" button on top of the logo on desktop. Found while recording this suite's run video.
  test("desktop layout shows the sidebar without the mobile menu controls", async ({ page }) => {
    await page.goto("/");
    const shell = new AppShell(page);
    await expect(shell.nav).toBeVisible();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Close menu" }).filter({ hasText: "Close" })).toBeHidden();
    await shell.expectNoHorizontalOverflow();
  });

  test("clients: list, search and open a client with its policies", async ({ page }) => {
    const clients = new ClientsPage(page);
    await clients.open();
    await expect(clients.rows.first()).toBeVisible();
    expect(await clients.rows.count()).toBeGreaterThan(10);
    await clients.search("(demo)");
    await expect(clients.rows.first()).toContainText("(demo)");
    await clients.openFirstClient();
    await expect(page.getByRole("heading", { name: /^Policies \(\d+\)$/ })).toBeVisible();
  });

  test("policies: filtering by insurer and status narrows the list", async ({ page }) => {
    const policies = new PoliciesPage(page);
    await policies.open();
    const all = await policies.counts();
    expect(all.shown).toBe(all.total);
    await policies.filter({ insurer: DATASET.insurers[1] });
    const byInsurer = await policies.counts();
    expect(byInsurer.shown).toBeGreaterThan(0);
    expect(byInsurer.shown).toBeLessThan(all.total);
    await expect(policies.rows.first()).toContainText(DATASET.insurers[1]);
    await policies.filter({ status: "Cancelled" });
    await expect(policies.rows.first()).toContainText("Cancelled");
  });

  test("settlements: a confirmed month is locked and every insurer balances to zero", async ({ page }) => {
    const settlements = new SettlementsPage(page);
    await settlements.open();
    const period = await settlements.openPeriod(DATASET.confirmedPeriod.label);
    await expect(page.getByText("Confirmed · locked").first()).toBeVisible();
    for (const insurer of DATASET.insurers) {
      const row = period.reconciliationRow(insurer);
      await expect(row).toContainText("Balanced");
      await expect(row.locator("td").nth(5)).toHaveText("€0.00");
    }
  });

  test("reconciliation: the open month shows unmatched statement rows and is not balanced", async ({ page }) => {
    const period = new PeriodPage(page);
    await period.open(DATASET.openPeriod.id, DATASET.openPeriod.label);
    await expect(page.getByText("Open", { exact: true })).toBeVisible();
    await expect(page.getByText(/figures are a draft until the month is confirmed/)).toBeVisible();
    await expect(period.reconciliation).toContainText("Not balanced");
    await expect(period.reconciliationRow(DATASET.insurers[0])).toContainText(/\d+ · €/);
    await page.goto("/notifications");
    await expect(page.getByText(/does not match any policy/).first()).toBeVisible();
  });
});
