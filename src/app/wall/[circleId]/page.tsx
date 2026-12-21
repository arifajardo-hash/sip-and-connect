import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { isOrganizer } from "@/lib/rounds";
import { isMember, wallPosts } from "@/lib/wall";
import { slackCopy, ui } from "@/lib/copy";
import type { Circle } from "@/lib/db";
import { TakeDown, WallForm } from "./WallClient";

export const metadata: Metadata = { title: "Circle wall · Sip & Connect", robots: { index: false } };

export default async function Wall({ params }: { params: Promise<{ circleId: string }> }) {
  const { circleId } = await params;
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const circle = await getEnv().DB.prepare("SELECT * FROM circles WHERE id = ?").bind(circleId).first<Circle>();
  const member = circle ? await isMember(circleId, session.slackUserId) : false;
  // Same page for "no such Circle" and "not in it", so it doesn't reveal which Circles exist.
  if (!circle || !member) {
    return (
      <>
        <header className="site-header"><div className="container"><Logo /></div></header>
        <main className="container section"><EmptyState title="That wall's for members." body={slackCopy.wallNotMember} /></main>
      </>
    );
  }
  const posts = await wallPosts(circleId);
  const organizer = isOrganizer(circle, session.slackUserId);
  const tapes = ["honey", "poppy", "mist"] as const;

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <h1>{circle.name}</h1>
        <p className="muted">{ui.wallPage.body}</p>
        <Card tilt={-0.6} pin="tape" tape="mist" className="stack" style={{ maxWidth: 560 }}>
          <WallForm circleId={circleId} />
        </Card>
        {posts.length === 0 ? (
          <EmptyState title={ui.empty.wall.title} body={ui.empty.wall.body} />
        ) : (
          <div className="row" style={{ alignItems: "flex-start" }}>
            {posts.map((p, i) => (
              <Card key={p.id} tilt={((i * 7) % 5 - 2) * 0.5} pin={i % 3 === 1 ? "pin" : "tape"} tape={tapes[i % 3]} tapeAngle={(i % 2 ? 4 : -3)} className="stack" style={{ width: p.type === "photo" ? 300 : 260 }}>
                {p.image_key && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/wall/image/${p.id}`} alt={p.text ?? `Photo shared by ${p.author_name ?? "a member"}`} style={{ width: "100%", borderRadius: 12, border: "var(--outline)" }} />
                )}
                {p.text && <p className={p.type === "question" ? "voice" : undefined}>{p.text}</p>}
                <p className="small muted">{p.type === "question" ? "A question from" : "Pinned by"} {p.author_name ?? "a member"}</p>
                {(p.author_slack_id === session.slackUserId || organizer) && <TakeDown id={p.id} />}
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
