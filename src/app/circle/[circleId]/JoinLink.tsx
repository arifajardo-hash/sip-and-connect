"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";

/** The public link an organizer shares so people can join. Built from the page's own address. */
export function JoinLink({ circleId }: { circleId: string }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { setUrl(`${window.location.origin}/join/${circleId}`); }, [circleId]);
  return (
    <div className="stack">
      <div className="join-link"><code>{url || "…"}</code>
        <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* select it by hand */ } }}>{copied ? "Copied" : "Copy link"}</Button>
      </div>
      <p className="small muted">Anyone with this link can join. Share it where your people are.</p>
    </div>
  );
}
