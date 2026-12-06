import { expect, type Page } from "@playwright/test";

export class PoliciesPage {
  constructor(private readonly page: Page) {}

  get rows() {
    return this.page.locator("table.table tbody tr");
  }

  get counter() {
    return this.page.getByText(/^\d+ of \d+ policies$/);
  }

  async open() {
    await this.page.goto("/policies");
    await expect(this.page.getByRole("heading", { level: 1, name: "Policies" })).toBeVisible();
  }

  async filter({ insurer, status }: { insurer?: string; status?: "Active" | "Cancelled" }) {
    if (insurer) await this.page.locator('select[name="insurer"]').selectOption({ label: insurer });
    if (status) await this.page.locator('select[name="status"]').selectOption({ label: status });
    await this.page.getByRole("button", { name: "Filter" }).click();
    await this.page.waitForURL(/\/policies\?/);
  }

  async counts() {
    const [, shown, total] = (await this.counter.innerText()).match(/^(\d+) of (\d+)/) ?? [];
    return { shown: Number(shown), total: Number(total) };
  }
}
