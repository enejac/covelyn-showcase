<img src="docs/brand/mark.svg" width="48" alt="" />

# Covelyn — CRM for insurance agencies

[![QA](https://github.com/enejac/covelyn-showcase/actions/workflows/qa.yml/badge.svg?branch=main)](https://github.com/enejac/covelyn-showcase/actions/workflows/qa.yml)
[![Black-box tests](https://img.shields.io/badge/black--box%20tests-48%20Playwright%20%2B%20k6-1f5f4a)](qa/)
[![Private suite](https://img.shields.io/badge/unit%20%2B%20integration-99%20passing-1f5f4a)](#quality--test-automation)
[![Test report](https://img.shields.io/badge/report-latest%20run-e3a52b)](https://enejac.github.io/covelyn-showcase/)

Institutional-grade client, policy and commission management for insurance agencies: versioned commission rules, a career ladder with team overrides, insurer statement import with automatic matching, reconciliation to the cent, and month confirmation that the database itself makes immutable.

> **Background.** Based on a production CRM I designed and built for an insurance agency (in live use since October 2026; code is client-owned, so this is an independent clean-room reimplementation). All insurers, products, rates, people and amounts in this repository are fictional.

**Live demo:** https://covelyn.vercel.app — Login: demo / demo (synthetic data only).

**This repository is a case study.** The complete application (source, migrations, tests, CI) lives in a private repository; access for reviewers is available on request. Below: the problem, the design decisions, screenshots and a few short excerpts of the core code.

![Settlement of an open month](docs/screenshots/03-settlement-open-month.png)

## The problem

An agency sells policies from several insurers through a hierarchy of agents. Every month each insurer sends a commission statement in its own file layout. The agency has to:

1. match every statement line to a policy it knows,
2. check that the insurer paid what the contracts say (to the cent),
3. split the commission between the selling agent and their mentors according to a points-based career ladder,
4. pay year-1 commission upfront on some products and claw it back if the policy is cancelled early,
5. close the month so that nobody — not even an administrator with database access — can quietly change it afterwards.

Spreadsheets fail at exactly these points: rates get hardcoded, a late correction changes last month, nobody can say who changed what.

## What it does

| Area | Implemented |
| --- | --- |
| Clients & policies | Persons and companies, policies with annual premium and 1/2/4/12 installments, cancellation |
| Insurers & products | Insurers, products (life / non-life), per-insurer statement column layout stored as data |
| Commission rules | Versioned per product with validity dates; year-1 and renewal rates; commission years; per-installment or upfront payout; points-based products; clawback schedule by paid installments. Entered in the admin UI, never in code |
| Career ladder | Levels with point thresholds, commission share and point value; opening balances; promotions take effect from the **next** month |
| Settlement engine | Own production, team overrides (telescoping differential up the mentor chain), clawback lines (negative), career points |
| Statement import | CSV and XLSX, all-or-nothing validation with per-line errors, duplicate-file detection, matching by insurer + normalised policy number, unmatched/ambiguous rows to a notification queue |
| Reconciliation | Per insurer: stated vs expected commission, unmatched rows, rows without a rule; a month only balances at a difference of exactly 0 |
| Month confirmation | Typed confirmation, recalculation in the same transaction, career points booked, SHA-256 checksum of all lines, database-level lock |
| Printable statement | Per agent and month: own production, team production, clawbacks, totals; print/PDF stylesheet |
| Security | RBAC (admin / agent, agents see only their own downline), scrypt passwords, hashed session tokens, AES-256-GCM field encryption of client PII with key rotation, keyed blind index, security headers |
| Audit | Every write is logged in the same transaction; append-only table enforced by triggers; personal data redacted |
| Access | One settings page for password change, TOTP two-factor (QR + recovery codes), passkeys (WebAuthn), sessions, and a forgotten-password flow. Login is rate-limited. The public `demo` account can view the agency like an administrator but cannot change rules, users, or its own access settings |

## Architecture

```mermaid
flowchart LR
  UI["Next.js App Router<br/>server components + server actions"] --> ACT["Server actions<br/>Zod validation"]
  ACT --> SVC["Services<br/>RBAC · audit · transactions"]
  SVC --> DOM["Pure domain core<br/>engine · ladder · reconciliation · matching · money"]
  SVC --> CRY["AES-256-GCM<br/>field encryption"]
  SVC --> PG[("PostgreSQL<br/>integrity triggers ·<br/>exclusion constraints")]
  FILES[("Insurer statements<br/>CSV / XLSX")] --> ACT
```

More detail, including the monthly settlement sequence, in [docs/architecture.md](docs/architecture.md).

## Key design decisions

**Confirmed periods are immutable — enforced by the database, not just the app.** Triggers reject any insert, update or delete of settlement lines, statement rows, imports and career points that belong to a confirmed month, and a confirmed period can never be reopened. Confirmation stores a SHA-256 checksum over all lines, so integrity can be re-verified at any time. Corrections go into the next open month, which is how accounting works anyway.

**No hardcoded rates.** The engine (`src/domain/commission/engine.ts`) contains no percentages, point values or thresholds. Rules are versioned rows with validity dates; a PostgreSQL exclusion constraint makes overlapping versions impossible, and triggers make saved versions immutable (only an open-ended version may be closed by a newer one). If no rule applies, the engine reports `no_rule` instead of guessing, and the month cannot be confirmed.

**Exact money.** Amounts are integer cents (`bigint`), rates are integer basis points, multiplication goes through `BigInt` with explicit commercial rounding. Team overrides use a telescoping differential, so the hierarchy is always paid exactly `value(highest level in chain)` with zero rounding drift — a property the tests check on thousands of random hierarchies.

**Pure core, thin shell.** Everything that decides money is a pure function of its inputs. That is why it can be property-tested, and why the same code runs in the UI, in the seed script and in tests.

**Encryption of personal data.** Client names, emails, phones, addresses and tax IDs are encrypted with AES-256-GCM per field; the column name is bound as additional authenticated data so ciphertexts cannot be swapped between columns. Keys come from the environment, carry an id, and old keys stay readable for rotation. A keyed HMAC blind index allows exact lookup by email without decrypting.

**Audit everything, leak nothing.** Each service writes its audit entry inside the same transaction as the change. The audit table is append-only (UPDATE, DELETE and TRUNCATE are rejected by triggers). PII keys are redacted before they reach the log: it records *that* a field changed, never the value.

**Additive-only migrations.** `pnpm db:check` (also run before every migration and in CI) rejects any migration containing `DROP`, `TRUNCATE`, `RENAME`, column type changes or data `DELETE`/`UPDATE`. Destructive changes are an operational procedure with a backup, never a deploy side effect.

**Backup before deploy.** The production system this is based on follows a fixed routine: encrypted database backup, row counts and checksums before and after, rollback on any unexplained change. The same discipline is reflected here: migrations are additive, demo tooling refuses to run against anything that is not `localhost` or explicitly flagged `DEMO_MODE=1`, and confirmed data carries checksums that a post-deploy check can verify.

## Screenshots (synthetic data)

| | |
| --- | --- |
| ![Overview](docs/screenshots/02-overview.png) | ![Confirmed month](docs/screenshots/04-settlement-confirmed-month.png) |
| ![Career ladder](docs/screenshots/06-agents-career-ladder.png) | ![Commission rules](docs/screenshots/07-commission-rules.png) |
| ![Notifications](docs/screenshots/08-notifications.png) | ![Audit log](docs/screenshots/10-audit-log.png) |

Printable settlement statement:

![Statement](docs/screenshots/05-settlement-statement.png)

Mobile (390px):

| | |
| --- | --- |
| ![Sign in on a phone](docs/screenshots/11-sign-in-mobile.png) | ![Overview on a phone](docs/screenshots/12-overview-mobile.png) |

## Code excerpts

Short, curated extracts from the private repository (read-only, not runnable on their own):

| File | What it shows |
| --- | --- |
| [excerpts/commission-engine.ts](excerpts/commission-engine.ts) | Settlement engine core: rule lookup, `no_rule` instead of guessing, upfront advances, points method, clawbacks, telescoping team differential |
| [excerpts/commission-engine.test.ts](excerpts/commission-engine.test.ts) | Example-based clawback and promotion tests plus property-based invariants (fast-check) over random ladders and hierarchies |
| [excerpts/reconciliation.ts](excerpts/reconciliation.ts) | Per-insurer reconciliation: a month balances only at a difference of exactly 0 |
| [excerpts/money.ts](excerpts/money.ts) | Integer-cent money, basis-point rates and `BigInt` commercial rounding |

## Quality & test automation

Two layers of tests: a private white-box suite that lives with the source, and a public **black-box suite in [`qa/`](qa/)** that tests the live demo from the outside like a user would. The public suite runs in GitHub Actions on every push and pull request and every night after the demo resets. Each run publishes its HTML report to **[GitHub Pages](https://enejac.github.io/covelyn-showcase/)** and as a build artifact.

![Playwright run against the live demo](docs/media/playwright-run.gif)

### Test pyramid

| Layer | Where | What it covers | Count |
| --- | --- | --- | --- |
| Unit | private | money, periods, career ladder, rules, settlement engine, reconciliation, matching, parsing, field encryption, guards, TOTP, login identifiers, demo role | 89 |
| ↳ Property-based (fast-check) | private, inside unit | the money engine: rounding bounds, exact allocation, hierarchy payout bound, order independence, clawback bound, reconciliation identity, period arithmetic | 12 properties |
| Integration (real PostgreSQL 17) | private | encryption at rest, rule-versioning constraints, import/matching/notifications, confirmation blockers, period lock, append-only audit, RBAC scope, checksum | 10 |
| E2E (seeded local stack) | private | auth redirect, bad password, confirmed month + statement, upload + duplicate rejection, notifications, agent scoping | 6 |
| **E2E UI** (Playwright, Page Objects) | **public [`qa/tests/e2e`](qa/tests/e2e)** | demo/demo login, wrong password, no user enumeration, rate-limit lockout, sign-out, navigation through clients/policies/settlements/reconciliation, RBAC (demo cannot change rules, insurers, users, the ladder, imports or confirm a month), print + PDF statement, desktop layout regression | 20 (desktop) |
| **Mobile** (Playwright, Pixel 7) | **public** | grouped hamburger menu, tables as cards with no sideways scroll, 44 px tap targets | 3 |
| **API** (Playwright `request`) | **public [`qa/tests/api`](qa/tests/api)** | health, security headers, noindex, no source maps, auth enforcement, forged cookie, cron endpoint rejects calls without its secret, session-cookie flags, 12 readable routes, 404s | 25 |
| **Load smoke** (k6) | **public [`qa/k6`](qa/k6)** | 5 virtual users for 30 s on login, health and the dashboard; thresholds on error rate (< 1 %), p95 latency (< 2 s overall, login < 1.5 s, dashboard < 2.5 s) and checks (> 99 %) | 1 scenario |

Coverage of the private unit and integration suite (Vitest, v8): **90.6 % statements, 95.5 % lines** of the domain core and security modules (measured 2026-12-06).

![HTML report of a run](docs/media/playwright-report.png)

### Design notes

- **Page Object pattern** in [`qa/pages`](qa/pages); tests read as behaviour (`cannot recalculate or confirm an open month`), selectors use roles and labels, not CSS.
- **Writes are attempted for real.** RBAC tests submit the forms and assert that the server refuses them. Hiding a button is not counted as access control.
- **Safe on a shared public demo.** The rate-limit test uses a random **non-existent** username, so only that name's counter is locked. It runs once, serially, below the per-IP limit, and the next successful demo sign-in clears the runner's IP counter. Real visitors are never affected. The demo data is reset every night.
- **k6 and the session.** Sign-in is a server action that k6 cannot drive, so CI passes the session cookie from the Playwright setup to k6 and masks it in the logs.
- **Found a real bug.** While recording the run above, the video showed the mobile menu's *Close* button over the logo on desktop. A component CSS class was overriding the `md:hidden` utility. It was fixed in the app, and a regression test now guards it (`desktop layout shows the sidebar without the mobile menu controls`).

### Run it

```bash
cd qa
npm ci
npx playwright install chromium
npm test                 # all Playwright projects against https://covelyn.vercel.app
npm run test:e2e         # UI only (desktop + mobile)
npm run test:api         # API only
npm run report           # open the HTML report
k6 run k6/smoke.js       # load smoke (public pages; add DEMO_SESSION=... for the dashboard)
BASE_URL=http://localhost:3000 npm test   # against another instance
```

### How these tests were made

I designed the test strategy, the cases and the safety constraints as a QA engineer. The code was written with an AI coding agent (Cursor) under my direction. I reviewed every test and verified the suite against the live demo before merging.

The private repository's pipeline runs typecheck, lint, an additive-only migration check, unit and integration tests with coverage, a full synthetic seed, a production build and its own Playwright suite against PostgreSQL 17.

## Stack

TypeScript · Next.js 16 (App Router, server actions) · React 19 · PostgreSQL 17 · Drizzle ORM · Zod · Tailwind CSS 4 · Vitest + fast-check · Playwright · GitHub Actions · Docker Compose · Vercel + serverless Postgres for the demo

## License

Proprietary — all rights reserved. See [LICENSE](LICENSE).
