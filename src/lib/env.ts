import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Typed accessor for Workers bindings and secrets (runtime only, not build). */
export function getEnv(): CloudflareEnv {
  return getCloudflareContext().env;
}
