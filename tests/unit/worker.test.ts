import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { apiHeaders, commonHeaders, targetOf } from "../../worker/headers";
import worker, { type Env } from "../../worker/index";
import { CACHE, CSP, commonFor, type Target } from "../e2e/expected-headers";

const ROOT = path.resolve(import.meta.dirname, "../..");

function envWithAssets(siteTarget?: string) {
  const fetch = vi.fn(async (_req: Request) => new Response("asset", { status: 200 }));
  return { env: { ASSETS: { fetch }, SITE_TARGET: siteTarget } satisfies Env, fetch };
}

// Default: the preview Worker (SITE_TARGET unset fails closed to preview).
const callOn = (
  origin: string,
  siteTarget: string | undefined,
  method: string,
  url: string,
  init: RequestInit = {},
) => {
  const { env, fetch } = envWithAssets(siteTarget);
  return { res: worker.fetch(new Request(`${origin}${url}`, { method, ...init }), env), assets: fetch };
};
const call = (method: string, url: string, init: RequestInit = {}) =>
  callOn("https://loquein.com", undefined, method, url, init);

function headerProblems(res: Response, target: Target = "preview"): string[] {
  const out: string[] = [];
  for (const [name, value] of Object.entries(commonFor(target))) {
    if (res.headers.get(name) !== value) out.push(`${name}: "${res.headers.get(name)}" != "${value}"`);
  }
  if (target === "production" && res.headers.has("x-robots-tag")) out.push("x-robots-tag present on production");
  if (res.headers.get("content-security-policy") !== CSP.api)
    out.push(`csp: ${res.headers.get("content-security-policy")}`);
  if (res.headers.get("cache-control") !== CACHE.api) out.push(`cache-control: ${res.headers.get("cache-control")}`);
  if (res.headers.has("set-cookie")) out.push("set-cookie present");
  for (const [name] of res.headers) if (name.startsWith("access-control-")) out.push(`${name} present`);
  return out;
}

describe("POST /api/demo (stub until LP-1b)", () => {
  it("answers 503 not_ready as JSON with the API header set", async () => {
    const { res, assets } = call("POST", "/api/demo", {
      body: '{"name":"x"}',
      headers: { "content-type": "application/json" },
    });
    const r = await res;
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "not_ready" });
    expect(r.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(headerProblems(r)).toEqual([]);
    expect(assets).not.toHaveBeenCalled();
  });
});

describe("method checks on /api/demo", () => {
  for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    it(`${method} -> 405 with Allow: POST`, async () => {
      const r = await call(method, "/api/demo").res;
      expect(r.status).toBe(405);
      expect(r.headers.get("allow")).toBe("POST");
      expect(headerProblems(r)).toEqual([]);
    });
  }
});

describe("unknown API routes", () => {
  for (const url of ["/api/", "/api/demo/", "/api/demo2", "/api/nope?x=1"]) {
    it(`${url} -> 404 not_found`, async () => {
      const r = await call("POST", url).res;
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: "not_found" });
      expect(headerProblems(r)).toEqual([]);
    });
  }
});

describe("indexing follows SITE_TARGET (fail closed)", () => {
  for (const [value, target] of [
    [undefined, "preview"],
    ["", "preview"],
    ["preview", "preview"],
    ["Production", "preview"],
    ["production ", "preview"],
    ["production", "production"],
  ] as const) {
    it(`SITE_TARGET ${JSON.stringify(value)} -> ${target}`, async () => {
      expect(targetOf(value)).toBe(target);
      const r = await callOn("https://loquein.com", value, "POST", "/api/demo").res;
      expect(headerProblems(r, target)).toEqual([]);
      expect(r.headers.has("x-robots-tag")).toBe(target === "preview");
    });
  }
});

