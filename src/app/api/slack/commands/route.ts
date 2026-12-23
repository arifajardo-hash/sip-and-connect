import { slackEnabled, slackOff } from "@/lib/mode";
import { buildMagicLink } from "@/lib/auth";
import { addParticipant, circleByChannel, createCircle, participantsForUser } from "@/lib/db";
import { afterAck, canStartCircle, displayName, dm, respond, verifySlackSignature } from "@/lib/slack";
import { slackCopy } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { isOrganizer } from "@/lib/rounds";

/** Empty or unset = every channel. Otherwise only the listed channel IDs. */
function channelAllowed(channelId: string) {
  const list = (getEnv().ALLOWED_CHANNEL_IDS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return list.length === 0 || list.includes(channelId);
}

type Cmd = { userId: string; userName: string; channelId: string; channelName: string; responseUrl: string; sub: string };

async function handle(c: Cmd) {
  const say = (text: string, inChannel = false) => respond(c.responseUrl, text, inChannel);
  try {
    if (!channelAllowed(c.channelId)) return say(slackCopy.notHere);
    switch (c.sub) {
      case "setup": {
        if (c.channelName === "directmessage" || c.channelId.startsWith("D")) return say(slackCopy.setupInChannel);
        // First time here: make the Circle. Any time after, the organizer lands on the same setup page.
        let made = null;
        if (!(await circleByChannel(c.channelId))) {
          const gate = await canStartCircle(c.channelId, c.userId);
          if (gate.error) return say(slackCopy.hiccup);
          if (!gate.ok) return say(slackCopy.notAdmin(gate.creator));
          made = await createCircle(c.channelId, c.channelName, c.userId);
        }
        const circle = made ?? (await circleByChannel(c.channelId));
        if (!circle) return say(slackCopy.hiccup);
        if (!isOrganizer(circle, c.userId)) return say(slackCopy.alreadyCircle);
        await dm(c.userId, slackCopy.setupDm(await buildMagicLink(c.userId, `/circle/${circle.id}`)));
        return made ? say(slackCopy.circleCreated(circle.name), true) : say(slackCopy.sentLink);
      }
      case "join": {
        const circle = await circleByChannel(c.channelId);
        if (!circle) return say(slackCopy.noCircle);
        const created = await addParticipant(circle.id, c.userId, await displayName(c.userId, c.userName));
        await dm(c.userId, slackCopy.linkDm(await buildMagicLink(c.userId, "/me")));
        return say(created ? slackCopy.joined : slackCopy.alreadyIn);
      }
      case "me": {
        if (!(await participantsForUser(c.userId)).length) return say(slackCopy.noParticipant);
        await dm(c.userId, slackCopy.linkDm(await buildMagicLink(c.userId, "/me")));
        return say(slackCopy.sentLink);
      }
      default:
        return say(slackCopy.usage);
    }
  } catch {
    await say(slackCopy.hiccup).catch(() => {});
  }
}

export async function POST(req: Request) {
  if (!slackEnabled()) return slackOff();
  // Raw body first, verify, then parse. Never req.json().
  const raw = await req.text();
  if (!(await verifySlackSignature(req, raw))) return new Response("Unauthorized", { status: 401 });
  const p = new URLSearchParams(raw);
  afterAck(handle({
    userId: p.get("user_id") ?? "",
    userName: p.get("user_name") ?? "friend",
    channelId: p.get("channel_id") ?? "",
    channelName: p.get("channel_name") ?? "",
    responseUrl: p.get("response_url") ?? "",
    sub: (p.get("text") ?? "").trim().split(/\s+/)[0].toLowerCase(),
  }));
  return new Response(null, { status: 200 }); // ack inside 3 seconds
}
