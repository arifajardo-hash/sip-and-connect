"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";

export function JoinForm({ circleId }: { circleId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr(null);
    const res = await fetch("/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ circleId, name: f.get("name"), intro: f.get("intro"), handle: f.get("handle") }) });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) { router.push("/me"); return; }
    setErr(j.error ?? "That didn't go through. Try again."); setBusy(false);
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label className="stack" style={{ gap: 4 }}>Your name<input name="name" required maxLength={60} placeholder="Sam Ortiz" /></label>
      <label className="stack" style={{ gap: 4 }}>A line or two about you<textarea name="intro" rows={3} maxLength={500} placeholder="Sourdough obsessive. Ask me about my starter." /></label>
      <label className="stack" style={{ gap: 4 }}>Your Slack handle (optional)<input name="handle" maxLength={41} placeholder="sam.ortiz" /></label>
      <div><Button type="submit" variant="stamp" disabled={busy}>{busy ? "One sec" : "Pull up a chair"}</Button></div>
      <p className="small" role="status">{err}</p>
    </form>
  );
}