describe("www -> apex redirect", () => {
  const redirect = (url: string, method = "GET", siteTarget = "production") =>
    callOn("https://www.loquein.com", siteTarget, method, url);

  for (const [from, to] of [
    ["/", "https://loquein.com/"],
    ["/en/?x=1", "https://loquein.com/en/?x=1"],
    ["/de/impressum/", "https://loquein.com/de/impressum/"],
    ["/tr/kvkk-aydinlatma-metni/?a=1&b=%C3%BC#x", "https://loquein.com/tr/kvkk-aydinlatma-metni/?a=1&b=%C3%BC"],
    ["/assets/css/site.abc.css", "https://loquein.com/assets/css/site.abc.css"],
    ["/api/demo", "https://loquein.com/api/demo"],
    ["//evil.example/x", "https://loquein.com//evil.example/x"],
  ]) {
    it(`${from} -> 301 ${to}`, async () => {
      const { res, assets } = redirect(from);
      const r = await res;
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe(to);
      expect(new URL(r.headers.get("location") as string).host).toBe("loquein.com");
      expect(assets).not.toHaveBeenCalled();
    });
  }

  it("answers HEAD with 301 and other methods with 308 (the method is kept)", async () => {
    expect((await redirect("/x", "HEAD").res).status).toBe(301);
    expect((await redirect("/api/demo", "POST").res).status).toBe(308);
  });

  it("carries the common header set, no cookie and no X-Robots-Tag on production", async () => {
    const r = await redirect("/en/").res;
    expect(headerProblems(r, "production")).toEqual([]);
  });

  it("does not touch the apex or the preview host", async () => {
    for (const origin of ["https://loquein.com", "https://preview.loquein.com", "https://wwwxloquein.com"]) {
      const { res, assets } = callOn(origin, "production", "GET", "/en/?x=1");
      expect((await res).status).toBe(200);
      expect(assets).toHaveBeenCalledOnce();
    }
  });
});

describe("non-API paths", () => {
  it("are handed to the assets binding unchanged", async () => {
    const { res, assets } = call("GET", "/tr/");
    expect(await (await res).text()).toBe("asset");
    expect(assets).toHaveBeenCalledOnce();
    expect(new URL((assets.mock.calls[0][0] as Request).url).pathname).toBe("/tr/");
  });
});

describe("header sources stay in sync", () => {
  // Parse one rule block of _headers: Worker responses must carry the same common set as static assets.
  const lines = readFileSync(path.join(ROOT, "site/static/_headers"), "utf8").split("\n");
  const parseBlock = (rule: string): Record<string, string> => {
    const start = lines.indexOf(rule);
    expect(start, `rule ${rule} in _headers`).toBeGreaterThanOrEqual(0);
    const out: Record<string, string> = {};
    for (const line of lines.slice(start + 1)) {
      if (!line.startsWith("  ")) break;
      const i = line.indexOf(":");
      out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
    return out;
  };
  // The page CSP is not in "/*" (it would reach "/" next to the home CSP); two rules that skip "/" carry it.
  const common = parseBlock("/*");
  const pageCsp = parseBlock("/:seg");
  const block = { ...common, ...pageCsp };

  it("the page CSP is set by rules that do not match '/', never by '/*'", () => {
    expect(common["content-security-policy"]).toBeUndefined();
    expect(parseBlock("/:seg/*")).toEqual(pageCsp);
    expect(parseBlock("/")["content-security-policy"]).toBe(CSP.home);
  });

  it("worker commonHeaders('preview') == the common part of _headers /*; production is the same minus X-Robots-Tag", () => {
    const lower = (o: Record<string, string>) =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
    const { "content-security-policy": _csp, "cache-control": _cache, ...rest } = block;
    expect(lower(commonHeaders("preview"))).toEqual(rest);
    const { "x-robots-tag": _robots, ...withoutRobots } = rest;
    expect(lower(commonHeaders("production"))).toEqual(withoutRobots);
  });

  it("both match the step0 d table in tests/e2e/expected-headers.ts", () => {
    for (const target of ["preview", "production"] as const) {
      const lower = Object.fromEntries(Object.entries(apiHeaders(target)).map(([k, v]) => [k.toLowerCase(), v]));
      expect(lower).toEqual({ ...commonFor(target), "content-security-policy": CSP.api, "cache-control": CACHE.api });
    }
    expect(block["content-security-policy"]).toBe(CSP.page);
    expect(block["cache-control"]).toBe(CACHE.revalidate);
  });
});
