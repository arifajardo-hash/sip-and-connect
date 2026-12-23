// Prints a working magic-link URL for a Slack user ID, so you can open /me without Slack.
// Usage: npm run mint-link -- U12345 [/me]
import { SignJWT } from "jose";
import { readDevVars } from "./lib.mjs";

const [sub, dest = "/me"] = process.argv.slice(2);
if (!sub) {
  console.error("Usage: npm run mint-link -- <slackUserId> [destination]   e.g. npm run mint-link -- U12345 /me");
  process.exit(1);
}
const allowed = ["/me", "/dashboard"];
if (!allowed.includes(dest) && !/^\/(wall|circle)\/[A-Za-z0-9_-]+$/.test(dest)) {
  console.error(`Destination must be one of: ${allowed.join(", ")} , /wall/<circleId> or /circle/<circleId>`);
  process.exit(1);
}
const env = readDevVars();
if (!env.MAGIC_LINK_SECRET || !env.APP_BASE_URL) {
  console.error("MAGIC_LINK_SECRET and APP_BASE_URL must be set in .dev.vars");
  process.exit(1);
}
// Same claims as src/lib/auth.ts: audience "magic", single-use jti, 15-minute expiry.
const token = await new SignJWT({ dest })
  .setProtectedHeader({ alg: "HS256" })
  .setSubject(sub)
  .setAudience("magic")
  .setJti(crypto.randomUUID())
  .setIssuedAt()
  .setExpirationTime("15m")
  .sign(new TextEncoder().encode(env.MAGIC_LINK_SECRET));
console.log(`${env.APP_BASE_URL.replace(/\/+$/, "")}/api/magic/verify?token=${encodeURIComponent(token)}`);
