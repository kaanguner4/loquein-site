// Indexing follows the build target (APP_URL): production is indexable (no noindex anywhere, robots.txt allows crawling
// and names the sitemap); preview stays noindex with Disallow: / (LP-go, 3 Dec 2026). Headers: headers.spec.ts.
import { request as pwRequest } from "@playwright/test";
import { accessHeaders, EXPECTED_TARGET, expectNoProblems, NOT_FOUND_PATH, PAGES, test } from "./fixtures";

const ROBOTS = {
  production: "User-agent: *\nAllow: /\n\nSitemap: https://loquein.com/sitemap.xml\n",
  preview: "# Preview host: nothing may be crawled.\nUser-agent: *\nDisallow: /\n",
};

test(`indexing: robots.txt for the ${EXPECTED_TARGET} target`, async ({ baseURL }) => {
  // A plain request context does not pass through the Access routing of the page context: send the service token.
  const api = await pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: accessHeaders(),
    ignoreHTTPSErrors: !process.env.BASE_URL,
  });
  const body = await (await api.get("/robots.txt")).text();
  await api.dispose();
  expectNoProblems(
    body === ROBOTS[EXPECTED_TARGET] ? [] : [`robots.txt is not the ${EXPECTED_TARGET} file: ${JSON.stringify(body)}`],
  );
});

for (const path of [...PAGES, NOT_FOUND_PATH]) {
  test(`indexing: ${path} meta robots (${EXPECTED_TARGET})`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });
    const metas = await page
      .locator('meta[name="robots"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("content")));
    const problems: string[] = [];
    if (EXPECTED_TARGET === "production" && metas.length)
      problems.push(`production page has meta robots ${JSON.stringify(metas)}`);
    if (EXPECTED_TARGET === "preview" && !(metas.length === 1 && /noindex/.test(metas[0] ?? "")))
      problems.push(`preview page needs one noindex meta robots, got ${JSON.stringify(metas)}`);
    expectNoProblems(problems);
  });
}
