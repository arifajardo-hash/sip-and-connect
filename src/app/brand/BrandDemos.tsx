"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { CupProgress } from "@/components/CupProgress";
import { Loader } from "@/components/Loader";
import { PunchCard } from "@/components/PunchCard";
import { RunRound } from "@/components/RunRound";
import { Toast } from "@/components/Toast";

export function ToastDemo() {
  const [n, setN] = useState(0);
  useEffect(() => { if (!n) return; const t = setTimeout(() => setN(0), 3500); return () => clearTimeout(t); }, [n]);
  return (
    <div className="stack" style={{ minHeight: 120 }}>
      <Button variant="secondary" onClick={() => setN((x) => x + 1)}>Show a toast</Button>
      <div>{n > 0 && <Toast key={n}>You two are connected. Nice.</Toast>}</div>
    </div>
  );
}

export function PunchDemo() {
  const [done, setDone] = useState(4);
  return (
    <div className="stack">
      <PunchCard key={done} done={done} punchNew={done > 4} />
      <Button variant="secondary" onClick={() => setDone((d) => (d >= 8 ? 4 : d + 1))}>{done >= 8 ? "Start a fresh card" : "Close a round"}</Button>
    </div>
  );
}

export function ProgressDemo() {
  const [v, setV] = useState(0.4);
  return (
    <div className="row" style={{ gap: 20 }}>
      <CupProgress value={v} size={72} label="Pairing progress" />
      <input type="range" min={0} max={100} value={Math.round(v * 100)} onChange={(e) => setV(Number(e.target.value) / 100)} aria-label="Progress" />
    </div>
  );
}

export function InlineSipDemo() {
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!busy) return; const t = setTimeout(() => setBusy(false), 3000); return () => clearTimeout(t); }, [busy]);
  return <Button onClick={() => setBusy(true)} disabled={busy}>{busy ? <><Loader variant="sip" /> Saving</> : "Save my intro"}</Button>;
}

export function RunRoundDemo() {
  return <RunRound action={() => new Promise((r) => setTimeout(r, 3500))} />;
}
