// check-dist and check-links rules, proven on small generated fixtures (content for most rules lands in LP-1c).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkDist } from "../../scripts/check-dist.mjs";
import { checkLinks } from "../../scripts/check-links.mjs";

const NOW = Date.parse("2026-11-22T00:00:00Z");
const O = "https://loquein.com";
const APP = "https://app.loquein.com";
const LOCAL_APP = "http://localhost:5173";

const page = (lang: string, self: string, body: string, alternates?: string, signIn = APP) => `<!DOCTYPE html>
<html lang="${lang}">
<head><title>T</title><meta name="description" content="d">
<link rel="canonical" href="${O}${self}">
${alternates ?? `<link rel="alternate" hreflang="${lang}" href="${O}${self}">\n<link rel="alternate" hreflang="x-default" href="${O}${self}">`}
<link rel="stylesheet" href="/a.css"></head>
<body><header><a class="signin" href="${signIn}">Sign in</a></header><main id="main">${body}</main></body></html>`;

const NOINDEX_META = '<meta name="robots" content="noindex, nofollow">';
const ROBOTS = {
  production: `User-agent: *\nAllow: /\n\nSitemap: ${O}/sitemap.xml\n`,
  preview: "User-agent: *\nDisallow: /\n",
};

// The fixture is a production build unless its home page links the local app (then it is a preview build, which
// carries noindex in every page, in _headers and in robots.txt). `indexing` overrides single parts for the rules.
function makeDist(
  files: Record<string, string>,
  {
    expires = "2027-11-21T23:59:59Z",
    indexing = {},
  }: { expires?: string; indexing?: { headers?: string; robots?: string; meta?: boolean } } = {},
) {
  const dir = mkdtempSync(path.join(tmpdir(), "dist-"));
  const base: Record<string, string> = {
    _headers: "/*\n  X-Content-Type-Options: nosniff\n",
    "robots.txt": ROBOTS.production,
    "sitemap.xml": "<urlset/>",
    "404.html": '<!DOCTYPE html><html lang="tr"><head><title>404</title></head><body></body></html>',
    "a.css": "",
    ".well-known/security.txt": `Contact: mailto:x@example.org\nExpires: ${expires}\nPreferred-Languages: en, tr, de\nCanonical: ${O}/.well-known/security.txt\n`,
    "index.html": page("tr", "/", "<h1>ok</h1>"),
    ...files,
  };
  const preview = base["index.html"].includes(`href="${LOCAL_APP}"`);
  if (preview) {
    base._headers += "  X-Robots-Tag: noindex, nofollow\n";
    base["robots.txt"] = ROBOTS.preview;
  }
  if (indexing.headers !== undefined) base._headers = indexing.headers;
  if (indexing.robots !== undefined) base["robots.txt"] = indexing.robots;
  const meta = indexing.meta ?? preview;
  for (const [rel, content] of Object.entries(base)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(
      path.join(dir, rel),
      meta && rel.endsWith(".html") ? content.replace("<head>", `<head>${NOINDEX_META}`) : content,
    );
  }
  return dir;
}

const problems = (
  files: Record<string, string>,
  opts: {
    production?: boolean;
    expires?: string;
    indexing?: { headers?: string; robots?: string; meta?: boolean };
  } = {},
) => checkDist(makeDist(files, opts), { production: opts.production, now: NOW });

const LOCAL_HOME = page("tr", "/", "<h1>ok</h1>", undefined, LOCAL_APP);

