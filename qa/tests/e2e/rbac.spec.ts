import { expect, test } from "@playwright/test";
import { AccessPage, AgentsPage, ImportsPage, InsurersPage } from "../../pages/AdminPages";
import { DATASET, DEMO_DISABLED } from "../../pages/data";
import { PeriodPage } from "../../pages/SettlementsPage";

/**
 * The public demo account has an administrator's read access but must not be able to change anything that would
 * break the demo for the next visitor. Each write below is attempted for real and must be refused by the server.
 */
test.describe("Demo account permissions (RBAC)", () => {
  test("cannot add a commission rule version", async ({ page }) => {
    const insurers = new InsurersPage(page);
    await insurers.open();
    await insurers.openInsurer(DATASET.insurers[0]);
    const status = await insurers.submitRuleVersion("2099-01-01");
    await expect(status).toHaveText(DEMO_DISABLED);
    await page.reload();
    await expect(page.getByText("2099-01-01")).toHaveCount(0);
  });

  test("cannot add an insurer", async ({ page }) => {
    const insurers = new InsurersPage(page);
    await insurers.open();
    const card = insurers.addInsurerCard;
    await card.locator('input[name="code"]').fill("QAX");
    await card.locator('input[name="name"]').fill("QA Probe Insurer");
    for (const field of ["policyNumber", "installmentNo", "premium", "commission"]) await card.locator(`input[name="${field}"]`).fill(field);
    await card.getByRole("button", { name: "Add insurer" }).click();
    await expect(card.getByRole("status")).toHaveText(DEMO_DISABLED);
    await page.reload();
    await expect(page.getByText("QA Probe Insurer")).toHaveCount(0);
  });

  test("cannot add agents, change mentors or edit the career ladder", async ({ page }) => {
    const agents = new AgentsPage(page);
    await agents.open();
    await expect(agents.card("Career ladder")).toBeVisible();
    await expect(agents.card("Mentor hierarchy")).toBeVisible();
    await expect(agents.card("New agent")).toHaveCount(0);
    await expect(agents.card("Change mentor")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save level" })).toHaveCount(0);
  });

  test("cannot recalculate or confirm an open month", async ({ page }) => {
    const period = new PeriodPage(page);
    await period.open(DATASET.openPeriod.id, DATASET.openPeriod.label);
    await expect(period.reconciliation).toBeVisible();
    await expect(period.confirmButton).toHaveCount(0);
    await expect(period.recalculateButton).toHaveCount(0);
    await expect(page.getByText("Recalculating and confirming a month are disabled for the demo account.")).toBeVisible();
  });

  test("cannot import an insurer statement", async ({ page }) => {
    const imports = new ImportsPage(page);
    await imports.open();
    const csv = "policy_number,installment,premium,commission,event\nATM/26/99999,1,10.00,1.00,payment\n";
    const status = await imports.upload(DATASET.insurers[2], DATASET.openPeriod.id, {
      name: `qa-probe-${Date.now()}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await expect(status).toHaveText(DEMO_DISABLED);
  });

  test("cannot change its password, enable two-factor or add passkeys", async ({ page }) => {
    const access = new AccessPage(page);
    await access.open();
    await expect(page.getByText(/disabled in the demo account/i)).toBeVisible();
    await expect(access.card("Password")).toContainText("disabled in demo");
    await expect(access.card("Two-factor authentication")).toContainText("disabled in demo");
    await expect(page.getByRole("button", { name: "Update password" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Set up authenticator" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add a passkey" })).toHaveCount(0);
  });
});
