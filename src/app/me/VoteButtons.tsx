"use client";
import { useState } from "react";
import { Button } from "@/components/Button";
import { slackCopy, ui } from "@/lib/copy";

/** Up or down a starter you were sent. One vote each, and you can change your mind. */
export function VoteButtons({ starterId, mine }: { starterId: string; mine: number }) {
  const [vote, setVote] = useState(mine);
  const [msg, setMsg] = useState<string | null>(null);
  async function send(value: 1 | -1) {
    setMsg(null);
    const res = await fetch("/api/starters/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ starterId, value }) });
    if (res.ok) setVote(value); else setMsg(res.status === 401 ? ui.errors.signedOut : ui.errors.save);
  }
  return (
    <span className="row" style={{ gap: 8 }}>
      <Button variant={vote === 1 ? "primary" : "secondary"} aria-pressed={vote === 1} onClick={() => send(1)}>{slackCopy.voteButtons.up}</Button>
      <Button variant={vote === -1 ? "primary" : "secondary"} aria-pressed={vote === -1} onClick={() => send(-1)}>{slackCopy.voteButtons.down}</Button>
      {msg && <span className="small" role="status">{msg}</span>}
    </span>
  );
}