describe("check-dist", () => {
  it("passes a clean fixture", () => {
    expect(problems({})).toEqual([]);
  });

  const bad: [string, string, RegExp][] = [
    ["inline style element", "<style>p{}</style>", /inline <style>/],
    ["inline script", "<script>alert(1)</script>", /inline <script>/],
    ["external script", '<script src="https://cdn.example.org/x.js"></script>', /external resource/],
    ["style attribute", '<p style="color:red">x</p>', /style attribute/],
    ["event handler", '<button type="button" onclick="x()">x</button>', /event handler attribute onclick/],
    ["javascript: URL", '<a href="javascript:void(0)">x</a>', /javascript: URL/],
    ["placeholder", "<p>[YOUR PRICE]</p>", /placeholder text \[YOUR PRICE\]/],
    ["test page text", "<p>This is a test page</p>", /"test page"/],
    [
      "external link",
      '<a href="https://example.org/">x</a>',
      /external link https:\/\/example\.org\/ not in the allowlist/,
    ],
    ["external image", '<img src="https://img.example.org/a.png" width="1" height="1" alt="a">', /external resource/],
    ["img without size", '<img src="/a.png" alt="a">', /without width\/height/],
    ["img without alt", '<img src="/a.png" width="1" height="1">', /without alt text/],
    [
      "lazy LCP image",
      '<img src="/a.png" width="1" height="1" alt="a" loading="lazy" fetchpriority="high">',
      /LCP image is lazy/,
    ],
    [
      "picture without avif",
      '<picture><source type="image/webp" srcset="/a.webp"><img src="/a.webp" width="1" height="1" alt="a"></picture>',
      /without a image\/avif source/,
    ],
  ];
  for (const [name, body, rule] of bad) {
    it(`fails on ${name}`, () => {
      const found = problems({ "index.html": page("tr", "/", body) });
      expect(
        found.some((p) => rule.test(p)),
        found.join("\n") || "no problem reported",
      ).toBe(true);
    });
  }

  it("fails on a missing x-default and a missing back-link", () => {
    const tr = `<link rel="alternate" hreflang="tr" href="${O}/">\n<link rel="alternate" hreflang="en" href="${O}/en/">`;
    const found = problems({
      "index.html": page("tr", "/", "<h1>x</h1>", tr),
      "en/index.html": page("en", "/en/", "<h1>x</h1>"),
    });
    expect(found).toContain('index.html: no hreflang="x-default"');
    expect(found).toContain(`index.html: hreflang="en" page ${O}/en/ does not link back with hreflang="tr"`);
  });

  it("accepts exactly the two sign-in targets; production accepts only the app", () => {
    expect(problems({ "index.html": page("tr", "/", "<h1>x</h1>", undefined, APP) })).toEqual([]);
    expect(problems({ "index.html": page("tr", "/", "<h1>x</h1>", undefined, LOCAL_APP) })).toEqual([]);
    const prod = problems({ "index.html": page("tr", "/", "<h1>x</h1>", undefined, LOCAL_APP) }, { production: true });
    expect(prod).toContain(`index.html: sign-in link ${LOCAL_APP} is not ${APP}`);
  });

  for (const [name, target] of [
    ["another host", "https://app.example.org"],
    ["the app with a path", `${APP}/login`],
    ["the app over http", "http://app.loquein.com"],
    ["localhost on another port", "http://localhost:3000"],
  ]) {
    it(`fails on a sign-in link to ${name}`, () => {
      const found = problems({ "index.html": page("tr", "/", "<h1>x</h1>", undefined, target) });
      expect(found).toContain(`index.html: sign-in link ${target} is not ${APP} or ${LOCAL_APP}`);
      expect(found).toContain(`index.html: external link ${target} not in the allowlist`);
    });
  }

  it("fails on a missing, a doubled and a new-tab sign-in link", () => {
    const none = page("tr", "/", "<h1>x</h1>").replace(/<a class="signin"[^>]*>Sign in<\/a>/, "");
    expect(problems({ "index.html": none })).toContain(
      "index.html: expected exactly one sign-in link (a.signin), found 0",
    );
    const two = page("tr", "/", `<a class="signin" href="${APP}">again</a>`);
    expect(problems({ "index.html": two })).toContain(
      "index.html: expected exactly one sign-in link (a.signin), found 2",
    );
    const tab = page("tr", "/", "<h1>x</h1>").replace('class="signin"', 'class="signin" target="_blank"');
    expect(problems({ "index.html": tab })).toContain(
      `index.html: sign-in link has target="_blank" (it opens in the same tab)`,
    );
  });

  it("fails on a wrong lang, missing title, description and canonical", () => {
    const found = problems({ "index.html": '<!DOCTYPE html><html lang="fr"><head></head><body></body></html>' });
    for (const rule of [/lang> is "fr"/, /missing <title>/, /missing meta description/, /canonical is ""/]) {
      expect(
        found.some((p) => rule.test(p)),
        found.join("\n"),
      ).toBe(true);
    }
  });

  it("fails when German copy promises German questions", () => {
    const found = problems({ "de/index.html": page("de", "/de/", "<p>Stellen Sie Fragen auf Deutsch.</p>") });
    expect(found).toContain("de/index.html: German copy promises German questions");
  });

  it("fails a production build that still has the placeholder marker", () => {
    const html = page("tr", "/", "<h1>x</h1>").replace('<html lang="tr">', '<html lang="tr" data-placeholder="lp-1a">');
    expect(problems({ "index.html": html })).toEqual([]);
    expect(problems({ "index.html": html }, { production: true })).toContain(
      "index.html: placeholder marker in a production build",
    );
  });

  it("fails when security.txt expires in less than 60 days or more than a year", () => {
    expect(problems({}, { expires: "2027-01-10T00:00:00Z" })[0]).toMatch(/less than 60 days away/);
    expect(problems({}, { expires: "2028-01-10T00:00:00Z" })[0]).toMatch(/more than a year away/);
  });
});

