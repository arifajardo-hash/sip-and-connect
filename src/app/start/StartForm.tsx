"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";

export function StartForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setErr(null);
    const res = await fetch("/api/circles/create", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: f.get("name"), yourName: f.get("yourName"), handle: f.get("handle") }) });
    const j = (await res.json().catch(() => ({}))) as { circleId?: string; error?: string };
    if (res.ok && j.circleId) { router.push(`/circle/${j.circleId}`); return; }
    setErr(j.error ?? "That didn't go through. Try again."); setBusy(false);
  }

  return (
    <Card tilt={-0.6} pin="tape" tape="honey">
      <form className="stack" onSubmit={submit}>
        <label className="stack" style={{ gap: 4 }}>Circle name<input name="name" required maxLength={60} placeholder="Design crit" /></label>
        <label className="stack" style={{ gap: 4 }}>Your name<input name="yourName" required maxLength={60} placeholder="Maya Chen" /></label>
        <label className="stack" style={{ gap: 4 }}>Your Slack handle (optional)<input name="handle" maxLength={41} placeholder="maya.chen" /></label>
        <div><Button type="submit" variant="stamp" disabled={busy}>{busy ? "One sec" : "Start a Circle"}</Button></div>
        <p className="small" role="status">{err}</p>
      </form>
    </Card>
  );
}
