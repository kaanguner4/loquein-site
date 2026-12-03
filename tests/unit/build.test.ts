// The one build setting, APP_URL: the header sign-in target. Only the production app and the local app are valid.
import { describe, expect, it } from "vitest";
import { appUrl, headersFor, robotsMeta, siteTarget } from "../../scripts/build.mjs";

describe("APP_URL", () => {
  it("defaults to the production app", () => {
    expect(appUrl({})).toBe("https://app.loquein.com");
    expect(appUrl({ APP_URL: "" })).toBe("https://app.loquein.com");
  });

  it("accepts the local app for the preview build", () => {
    expect(appUrl({ APP_URL: "http://localhost:5173" })).toBe("http://localhost:5173");
  });

  for (const bad of [
    "https://app.example.org",
    "http://localhost:5173/",
    "https://app.loquein.com/x",
    "javascript:alert(1)",
  ]) {
    it(`refuses ${bad}`, () => {
      expect(() => appUrl({ APP_URL: bad })).toThrow(/APP_URL must be/);
    });
  }
});

describe("build target (indexing)", () => {
  it("follows APP_URL: production app = production, local app = preview, default = production", () => {
    expect(siteTarget({})).toBe("production");
    expect(siteTarget({ APP_URL: "https://app.loquein.com" })).toBe("production");
    expect(siteTarget({ APP_URL: "http://localhost:5173" })).toBe("preview");
  });

  it("the preview build keeps noindex (meta + X-Robots-Tag), the production build has neither", () => {
    expect(robotsMeta("preview")).toContain("noindex");
    expect(robotsMeta("production")).toBe("");
    const source = "/*\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: public\n";
    expect(headersFor(source, "preview")).toBe(source);
    expect(headersFor(source, "production")).toBe("/*\n  X-Frame-Options: DENY\n  Cache-Control: public\n");
  });

  it("refuses an unknown target", () => {
    expect(() => headersFor("/*\n", "staging")).toThrow(/unknown build target/);
  });
});
