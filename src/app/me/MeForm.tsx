"use client";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Loader } from "@/components/Loader";
import { StateStamp } from "@/components/Stamp";
import { ui } from "@/lib/copy";

type Props = { id: string; intro: string; status: "active" | "paused"; optOut: boolean };

export function MeForm(initial: Props) {
  const [intro, setIntro] = useState(initial.intro);
  const [status, setStatus] = useState(initial.status);
  const [optOut, setOptOut] = useState(initial.optOut);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(initial.intro);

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
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        {paused ? <StateStamp state="paused" /> : <span className="small muted">You&apos;re in for the next round.</span>}
      </div>

      {paused ? (
        <div className="stack"><h3>{ui.paused.title}</h3><p className="muted">{ui.paused.body}</p></div>
      ) : null}

      <label className="stack" htmlFor={`intro-${initial.id}`}>
        <span className="small">A line or two about you. This is what your match reads first.</span>
        <textarea
          id={`intro-${initial.id}`} className="input voice" rows={4} maxLength={500}
          value={intro} onChange={(e) => setIntro(e.target.value)}
          placeholder="I run support by day and bake sourdough by night."
        />
      </label>

      <div className="row">
        <Button disabled={busy !== null || intro.trim() === saved} onClick={async () => { if (await send("intro", { intro })) { setSaved(intro.trim()); setMsg("Saved."); } }}>
          {busy === "intro" ? <><Loader variant="sip" /> Saving</> : ui.cta.saveIntro}
        </Button>
        <Button variant="secondary" disabled={busy !== null} onClick={async () => { const next = paused ? "active" : "paused"; if (await send("status", { status: next })) setStatus(next); }}>
          {busy === "status" ? <><Loader variant="sip" /> One sec</> : paused ? ui.cta.resume : ui.cta.pause}
        </Button>
        {!paused && (
          <Button variant="secondary" disabled={busy !== null} aria-pressed={optOut} onClick={async () => { if (await send("skip", { optOutNextRound: !optOut })) setOptOut(!optOut); }}>
            {optOut ? "Put me back in next round" : "Skip next round"}
          </Button>
        )}
      </div>
      <p className="small" role="status">{msg}</p>
    </div>
  );
}
