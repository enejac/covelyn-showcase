// Prints the demo session cookie value saved by the Playwright setup project (used to feed the k6 smoke test).
import { readFileSync } from "node:fs";
const state = JSON.parse(readFileSync(".auth/demo.json", "utf8"));
const cookie = state.cookies.find((c) => c.name === "cv_session");
if (!cookie) {
  console.error("no cv_session cookie in .auth/demo.json; run the setup project first");
  process.exit(1);
}
process.stdout.write(cookie.value);
