import { getEnv } from "./env";

/** Ids of the Circles this person organizes. Used to show the dashboard link on their page. */
export async function organizedCircleIds(slackUserId: string): Promise<Set<string>> {
  const rows = (await getEnv().DB
    .prepare("SELECT id FROM circles WHERE organizer_slack_ids LIKE ?")
    .bind(`%"${slackUserId.replace(/[%_"]/g, "")}"%`)
    .all()).results as { id: string }[];
  return new Set(rows.map((r) => r.id));
}
