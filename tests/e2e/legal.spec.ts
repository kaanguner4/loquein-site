// Legal pages (LP-go, 3 Dec 2026): real texts in every language, dated, no draft marker, the facts they rest on.
import { expect, expectNoProblems, ROUTES, test } from "./fixtures";

const LEGAL = ROUTES.filter((r) => r.template === "legal");
const UPDATED = {
  en: "Last updated 3 December 2026",
  tr: "Son güncelleme: 3 Aralık 2026",
  de: "Zuletzt aktualisiert: 3. Dezember 2026",
};
const LANGS = ["en", "tr", "de"] as const;

for (const route of LEGAL) {
  for (const lang of LANGS.filter((l) => route.paths[l])) {
    const path = route.paths[lang] as string;
    test(`legal: ${route.id} ${lang} is a dated text, not a draft`, async ({ page }) => {
      await page.goto(path, { waitUntil: "load" });
      const problems: string[] = [];
      if (await page.locator("[data-placeholder]").count()) problems.push("data-placeholder marker present");
      if ((await page.locator("main h2").count()) < 1) problems.push("no section headings");
      const updated = (await page.locator("main .updated").allTextContents()).join("|");
      if (updated !== UPDATED[lang]) problems.push(`updated line "${updated}" != "${UPDATED[lang]}"`);
      const mails = await page
        .locator('main a[href^="mailto:"]')
        .evaluateAll((els) => els.map((e) => e.getAttribute("href")));
      if (!mails.includes("mailto:hello@loquein.com")) problems.push("no mailto:hello@loquein.com link");
      if (mails.some((m) => m !== "mailto:hello@loquein.com")) problems.push(`other mail address: ${mails.join(",")}`);
      const text = (await page.locator("main").textContent()) ?? "";
      if (/\b(draft|taslak|entwurf)\b/i.test(text)) problems.push("the word draft is still on the page");
      expectNoProblems(problems);
    });
  }
}

test("legal: the privacy notices name the controller, the processors, transfers abroad and 12 months", async ({
  page,
}) => {
  const expectations: Record<string, RegExp[]> = {
    "/privacy-notice/": [
      /Kaan Güner/,
      /Cloudflare/,
      /Microsoft/,
      /abroad/,
      /12 months/,
      /Article 11/,
      /Articles 15 to 22/,
    ],
    "/tr/kvkk-aydinlatma-metni/": [
      /Kaan Güner/,
      /Cloudflare/,
      /Microsoft/,
      /yurt dışına/,
      /12 ay/,
      /11\. maddesi/,
      /15 ila 22/,
    ],
    "/de/datenschutz-hinweis/": [
      /Kaan Güner/,
      /Cloudflare/,
      /Microsoft/,
      /ins Ausland/,
      /12 Monate/,
      /Artikel 11/,
      /Artikel 15 bis 22/,
    ],
  };
  for (const [path, patterns] of Object.entries(expectations)) {
    await page.goto(path, { waitUntil: "load" });
    const text = (await page.locator("main").textContent()) ?? "";
    for (const pattern of patterns) expect(text, `${path} lacks ${pattern}`).toMatch(pattern);
  }
});

test("legal: the Impressum has the name and the e-mail address only", async ({ page }) => {
  await page.goto("/de/impressum/", { waitUntil: "load" });
  // The date line is not part of the check; the rest must carry no address, phone or register data.
  const text = (await page.locator("main > :not(.updated)").allTextContents()).join(" ").replace(/\s+/g, " ");
  expect(text).toContain("Kaan Güner");
  expect(text).toContain("hello@loquein.com");
  expect(text, "no postal address, phone or registration yet").not.toMatch(
    /\d{5}|straße|str\.|telefon|tel\.|umsatzsteuer|handelsregister/i,
  );
});

test("legal: the cookie pages say there are no cookies", async ({ page }) => {
  const claims: Record<string, RegExp> = {
    "/cookies/": /sets no cookies/,
    "/tr/cerez-politikasi/": /çerez bırakmaz/,
    "/de/cookies/": /setzt keine Cookies/,
  };
  for (const [path, claim] of Object.entries(claims)) {
    await page.goto(path, { waitUntil: "load" });
    expect((await page.locator("main").textContent()) ?? "", path).toMatch(claim);
  }
});
