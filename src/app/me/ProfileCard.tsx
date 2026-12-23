"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Loader } from "@/components/Loader";
import { ui } from "@/lib/copy";

const MAX = 5 * 1024 * 1024;

/** Your profile: your name from Slack and an optional photo your Circles will see. */
export function ProfileCard({ name, slackId, photoVersion }: { name: string; slackId: string; photoVersion: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function send(what: "upload" | "remove", init: RequestInit) {
    setBusy(what); setMsg(null);
    try {
      const res = await fetch("/api/profile", { method: "POST", ...init });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(res.status === 401 ? ui.errors.signedOut : j.error ?? ui.errors.save);
      router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : ui.errors.save); }
    finally { setBusy(null); if (input.current) input.current.value = ""; }
  }

  function pick(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX) { setMsg(ui.errors.tooBig); return; }
    const fd = new FormData(); fd.append("photo", file);
    void send("upload", { body: fd });
  }

  return (
    <Card tilt={-0.5} pin="tape" tape="mist" className="profile-card">
      <Avatar name={name} size={84} src={photoVersion ? `/api/profile/photo/${encodeURIComponent(slackId)}?v=${encodeURIComponent(photoVersion)}` : null} />
      <div className="stack" style={{ gap: 8 }}>
        <h2>{name}</h2>
        <p className="small muted">{ui.hub.photoHint}</p>
        <div className="row">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <Button variant="secondary" disabled={busy !== null} onClick={() => input.current?.click()}>
            {busy === "upload" ? <><Loader variant="sip" /> Uploading</> : photoVersion ? ui.hub.changePhoto : ui.hub.addPhoto}
          </Button>
          {photoVersion && <Button variant="secondary" disabled={busy !== null} onClick={() => send("remove", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ remove: true }) })}>{ui.hub.removePhoto}</Button>}
        </div>
        <p className="small" role="status">{msg}</p>
      </div>
    </Card>
  );
}
