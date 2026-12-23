"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Loader } from "@/components/Loader";
import { RunRound } from "@/components/RunRound";
import { slackCopy, ui } from "@/lib/copy";

type Props = { circleId: string; cadence: string; status: string; webOnly?: boolean };

async function post(circleId: string, patch: Record<string, unknown>) {
  const res = await fetch("/api/circles/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ circleId, ...patch }) });
  const j = (await res.json().catch(() => ({}))) as { error?: string; noticed?: boolean | null; round?: { status: string } };
  if (!res.ok) throw new Error(res.status === 401 ? ui.errors.signedOut : j.error ?? ui.errors.save);
  return j;
}

/** The only things an organizer can change here: how often the Circle pairs, a break, and a round now. */
export function Controls({ circleId, cadence, status, webOnly = false }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function change(patch: Record<string, unknown>) {
    setBusy(true); setMsg(null);
    try {
      const j = await post(circleId, patch);
      setMsg(j.noticed === null ? ui.dashboard.savedQuiet : j.noticed ? ui.dashboard.saved : "Saved, but the bot couldn't post in the channel. Invite it there to send notices.");
      router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : ui.errors.save); }
    finally { setBusy(false); }
  }

  const cadences = [["manual", "Only when I run it"], ["weekly", "Weekly"], ["biweekly", "Every two weeks"]] as const;
  return (
    <div className="stack">
      {!webOnly && <div className="stack">
        <span className="small">How often this Circle pairs. Changing it tells the channel.</span>
        <div className="row" role="group" aria-label="How often this Circle pairs">
          {cadences.map(([v, label]) => (
            <Button key={v} variant={cadence === v ? "primary" : "secondary"} aria-pressed={cadence === v} disabled={busy} onClick={() => cadence !== v && change({ cadence: v })}>{label}</Button>
          ))}
        </div>
      </div>}
      <div className="row">
        <Button variant="secondary" disabled={busy} onClick={() => change({ status: status === "paused" ? "active" : "paused" })}>
          {busy ? <><Loader variant="sip" /> One sec</> : status === "paused" ? "Turn the Circle back on" : "Give the Circle a break"}
        </Button>
      </div>
      {status === "active" && (
        <RunRound action={async () => {
          const j = await post(circleId, { runRound: true });
          if (j.round?.status !== "paired") throw new Error(j.round?.status === "not_enough" ? slackCopy.notEnough : ui.errors.runRound);
          if (webOnly) router.push(`/circle/${circleId}/round`); else router.refresh();
        }} />
      )}
      <p className="small" role="status">{msg}</p>
    </div>
  );
}
