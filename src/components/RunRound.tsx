"use client";
import { useState } from "react";
import { Button } from "./Button";
import { Loader } from "./Loader";
import { StateStamp } from "./Stamp";
import { ui } from "@/lib/copy";

/**
 * The "run a round" flow. While the action runs, the cups shuffle; when it lands, MATCHED thunks in.
 * `action` is a server action or any async function that makes the round.
 */
export function RunRound({ action }: { action: () => Promise<unknown> }) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setState("running");
    setErr(null);
    try { await action(); setState("done"); } catch (e) { setErr(e instanceof Error && e.message ? e.message : null); setState("error"); }
  }

  if (state === "running") return <Loader variant="shuffle" label="Shuffling the cups. Hang tight." />;
  return (
    <div className="stack" aria-live="polite">
      {state === "done" && (
        <div className="row" style={{ gap: 16 }}>
          <StateStamp state="matched" tone="pine" />
          <p>Round made. Everyone&apos;s paired and the hellos are on their way.</p>
        </div>
      )}
      {state === "error" && <p role="alert">{err ?? ui.errors.runRound}</p>}
      <div><Button onClick={run}>{ui.cta.runRound}</Button></div>
    </div>
  );
}
