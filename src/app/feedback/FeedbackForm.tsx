"use client";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Loader } from "@/components/Loader";
import { ui } from "@/lib/copy";

export function FeedbackForm() {
  const [kind, setKind] = useState<"product_idea" | "bug">("product_idea");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send() {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(res.status === 401 ? ui.errors.signedOut : j.error ?? ui.errors.save);
      setText(""); setMsg(ui.feedbackPage.sent);
    } catch (e) { setMsg(e instanceof Error ? e.message : ui.errors.save); }
    finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <div className="row" role="group" aria-label="What kind of feedback">
        <Button variant={kind === "product_idea" ? "primary" : "secondary"} aria-pressed={kind === "product_idea"} onClick={() => setKind("product_idea")}>An idea</Button>
        <Button variant={kind === "bug" ? "primary" : "secondary"} aria-pressed={kind === "bug"} onClick={() => setKind("bug")}>A bug</Button>
      </div>
      <label className="stack" htmlFor="fb-text">
        <span className="small">{kind === "bug" ? "What happened, and what did you expect?" : "What would make this better?"}</span>
        <textarea id="fb-text" className="input" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <Button disabled={busy || !text.trim()} onClick={send}>{busy ? <><Loader variant="sip" /> Sending</> : ui.cta.sendFeedback}</Button>
      </div>
      <p className="small" role="status">{msg}</p>
    </div>
  );
}
