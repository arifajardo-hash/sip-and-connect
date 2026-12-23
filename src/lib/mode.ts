import { getEnv } from "./env";

/** Slack is on only when both Slack secrets are set. With neither, the app runs as the web-only pilot and makes no Slack calls. */
export function slackEnabled(): boolean {
  const e = getEnv();
  return !!e.SLACK_BOT_TOKEN && !!e.SLACK_SIGNING_SECRET;
}

/** What the parked Slack routes (commands, buttons, events, reminders, feedback DMs) answer in web-only mode. */
export const slackOff = () => Response.json({ ok: false, error: "slack_not_enabled" }, { status: 404 });

/** What the web-only routes (create a Circle, join by link) answer when Slack is on. */
export const webOff = () => Response.json({ ok: false, error: "web_only_disabled" }, { status: 404 });
