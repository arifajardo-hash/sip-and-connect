import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
import { participantsForUser } from "@/lib/db";
import { ui } from "@/lib/copy";
import { MeForm } from "./MeForm";

export const metadata: Metadata = { title: "My page · Sip & Connect", robots: { index: false } };

export default async function Me() {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const mine = await participantsForUser(session.slackUserId);

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <h1>Your page</h1>
        {mine.length === 0 ? (
          <EmptyState title={ui.empty.circle.title} body="Type /sip join in a Circle's channel to pull up a chair." />
        ) : (
          <div className="stack" style={{ maxWidth: 560 }}>
            {mine.map((p, i) => (
              <Card key={p.id} tilt={i % 2 ? 0.8 : -0.8} pin={i % 2 ? "tape" : "pin"} className="stack">
                <h2>{p.circle_name}</h2>
                <MeForm id={p.id} intro={p.intro} status={p.status} optOut={!!p.opt_out_next_round} />
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
