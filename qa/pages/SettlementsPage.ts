import { expect, type Locator, type Page } from "@playwright/test";

export class SettlementsPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/periods");
    await expect(this.page.getByRole("heading", { level: 1, name: "Monthly settlements" })).toBeVisible();
  }

  async openPeriod(label: string) {
    await this.page.getByRole("link", { name: label }).click();
    await expect(this.page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    return new PeriodPage(this.page);
  }
}

export class PeriodPage {
  readonly reconciliation: Locator;
  readonly agentSettlements: Locator;

  constructor(private readonly page: Page) {
    this.reconciliation = page.locator("section", { has: page.getByRole("heading", { name: "Reconciliation with insurers" }) });
    this.agentSettlements = page.locator("section", { has: page.getByRole("heading", { name: "Agent settlements" }) });
  }

  async open(id: string, label: string) {
    await this.page.goto(`/periods/${id}`);
    await expect(this.page.getByRole("heading", { level: 1, name: label })).toBeVisible();
  }

  reconciliationRow(insurer: string) {
    return this.reconciliation.locator("tbody tr", { hasText: insurer });
  }

  get confirmButton() {
    return this.page.getByRole("button", { name: "Confirm and lock" });
  }

  get recalculateButton() {
    return this.page.getByRole("button", { name: "Recalculate" });
  }

  async openStatementFor(agent: string) {
    await this.agentSettlements.locator("tbody tr", { hasText: agent }).getByRole("link", { name: "Statement →" }).click();
    return new StatementPage(this.page);
  }
}

export class StatementPage {
  readonly sheet: Locator;
  readonly printButton: Locator;

  constructor(private readonly page: Page) {
    this.sheet = page.locator("article");
    this.printButton = page.getByRole("button", { name: "Print / save as PDF" });
  }

  async expectLoaded() {
    await expect(this.page.getByRole("heading", { name: "Own production" })).toBeVisible();
    await expect(this.page.getByText("Total payout")).toBeVisible();
  }
}
