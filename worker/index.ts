// Cloudflare Worker entry. Runs first for every request (run_worker_first in wrangler.jsonc) so the www host can
// be redirected: www.loquein.com -> https://loquein.com (301, same path and query). /api/* is answered here;
// everything else goes to the static-assets layer unchanged.
import { apiJson, type SiteTarget, targetOf, WWW_HOST, wwwRedirect } from "./headers";

export interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: AssetsBinding;
  // "production" on the production Worker (wrangler.jsonc env.production.vars); anything else means preview.
  SITE_TARGET?: string;
}

export async function handleApi(request: Request, target: SiteTarget = "preview"): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/demo") {
    if (request.method !== "POST") {
      return apiJson(target, 405, { error: "method_not_allowed" }, { Allow: "POST" });
    }
    // The demo form lands in LP-1b; until then the endpoint is closed.
    return apiJson(target, 503, { error: "not_ready" });
  }
  return apiJson(target, 404, { error: "not_found" });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const target = targetOf(env.SITE_TARGET);
    const { hostname, pathname } = new URL(request.url);
    if (hostname === WWW_HOST) return wwwRedirect(target, request);
    if (pathname.startsWith("/api/")) return handleApi(request, target);
    return env.ASSETS.fetch(request);
  },
};
