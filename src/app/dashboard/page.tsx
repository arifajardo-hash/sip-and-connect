import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { StateStamp } from "@/components/Stamp";
import { getSession } from "@/lib/auth";
import { organizedCircles, peopleCounts } from "@/lib/dashboard";
import { ui } from "@/lib/copy";

export const metadata: Metadata = { title: "Your Circles · Sip & Connect", robots: { index: false } };

const CADENCE: Record<string, string> = { manual: "Only when you run it", weekly: "Weekly", biweekly: "Every two weeks" };

export default async function Dashboard() {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const circles = await organizedCircles(session.slackUserId);
  const counts = await peopleCounts(circles.map((c) => c.id));

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div className="stack" style={{ gap: 6 }}>
            <h1>{ui.dashboard.title}</h1>
            <p className="muted">{ui.dashboard.body}</p>
          </div>
          <Button variant="secondary" href="/me">My page</Button>
        </div>
        {circles.length === 0 && <EmptyState title={ui.dashboard.noCircles.title} body={ui.dashboard.noCircles.body} />}
        <div className="stack" style={{ maxWidth: 680 }}>
          {circles.map((c, i) => {
            const n = counts.get(c.id) ?? { active: 0, paused: 0 };
            return (
              <Card key={c.id} tilt={i % 2 ? 0.6 : -0.6} pin={i % 2 ? "tape" : "pin"} tape={(["honey", "poppy", "mist"] as const)[i % 3]} className="circle-head">
                <div className="stack" style={{ gap: 6 }}>
                  <h2>{c.name}</h2>
                  <p className="small muted">{n.active} in{n.paused ? `, ${n.paused} on a break` : ""} · {CADENCE[c.cadence] ?? c.cadence}</p>
                  {c.status === "paused" && <StateStamp state="paused" />}
                </div>
                <Button href={`/circle/${c.id}`}>{ui.hub.setupLink}</Button>
              </Card>
            );
          })}
        </div>
      </main>
    </>
  );
}
