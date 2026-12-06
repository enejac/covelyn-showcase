import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { DEMO_STATE } from "../../playwright.config";

type State = { cookies: { name: string; httpOnly: boolean; secure: boolean; sameSite: string; expires: number }[] };

test.describe("Authenticated read routes (demo session)", () => {
  test.use({ storageState: DEMO_STATE });

  test("the session cookie is HttpOnly, Secure and SameSite=Lax with a bounded lifetime", () => {
    const state = JSON.parse(readFileSync(DEMO_STATE, "utf8")) as State;
    const cookie = state.cookies.find((c) => c.name === "cv_session");
    expect(cookie).toBeTruthy();
    expect(cookie!.httpOnly).toBe(true);
    expect(cookie!.secure).toBe(true);
    expect(cookie!.sameSite).toBe("Lax");
    const hours = (cookie!.expires * 1000 - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(0);
    expect(hours).toBeLessThanOrEqual(8.1);
  });

  const readable: [string, string][] = [
    ["/", "Overview"],
    ["/clients", "Clients"],
    ["/policies", "Policies"],
    ["/agents", "Agents &amp; career ladder"],
    ["/periods", "Monthly settlements"],
    ["/periods/2026-10", "October 2026"],
    ["/periods/2026-11", "November 2026"],
    ["/imports", "Statement imports"],
    ["/notifications", "Notifications"],
    ["/insurers", "Insurers &amp; commission rules"],
    ["/audit", "Audit log"],
    ["/access", "Access"],
  ];

  for (const [path, heading] of readable) {
    test(`GET ${path} returns 200 and renders "${heading.replace("&amp;", "&")}"`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/html");
      expect(await res.text()).toContain(heading);
    });
  }

  test("an unknown route returns 404 for a signed-in user", async ({ request }) => {
    const res = await request.get("/does-not-exist", { maxRedirects: 0 });
    expect(res.status()).toBe(404);
  });

  test("a period id that is not a month returns 404", async ({ request }) => {
    const res = await request.get("/periods/not-a-month", { maxRedirects: 0 });
    expect(res.status()).toBe(404);
  });
});
