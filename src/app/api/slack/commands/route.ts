import { buildMagicLink } from "@/lib/auth";
import { addParticipant, circleByChannel, createCircle, participantsForUser, updateParticipant } from "@/lib/db";
import { afterAck, displayName, dm, respond, verifySlackSignature } from "@/lib/slack";
import { slackCopy } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { organizedCircles } from "@/lib/dashboard";
import { isOrganizer, runRound } from "@/lib/rounds";
import { ui } from "@/lib/copy";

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
        const circle = await createCircle(c.channelId, c.channelName, c.userId);
        return circle ? say(slackCopy.circleCreated(circle.name), true) : say(slackCopy.alreadyCircle);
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
      case "run": {
        const circle = await circleByChannel(c.channelId);
        if (!circle) return say(slackCopy.noCircle);
        if (!isOrganizer(circle, c.userId)) return say(ui.errors.notOrganizer);
        await say(slackCopy.runWorking);
        const r = await runRound(circle.id, { force: true });
        if (r.status === "paired") return say(slackCopy.roundMade(r.pairs, r.people), true);
        return say(r.status === "paused" ? slackCopy.circlePaused : slackCopy.notEnough);
      }
      case "pause": case "resume": {
        const circle = await circleByChannel(c.channelId);
        if (!circle) return say(slackCopy.noCircle);
        const mine = (await participantsForUser(c.userId)).find((p) => p.circle_id === circle.id);
        if (!mine) return say(slackCopy.notInCircle);
        await updateParticipant(mine.id, { status: c.sub === "pause" ? "paused" : "active" });
        return say(c.sub === "pause" ? slackCopy.paused : slackCopy.resumed);
      }
      case "history": case "feedback": {
        // Anyone in Slack can send product feedback. History needs a Circle: it's your own rounds.
        if (c.sub === "history" && !(await participantsForUser(c.userId)).length) return say(slackCopy.noParticipant);
        await dm(c.userId, slackCopy.linkDm(await buildMagicLink(c.userId, `/${c.sub}`)));
        return say(slackCopy.sentLink);
      }
      case "wall": {
        const circle = await circleByChannel(c.channelId);
        const mine = await participantsForUser(c.userId);
        // In a Circle's channel: that Circle's wall. Anywhere else: your only Circle, if you have exactly one.
        const target = circle ? mine.find((p) => p.circle_id === circle.id) : mine.length === 1 ? mine[0] : undefined;
        if (!target) return say(circle ? slackCopy.wallNotMember : mine.length ? slackCopy.noCircle : slackCopy.noParticipant);
        await dm(c.userId, slackCopy.linkDm(await buildMagicLink(c.userId, `/wall/${target.circle_id}`)));
        return say(slackCopy.sentLink);
      }
      case "dashboard": {
        // Only people who organize a Circle get this link.
        if (!(await organizedCircles(c.userId)).length) return say(ui.errors.notOrganizer);
        await dm(c.userId, slackCopy.linkDm(await buildMagicLink(c.userId, "/dashboard")));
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
