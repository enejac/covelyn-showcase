import { expect, type Locator, type Page } from "@playwright/test";

/** Insurers & commission rules (catalog). Forms are visible to the demo account but every write is rejected. */
export class InsurersPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/insurers");
    await expect(this.page.getByRole("heading", { level: 1, name: "Insurers & commission rules" })).toBeVisible();
  }

  async openInsurer(name: string) {
    await this.page.getByRole("link", { name }).first().click();
    await expect(this.page.getByRole("heading", { level: 1, name })).toBeVisible();
  }

  get addInsurerCard(): Locator {
    return this.page.locator("section", { has: this.page.getByRole("heading", { name: "Add insurer" }) });
  }

  /** Fills the "Add a new rule version" form of the first product and submits it. */
  async submitRuleVersion(validFrom: string) {
    const form = this.page.locator("details", { hasText: "Add a new rule version" }).first();
    await form.locator("summary").click();
    await form.locator('input[name="validFrom"]').fill(validFrom);
    await form.locator('input[name="initialRate"]').fill("12.50");
    await form.locator('input[name="renewalRate"]').fill("4.00");
    await form.locator('input[name="commissionYears"]').fill("5");
    await form.getByRole("button", { name: "Save new version" }).click();
    return form.getByRole("status");
  }
}

export class AgentsPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/agents");
    await expect(this.page.getByRole("heading", { level: 1, name: "Agents & career ladder" })).toBeVisible();
  }

  card(title: string) {
    return this.page.locator("section", { has: this.page.getByRole("heading", { name: title, exact: true }) });
  }
}

export class ImportsPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/imports");
    await expect(this.page.getByRole("heading", { level: 1, name: "Statement imports" })).toBeVisible();
  }

  async upload(insurer: string, period: string, file: { name: string; mimeType: string; buffer: Buffer }) {
    await this.page.getByLabel("Insurer").selectOption({ label: insurer });
    await this.page.getByLabel("Period").fill(period);
    await this.page.getByLabel("File").setInputFiles(file);
    await this.page.getByRole("button", { name: "Import" }).click();
    return this.page.getByRole("status");
  }
}

export class AccessPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/access");
    await expect(this.page.getByRole("heading", { level: 1, name: "Access" })).toBeVisible();
  }

  card(title: string) {
    return this.page.locator("section", { has: this.page.getByRole("heading", { name: title, exact: true }) });
  }
}
