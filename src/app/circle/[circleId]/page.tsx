import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { PunchCard } from "@/components/PunchCard";
import { Stamp, StateStamp } from "@/components/Stamp";
import { getSession } from "@/lib/auth";
import { organizedCircle, reportFor } from "@/lib/dashboard";
import { ui } from "@/lib/copy";
import { slackEnabled } from "@/lib/mode";
import { announcementsFor } from "@/lib/web";
import { Controls } from "./Controls";
import { JoinLink } from "./JoinLink";

export const metadata: Metadata = { title: "Circle setup · Sip & Connect", robots: { index: false } };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const list = (n: string[]) => (n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

export default async function CircleSetup({ params }: { params: Promise<{ circleId: string }> }) {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const { circleId } = await params;
  // Missing and not-yours look the same, so a Circle id can't be probed.
  const circle = await organizedCircle(session.slackUserId, circleId);
  if (!circle) {
    return (
      <>
        <header className="site-header"><div className="container"><Logo /></div></header>
        <main className="container section stack">
          <EmptyState title={ui.circlePage.notYours.title} body={ui.circlePage.notYours.body} />
          <div><Button variant="secondary" href="/me">Back to my page</Button></div>
        </main>
      </>
    );
  }
  const r = await reportFor(circle);
  const web = !slackEnabled();
  const hasRound = web && !!(await announcementsFor(circle.id));
  const active = r.people.filter((p) => p.status === "active").length;
  const paused = r.people.length - active;

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div className="stack" style={{ gap: 6 }}>
            <h1>{r.circle.name}</h1>
            <p className="muted">{ui.circlePage.sub}</p>
          </div>
          <div className="row">
            {hasRound && <Button variant="secondary" href={`/circle/${r.circle.id}/round`}>Round announcements</Button>}
            <Button variant="secondary" href="/dashboard">{ui.hub.allCircles}</Button>
            <Button variant="secondary" href="/me">My page</Button>
          </div>
        </div>
        {r.circle.status === "paused" && <div><StateStamp state="paused" /></div>}

        {web && (
          <Card tilt={0.4} pin="tape" tape="poppy" tapeAngle={-3} className="stack">
            <h3>Share this link to invite people</h3>
            <JoinLink circleId={r.circle.id} />
          </Card>
        )}

        <section className="stack" aria-label={r.circle.name}>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <Card tilt={-0.6} pin="tape" tape="honey" className="stack" style={{ flex: "1 1 280px" }}>
              <h3>Settings</h3>
              <Controls circleId={r.circle.id} cadence={r.circle.cadence} status={r.circle.status} webOnly={web} />
            </Card>
            <Card tilt={0.5} pin="pin" className="stack" style={{ flex: "1 1 240px" }}>
              <h3>Who&apos;s in</h3>
              <p className="small muted">{active} in, {paused} on a break</p>
              {r.people.length === 0 ? <p className="muted">{ui.empty.circle.title} {ui.empty.circle.body}</p> : (
                <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
                  {r.people.map((p, j) => (
                    <li key={j} className="row" style={{ justifyContent: "space-between" }}>
                      <span className="row" style={{ gap: 10 }}>
                        <Avatar name={p.name} size={32} src={p.photo ? `/api/profile/photo/${encodeURIComponent(p.slackId)}` : null} />
                        {p.name}
                      </span>
                      {p.status === "paused" ? <StateStamp state="paused" /> : p.skipping ? <Stamp tone="honey" rotate={2}>Sitting out</Stamp> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card tilt={-0.4} pin="tape" tape="mist" className="stack">
            <h3>Latest round{r.latest ? ` · ${day(r.latest.at)}` : ""}</h3>
            {!r.latest ? <p className="muted">No rounds yet. Your first one will show up here.</p> : (
              <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
                {r.latest.groups.map((g, j) => (
                  <li key={j} className="row" style={{ justifyContent: "space-between" }}>
                    <span>{list(g.names)}</span>
                    <span className="row" style={{ gap: 8 }}>
                      {g.rating ? <span className="small muted">rated {g.rating} of 5</span> : null}
                      <StateStamp state={g.status === "connected" ? "met" : "brewing"} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="row" style={{ alignItems: "flex-start" }}>
            <Card tilt={0.6} pin="pin" className="stack" style={{ flex: "1 1 280px" }}>
              <h3>Round history</h3>
              {r.history.length === 0 ? <p className="muted">Nothing yet.</p> : (
                <>
                  <PunchCard done={Math.min(r.history.length, 8)} />
                  <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
                    {r.history.map((h, j) => (
                      <li key={j} className="small">{day(h.at)}: {h.groups} {h.groups === 1 ? "group" : "groups"}, {h.connected} connected{h.avgRating ? `, average rating ${h.avgRating}` : ""}</li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
            <Card tilt={-0.5} pin="tape" tape="poppy" tapeAngle={4} className="stack" style={{ flex: "1 1 280px" }}>
              <h3>Feedback from the Circle</h3>
              {r.feedback.length === 0 ? <p className="muted">{ui.empty.feedback.title} {ui.empty.feedback.body}</p> : (
                <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
                  {r.feedback.map((f, j) => (
                    <li key={j} className="stack">
                      <span className="small muted">{f.kind === "bug" ? "A bug" : "An idea"} from {f.from}, {day(f.at)}</span>
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </section>
      </main>
    </>
  );
}
