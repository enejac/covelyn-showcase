import { expect, test } from "@playwright/test";

test.describe("Public endpoints", () => {
  test("GET /api/health returns ok as JSON", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  test("security headers are set on every response", async ({ request }) => {
    const res = await request.get("/login");
    const h = res.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["referrer-policy"]).toBe("same-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("GET /login renders the sign-in page with the public demo credentials", async ({ request }) => {
    const res = await request.get("/login");
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain("Sign in");
    expect(html).toContain("Public demo login");
  });

  test("the demo is marked noindex", async ({ request }) => {
    const html = await (await request.get("/login")).text();
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  });

  test("forgot and reset pages are reachable without a session", async ({ request }) => {
    for (const path of ["/forgot", "/reset"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
    }
  });

  test("browser source maps are not served", async ({ request }) => {
    const html = await (await request.get("/login")).text();
    const chunk = html.match(/\/_next\/static\/[^"]+\.js/)?.[0];
    expect(chunk, "a JS chunk is referenced").toBeTruthy();
    const js = await request.get(chunk!);
    expect(js.status()).toBe(200);
    expect(await js.text()).not.toContain("sourceMappingURL");
    expect((await request.get(`${chunk}.map`)).status()).not.toBe(200);
  });

  test("unknown routes do not reveal whether they exist to anonymous visitors", async ({ request }) => {
    const res = await request.get("/does-not-exist", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/login/);
  });
});

test.describe("Auth enforcement", () => {
  const protectedRoutes = ["/", "/clients", "/policies", "/agents", "/periods", "/periods/2026-10", "/imports", "/notifications", "/insurers", "/audit", "/access"];

  test("protected routes redirect to /login without a session cookie", async ({ request }) => {
    for (const path of protectedRoutes) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBeGreaterThanOrEqual(300);
      expect(res.status(), path).toBeLessThan(400);
      expect(res.headers()["location"], path).toMatch(/\/login$/);
    }
  });

  test("a forged session cookie is not accepted", async ({ playwright, baseURL }) => {
    const ctx = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { cookie: "cv_session=forged-token-value-that-does-not-exist" },
    });
    const res = await ctx.get("/clients");
    expect(res.url()).toMatch(/\/login$/);
    expect(await res.text()).toContain("Sign in");
    await ctx.dispose();
  });

  test("the demo-reset cron endpoint rejects calls without the secret", async ({ request }) => {
    expect((await request.get("/api/cron/reset-demo")).status()).toBe(401);
    const wrong = await request.get("/api/cron/reset-demo", { headers: { authorization: "Bearer not-the-secret" } });
    expect(wrong.status()).toBe(401);
  });
});
