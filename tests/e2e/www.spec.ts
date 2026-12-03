// www.loquein.com answers 301 to the apex with the same path and query. Needs the real host, so it runs only in the
// production deploy job (BASE_URL=https://loquein.com); the redirect logic itself is unit-tested (tests/unit/worker.test.ts).
import { request as pwRequest } from "@playwright/test";
import { expectNoProblems, test } from "./fixtures";

test.skip(process.env.BASE_URL !== "https://loquein.com", "www redirect is checked against production only");

for (const [from, to] of [
  ["https://www.loquein.com/en/?x=1", "https://loquein.com/en/?x=1"],
  ["https://www.loquein.com/", "https://loquein.com/"],
  ["https://www.loquein.com/de/impressum/", "https://loquein.com/de/impressum/"],
]) {
  test(`www: ${from} -> 301 ${to}`, async () => {
    const api = await pwRequest.newContext({ maxRedirects: 0 });
    const res = await api.get(from);
    const problems: string[] = [];
    if (res.status() !== 301) problems.push(`status ${res.status()} != 301`);
    if (res.headers().location !== to) problems.push(`location ${res.headers().location} != ${to}`);
    if (res.headers()["set-cookie"]) problems.push("set-cookie present");
    await api.dispose();
    expectNoProblems(problems);
  });
}
