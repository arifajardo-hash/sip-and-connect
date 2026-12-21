import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { PunchCard } from "@/components/PunchCard";
import { StateStamp } from "@/components/Stamp";
import { getSession } from "@/lib/auth";
import { historyFor } from "@/lib/history";
import { ui } from "@/lib/copy";
import { VoteButtons } from "./VoteButtons";

export const metadata: Metadata = { title: "Your coffees · Sip & Connect", robots: { index: false } };

const list = (n: string[]) => (n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

export default async function History() {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const rounds = await historyFor(session.slackUserId);
  const met = rounds.filter((r) => r.status === "connected").length;

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <h1>{ui.historyPage.title}</h1>
        {rounds.length === 0 ? (
          <EmptyState title={ui.empty.history.title} body={ui.empty.history.body} />
        ) : (
          <div className="stack" style={{ maxWidth: 640 }}>
            <Card tilt={-0.6} pin="tape" tape="honey" className="stack">
              <p className="small muted">{rounds.length} {rounds.length === 1 ? "round" : "rounds"}, {met} where you connected</p>
              <PunchCard done={Math.min(rounds.length, 8)} />
            </Card>
            {rounds.map((r, i) => (
              <Card key={r.pairId} tilt={i % 2 ? 0.7 : -0.7} pin={i % 3 === 0 ? "pin" : "tape"} tape={(["poppy", "mist", "honey"] as const)[i % 3]} tapeAngle={i % 2 ? 4 : -3} className="stack">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <h2>{list(r.partners) || "A round"}</h2>
                  <StateStamp state={r.status === "connected" ? "met" : "brewing"} />
                </div>
                <p className="small muted">{r.circleName} · {new Date(r.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}{r.rating ? ` · you rated it ${r.rating} of 5` : ""}</p>
                {r.starters.map((s) => (
                  <div key={s.id} className="stack">
                    <p className="voice">{s.text}</p>
                    <VoteButtons starterId={s.id} mine={s.mine} />
                  </div>
                ))}
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
