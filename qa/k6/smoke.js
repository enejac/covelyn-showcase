// Light smoke/load check of the public demo. Deliberately small: 5 virtual users for 30 seconds.
// The session cookie of the public demo account is passed in by CI (see .github/workflows/qa.yml); without it,
// only the public pages are exercised.
import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "https://covelyn.vercel.app";
const SESSION = __ENV.DEMO_SESSION || "";

export const options = {
  vus: 5,
  duration: "30s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<2000"],
    "http_req_duration{page:login}": ["p(95)<1500"],
    "http_req_duration{page:dashboard}": ["p(95)<2500"],
    checks: ["rate>0.99"],
  },
};

export default function () {
  group("login page", () => {
    const res = http.get(`${BASE_URL}/login`, { tags: { page: "login" } });
    check(res, {
      "login: 200": (r) => r.status === 200,
      "login: shows the sign-in form": (r) => r.body.includes("Sign in"),
    });
  });

  group("health", () => {
    const res = http.get(`${BASE_URL}/api/health`, { tags: { page: "health" } });
    check(res, { "health: ok": (r) => r.status === 200 && r.json("status") === "ok" });
  });

  if (SESSION) {
    group("dashboard", () => {
      const res = http.get(`${BASE_URL}/`, { tags: { page: "dashboard" }, headers: { cookie: `cv_session=${SESSION}` }, redirects: 0 });
      check(res, {
        "dashboard: 200": (r) => r.status === 200,
        "dashboard: renders the overview": (r) => r.body.includes("Overview"),
      });
    });
  }

  sleep(1);
}