describe("check-dist: indexing follows the build target", () => {
  const HEADERS_NOINDEX = "/*\n  X-Robots-Tag: noindex, nofollow\n";

  it("passes a clean production build and a clean preview build", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ "index.html": LOCAL_HOME })).toEqual([]);
  });

  it("a production build must not carry noindex in a page, in _headers, or Disallow in robots.txt", () => {
    expect(problems({}, { indexing: { meta: true } })).toContain("index.html: noindex meta tag in a production build");
    expect(problems({}, { indexing: { headers: HEADERS_NOINDEX } })).toContain(
      "_headers: X-Robots-Tag noindex in a production build",
    );
    const blocked = problems({}, { indexing: { robots: ROBOTS.preview } });
    expect(blocked).toContain("robots.txt: Disallow: / in a production build");
    expect(blocked).toContain("robots.txt: a production build must allow crawling (Allow: /)");
  });

  it("a production build names the sitemap in robots.txt", () => {
    expect(problems({}, { indexing: { robots: "User-agent: *\nAllow: /\n" } })).toContain(
      `robots.txt: Sitemap must be ${O}/sitemap.xml`,
    );
  });

  it("a preview build needs noindex in every page, in _headers, and Disallow: / in robots.txt", () => {
    expect(problems({ "index.html": LOCAL_HOME }, { indexing: { meta: false } })).toContain(
      "index.html: preview build page without the noindex meta tag",
    );
    expect(problems({ "index.html": LOCAL_HOME }, { indexing: { headers: "/*\n" } })).toContain(
      "_headers: preview build without X-Robots-Tag noindex",
    );
    const open = problems({ "index.html": LOCAL_HOME }, { indexing: { robots: ROBOTS.production } });
    expect(open).toContain("robots.txt: preview build must disallow all (Disallow: /)");
    expect(open).toContain("robots.txt: preview build must not allow crawling or name the sitemap");
  });

  it("check:prod refuses a preview build", () => {
    expect(problems({ "index.html": LOCAL_HOME }, { production: true })).toContain(
      "index.html: not a production build (sign-in link)",
    );
  });
});

describe("check-links", () => {
  it("passes a clean fixture", () => {
    const dir = makeDist({
      "index.html": page("tr", "/", '<a href="/#main">x</a><a href="mailto:hello@loquein.com">m</a>'),
    });
    expect(checkLinks(dir).problems).toEqual([]);
  });

  it("reports a missing page, a missing anchor, a missing slash and an unlisted mailto", () => {
    const dir = makeDist({
      "index.html": page(
        "tr",
        "/",
        '<a href="/nope/">a</a><a href="/#gone">b</a><a href="/en">c</a><a href="mailto:a@b.c">d</a>',
      ),
      "en/index.html": page("en", "/en/", "<h1>x</h1>"),
    });
    expect(checkLinks(dir).problems).toEqual([
      "index.html: /nope/ -> no such file",
      'index.html: /#gone -> no element with id "gone"',
      "index.html: /en -> no such file (add the trailing slash)",
      "index.html: mailto:a@b.c -> mailto not in the allowlist",
    ]);
  });

  it("checks url() references in CSS", () => {
    const dir = makeDist({ "a.css": '@font-face{src:url("/fonts/missing.woff2")}' });
    expect(checkLinks(dir).problems).toEqual(["a.css: /fonts/missing.woff2 -> no such file"]);
  });
});
