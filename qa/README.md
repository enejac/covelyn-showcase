# Covelyn — black-box QA suite

Tests the public demo at **https://covelyn.vercel.app** from the outside. This folder contains no application source.

| Project | Folder | Tests |
| --- | --- | --- |
| `setup` | `tests/auth.setup.ts` | signs in as the public demo account (demo / demo) and saves the session |
| `desktop` | `tests/e2e` | 20 UI tests (Desktop Chrome, 1440×900) |
| `mobile` | `tests/e2e` (`@mobile`) | 3 UI tests (Pixel 7) |
| `api` | `tests/api` | 25 HTTP-level tests with Playwright `request` |
| k6 | `k6/smoke.js` | 5 VUs × 30 s smoke with latency and error thresholds |

```
pages/        Page Objects (LoginPage, AppShell, ClientsPage, PoliciesPage, Settlements/Period/Statement, admin pages)
pages/data.ts the known synthetic dataset the demo is reset to every night
tests/e2e/    auth, rate limiting, navigation, RBAC, printable statement, mobile
tests/api/    public endpoints and auth enforcement; authenticated read routes
k6/           load smoke
scripts/      helper that hands the demo session to k6 in CI
```

## Run

```bash
npm ci
npx playwright install chromium
npm test                  # everything
npm run test:e2e          # desktop + mobile UI
npm run test:api          # API
npm run report            # open the last HTML report
QA_VIDEO=1 npm test       # record a video of every test
BASE_URL=http://localhost:3000 npm test
```

k6 (install from https://k6.io):

```bash
k6 run k6/smoke.js                                          # public pages only
DEMO_SESSION="$(node scripts/session-cookie.mjs)" k6 run k6/smoke.js   # plus the dashboard, after `npm test`
```

## Rules the suite follows

- Only the public demo credentials are used; the repository contains no secrets.
- Write attempts are real form submissions that the server must reject. The demo data is reset every night anyway.
- The rate-limit test locks a random, non-existent login name. It never locks the demo account or a visitor's IP.
- CI: [`.github/workflows/qa.yml`](../.github/workflows/qa.yml). It runs on push, on pull requests and nightly at 05:30 UTC, after the 04:00 UTC demo reset. The HTML report goes to GitHub Pages and to the run's artifacts.
