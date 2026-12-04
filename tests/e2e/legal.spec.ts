// Legal pages (LP-go, 3 Dec 2026): real texts in every language, dated, no draft marker, the facts they rest on.
import { expect, expectNoProblems, ROUTES, test } from "./fixtures";

const LEGAL = ROUTES.filter((r) => r.template === "legal");
const UPDATED = {
  en: "Last updated 3 December 2026",
  tr: "Son güncelleme: 3 Aralık 2026",
  de: "Zuletzt aktualisiert: 3. Dezember 2026",
};
// The legal notice is dated per language: the TR and EN pages came on 4 Dec, the German Impressum keeps 3 Dec.
const UPDATED_NOTICE = {
  en: "Last updated: 4 December 2026",
  tr: "Son güncelleme: 4 Aralık 2026",
  de: UPDATED.de,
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
      const expectedUpdated = (route.id === "impressum" ? UPDATED_NOTICE : UPDATED)[lang];
      if (updated !== expectedUpdated) problems.push(`updated line "${updated}" != "${expectedUpdated}"`);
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

test("legal: the TR and EN legal notices have the provider and the e-mail address only", async ({ page }) => {
  const notices = {
    "/tr/kunye/": { h1: "Künye", headings: ["Hizmet sağlayıcı", "İletişim"], mail: "E-posta: hello@loquein.com" },
    "/legal-notice/": { h1: "Legal notice", headings: ["Provider", "Contact"], mail: "Email: hello@loquein.com" },
  };
  for (const [path, want] of Object.entries(notices)) {
    await page.goto(path, { waitUntil: "load" });
    await expect(page.locator("main h1"), path).toHaveText(want.h1);
    expect(await page.locator("main h2").allTextContents(), path).toEqual(want.headings);
    const text = (await page.locator("main > :not(.updated)").allTextContents()).join(" ").replace(/\s+/g, " ");
    expect(text, path).toContain("Kaan Güner");
    expect(text, path).toContain(want.mail);
    expect(text, `${path}: no postal address, phone or registration`).not.toMatch(/\d{5}|phone|telefon/i);
  }
});

test("legal: the footer links the legal notice in its own language", async ({ page }) => {
  for (const [from, label, href] of [
    ["/", "Legal notice", "/legal-notice/"],
    ["/tr/", "Künye", "/tr/kunye/"],
    ["/de/", "Impressum", "/de/impressum/"],
  ]) {
    await page.goto(from, { waitUntil: "load" });
    const link = page.locator("footer a", { hasText: label });
    await expect(link, from).toHaveAttribute("href", href);
    await expect(link, `${from}: same-language link has no hreflang`).not.toHaveAttribute("hreflang", /.+/);
  }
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
