import { expect, type Page } from "@playwright/test";

export class ClientsPage {
  constructor(private readonly page: Page) {}

  get rows() {
    return this.page.locator("table.table tbody tr");
  }

  async open() {
    await this.page.goto("/clients");
    await expect(this.page.getByRole("heading", { level: 1, name: "Clients" })).toBeVisible();
  }

  async search(text: string) {
    await this.page.getByPlaceholder("Search name, reference or email").fill(text);
    await this.page.getByRole("button", { name: "Search" }).click();
    await expect(this.page).toHaveURL((url) => url.searchParams.get("q") === text);
  }

  async openFirstClient() {
    const link = this.rows.first().getByRole("link").first();
    const name = (await link.innerText()).trim();
    await link.click();
    await expect(this.page.getByRole("heading", { level: 1, name })).toBeVisible();
    return name;
  }
}
