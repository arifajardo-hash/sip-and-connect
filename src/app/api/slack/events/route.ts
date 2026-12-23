import { slackEnabled, slackOff } from "@/lib/mode";
import { verifySlackSignature } from "@/lib/slack";

export async function POST(req: Request) {
  if (!slackEnabled()) return slackOff();
  const raw = await req.text();
  if (!(await verifySlackSignature(req, raw))) return new Response("Unauthorized", { status: 401 });
  let body: { type?: string; challenge?: string };
  try { body = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }
  if (body.type === "url_verification" && typeof body.challenge === "string") {
    return new Response(body.challenge, { headers: { "Content-Type": "text/plain" } });
  }
  return new Response(null, { status: 200 });
}
