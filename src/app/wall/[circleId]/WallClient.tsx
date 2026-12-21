"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Loader } from "@/components/Loader";
import { ui } from "@/lib/copy";

type Kind = "highlight" | "photo" | "question";

export function WallForm({ circleId }: { circleId: string }) {
  const router = useRouter();
  const [type, setType] = useState<Kind>("highlight");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/wall", { method: "POST", body: new FormData(form) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(res.status === 401 ? ui.errors.signedOut : j.error ?? ui.errors.save);
      form.reset(); setType("highlight"); router.refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : ui.errors.save); }
    finally { setBusy(false); }
  }

  const labels: Record<Kind, string> = { highlight: "A highlight", photo: "A photo", question: "A question" };
  return (
    <form className="stack" onSubmit={submit}>
      <input type="hidden" name="circleId" value={circleId} />
      <input type="hidden" name="type" value={type} />
      <div className="row" role="group" aria-label="What to pin">
        {(Object.keys(labels) as Kind[]).map((k) => (
          <Button key={k} type="button" variant={type === k ? "primary" : "secondary"} aria-pressed={type === k} onClick={() => setType(k)}>{labels[k]}</Button>
        ))}
      </div>
      {type === "photo" && (
        <label className="stack" htmlFor="wall-photo">
          <span className="small">JPEG, PNG or WebP, up to 5 MB.</span>
          <input id="wall-photo" className="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required />
        </label>
      )}
      <label className="stack" htmlFor="wall-text">
        <span className="small">{type === "photo" ? "A caption, if you like." : type === "question" ? "A question for the whole Circle." : "Something worth sharing."}</span>
        <textarea id="wall-text" className="input" name="text" rows={3} maxLength={500} required={type !== "photo"} />
      </label>
      {type === "question" && (
        <label className="row" htmlFor="wall-starter">
          <input id="wall-starter" type="checkbox" name="asStarter" />
          <span className="small">Also use it as a conversation starter in this Circle&apos;s rounds.</span>
        </label>
      )}
      <div className="row">
        <Button type="submit" disabled={busy}>{busy ? <><Loader variant="sip" /> Pinning</> : ui.cta.share}</Button>
      </div>
      <p className="small" role="status">{msg}</p>
    </form>
  );
}

/** Take down a post of yours (a Circle organizer can too). A photo's file is deleted. */
export function TakeDown({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="secondary" disabled={busy} onClick={async () => {
      setBusy(true);
      const res = await fetch("/api/wall", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hide: id }) });
      setBusy(false);
      if (res.ok) router.refresh();
    }}>Take it down</Button>
  );
}
