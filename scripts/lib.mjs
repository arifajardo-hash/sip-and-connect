import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Reads .dev.vars (same format as .env). Values are never printed. */
export function readDevVars() {
  const file = path.join(root, ".dev.vars");
  if (!fs.existsSync(file)) {
    console.error("No .dev.vars found. Copy .dev.vars.example to .dev.vars and fill in local test values.");
    process.exit(1);
  }
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith("#")) out[m[1]] = m[2];
  }
  return out;
}
