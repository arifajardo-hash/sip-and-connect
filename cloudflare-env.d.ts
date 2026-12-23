interface CloudflareEnv {
  // Bindings
  DB: D1Database;
  KV: KVNamespace;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  // Secrets (set in the Webflow Cloud dashboard; .dev.vars locally)
  /** Optional: with no Slack secrets the app runs as the web-only pilot. */
  SLACK_BOT_TOKEN?: string;
  SLACK_SIGNING_SECRET?: string;
  MAGIC_LINK_SECRET: string;
  RUN_SECRET: string;
  APP_BASE_URL: string;
  /** Local testing only: point Slack calls at a mock. Leave unset in production. */
  SLACK_API_URL?: string;
  /** Optional comma-separated Slack channel IDs. When set, /sip only works in these channels (use while testing). */
  ALLOWED_CHANNEL_IDS?: string;
}
