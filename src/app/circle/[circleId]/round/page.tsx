import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
import { organizedCircle } from "@/lib/dashboard";
import { announcementsFor } from "@/lib/web";
import { Announcements } from "./Announcements";

export const metadata: Metadata = { title: "Round announcements · Sip & Connect", robots: { index: false } };

export default async function RoundAnnouncements({ params }: { params: Promise<{ circleId: string }> }) {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const { circleId } = await params;
  const circle = await organizedCircle(session.slackUserId, circleId);
  const data = circle ? await announcementsFor(circle.id) : null;
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        {!circle ? (
          <EmptyState title="That one's for the Circle's organizers." body="Open it from the Circle you run." />
        ) : (
          <>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div className="stack" style={{ gap: 6 }}>
                <h1>Round announcements</h1>
                <p className="muted">{circle.name}. Nothing has been sent. Copy each hello and send it yourself, over Slack or however you like.</p>
              </div>
              <Button variant="secondary" href={`/circle/${circle.id}`}>Back to the Circle</Button>
            </div>
            {!data ? <EmptyState title="No round yet." body="Run a round from the Circle page and the hellos land here." /> : <Announcements at={data.at} people={data.people} />}
          </>
        )}
      </main>
    </>
  );
}
