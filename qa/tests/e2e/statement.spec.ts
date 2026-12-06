import { expect, test } from "@playwright/test";
import { DATASET } from "../../pages/data";
import { PeriodPage } from "../../pages/SettlementsPage";

test.describe("Printable settlement statement", () => {
  test("statement opens from a confirmed month and renders a clean PDF", async ({ page, browserName }, testInfo) => {
    test.skip(browserName !== "chromium", "page.pdf() is Chromium-only");
    const period = new PeriodPage(page);
    await period.open(DATASET.confirmedPeriod.id, DATASET.confirmedPeriod.label);
    const statement = await period.openStatementFor(DATASET.agent);
    await statement.expectLoaded();
    await expect(statement.printButton).toBeVisible();
    await expect(statement.sheet).toContainText(DATASET.agent);

    // In print media the app chrome disappears and only the statement remains.
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("aside")).toBeHidden();
    await expect(statement.printButton).toBeHidden();
    await expect(statement.sheet).toBeVisible();

    const pdf = await page.pdf({ format: "A4", printBackground: true });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(10_000);
    await testInfo.attach("statement.pdf", { body: pdf, contentType: "application/pdf" });
  });
});
