"use client";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";

type P = { participantId: string; name: string; handle: string | null; text: string };

export function Announcements({ at, people }: { at: string; people: P[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(key: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1800); } catch { setCopied("failed"); }
  }
  const all = people.map((p) => `--- ${p.name}${p.handle ? ` (@${p.handle})` : ""} ---\n${p.text}`).join("\n\n");
  return (
    <section className="stack" aria-label="Round announcements">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="small muted">{people.length} {people.length === 1 ? "hello" : "hellos"}, round of {new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</span>
        <Button variant="secondary" onClick={() => copy("all", all)}>{copied === "all" ? "Copied all" : "Copy all"}</Button>
      </div>
      {copied === "failed" && <p className="small" role="status">Your browser blocked copying. Select the text and copy it by hand.</p>}
      <div className="stack">
        {people.map((p, i) => (
          <Card key={p.participantId} tilt={i % 2 ? 0.4 : -0.4} pin={i % 3 === 0 ? "pin" : "tape"} className="stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h3>To {p.name}{p.handle ? <span className="small muted"> · @{p.handle}</span> : null}</h3>
              <Button variant="secondary" onClick={() => copy(p.participantId, p.text)}>{copied === p.participantId ? "Copied" : "Copy"}</Button>
            </div>
            <pre className="announce-text">{p.text}</pre>
          </Card>
        ))}
      </div>
    </section>
  );
}
