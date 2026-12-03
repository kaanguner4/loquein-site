// No demo form while POST /api/demo answers 503 (LP-1b): the calls to action are mailto links in every language.
import { expect, expectNoProblems, HOME_PATHS, PAGES, test } from "./fixtures";

const MAIL = "mailto:hello@loquein.com";

for (const path of PAGES) {
  test(`contact: ${path} has no form element and no field`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });
    const count = await page.locator("form, input, textarea, select, [data-turnstile], .cf-turnstile").count();
    expect(count, "a form or field is on the page").toBe(0);
  });
}

for (const path of HOME_PATHS) {
  test(`contact: ${path} header, price and hero calls to action are mailto links`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });
    const problems: string[] = [];
    for (const [name, selector] of [
      ["header call to action", "header .btn-primary"],
      ["hero call to action", ".cta-row .btn-primary"],
      ["price call to action", ".price .btn-primary"],
      ["contact card button", ".contact-card .btn-primary"],
    ] as const) {
      const hrefs = await page.locator(selector).evaluateAll((els) => els.map((e) => e.getAttribute("href")));
      if (hrefs.length !== 1 || hrefs[0] !== MAIL) problems.push(`${name}: ${JSON.stringify(hrefs)} != [${MAIL}]`);
    }
    if (await page.locator('a[href="#demo"][class*="btn-primary"]').count())
      problems.push("a primary button still points at #demo");
    expectNoProblems(problems);
  });
}
