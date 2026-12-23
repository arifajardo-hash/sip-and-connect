import type { Metadata } from "next";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { circleById } from "@/lib/db";
import { slackEnabled } from "@/lib/mode";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Join a Circle · Sip & Connect", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Join({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const circle = slackEnabled() ? null : await circleById(circleId);
  const ok = !!circle && circle.slack_channel_id.startsWith("web:");
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack" style={{ maxWidth: 560 }}>
        {!ok ? (
          <EmptyState title="That link doesn't lead anywhere." body="Check it with whoever invited you." />
        ) : (
          <>
            <h1>Join {circle!.name}</h1>
            <p className="muted">Write a line or two about you. Each round you get paired with someone in this Circle, with a couple of things to start on.</p>
            {circle!.status === "paused" && <p className="small">This Circle is on a break. You can still join, and you&apos;ll be in when it&apos;s back.</p>}
            <Card tilt={0.5} pin="pin"><JoinForm circleId={circleId} /></Card>
          </>
        )}
      </main>
    </>
  );
}
