"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Loader } from "@/components/Loader";
import { StateStamp } from "@/components/Stamp";
import { ui } from "@/lib/copy";

type Props = {
  id: string; circleId: string; circleName: string; intro: string;
  status: "active" | "paused"; optOut: boolean; organizer: boolean; index: number;
};

/** One Circle: its own pause and skip on the right, your intro for it, and links to its wall (and dashboard, for organizers). */
export function CircleCard(initial: Props) {
  const [intro, setIntro] = useState(initial.intro);
  const [saved, setSaved] = useState(initial.intro);
  const [status, setStatus] = useState(initial.status);
  const [optOut, setOptOut] = useState(initial.optOut);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(what: string, patch: Record<string, unknown>) {
    setBusy(what); setMsg(null);
    try {
      const res = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ participantId: initial.id, ...patch }) });
      if (!res.ok) throw new Error(String(res.status));
      return true;
    } catch (e) {
      setMsg(e instanceof Error && e.message === "401" ? ui.errors.signedOut : ui.errors.save);
      return false;
    } finally { setBusy(null); }
  }

  const paused = status === "paused";
  const i = initial.index;
  return (
    <Card tilt={i % 2 ? 0.7 : -0.7} pin={i % 2 ? "tape" : "pin"} tape={(["honey", "poppy", "mist"] as const)[i % 3]} className="stack">
      <div className="circle-head">
        <div className="stack" style={{ gap: 6 }}>
          <h2>{initial.circleName}</h2>
          {paused ? <StateStamp state="paused" /> : optOut ? <span className="small muted">Sitting out the next round.</span> : <span className="small muted">You&apos;re in for the next round.</span>}
        </div>
        <div className="circle-controls">
          <Button variant="secondary" disabled={busy !== null} onClick={async () => { const next = paused ? "active" : "paused"; if (await send("status", { status: next })) setStatus(next); }}>
            {busy === "status" ? <><Loader variant="sip" /> One sec</> : paused ? ui.cta.resume : ui.cta.pause}
          </Button>
          {!paused && (
            <Button variant="secondary" disabled={busy !== null} aria-pressed={optOut} onClick={async () => { if (await send("skip", { optOutNextRound: !optOut })) setOptOut(!optOut); }}>
              {busy === "skip" ? <><Loader variant="sip" /> One sec</> : optOut ? ui.hub.unskip : ui.hub.skip}
            </Button>
          )}
        </div>
      </div>

      {paused && <p className="muted">{ui.paused.body}</p>}

      <label className="stack" htmlFor={`intro-${initial.id}`}>
        <span className="small">{ui.hub.introHint}</span>
        <textarea
          id={`intro-${initial.id}`} className="input voice" rows={3} maxLength={500}
          value={intro} onChange={(e) => setIntro(e.target.value)}
          placeholder="I run support by day and bake sourdough by night."
        />
      </label>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <Button disabled={busy !== null || intro.trim() === saved} onClick={async () => { if (await send("intro", { intro })) { setSaved(intro.trim()); setMsg("Saved."); } }}>
          {busy === "intro" ? <><Loader variant="sip" /> Saving</> : ui.cta.saveIntro}
        </Button>
        <div className="row">
          <Link className="textlink" href={`/wall/${initial.circleId}`}>{ui.hub.wall}</Link>
          {initial.organizer && <Link className="textlink" href={`/circle/${initial.circleId}`}>{ui.hub.setupLink}</Link>}
        </div>
      </div>
      <p className="small" role="status">{msg}</p>
    </Card>
  );
}
