import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { PunchCard } from "@/components/PunchCard";
import { StateStamp } from "@/components/Stamp";
import { getSession } from "@/lib/auth";
import { participantsForUser } from "@/lib/db";
import { historyFor } from "@/lib/history";
import { organizedCircleIds } from "@/lib/hub";
import { profileOf } from "@/lib/profile";
import { ui } from "@/lib/copy";
import { CircleCard } from "./CircleCard";
import { FeedbackModal } from "./FeedbackModal";
import { ProfileCard } from "./ProfileCard";
import { VoteButtons } from "./VoteButtons";

export const metadata: Metadata = { title: "My page · Sip & Connect", robots: { index: false } };

const list = (n: string[]) => (n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);

export default async function Me() {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  const [mine, organizes, rounds, profile] = await Promise.all([participantsForUser(session.slackUserId), organizedCircleIds(session.slackUserId), historyFor(session.slackUserId), profileOf(session.slackUserId)]);
  const fullName = mine[0]?.display_name;
  const first = fullName?.split(" ")[0];
  const met = rounds.filter((r) => r.status === "connected").length;

  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", maxWidth: 680 }}>
          <div className="stack" style={{ gap: 6 }}>
            <h1>{first ? `Hi, ${first}.` : "Your page"}</h1>
            <p className="muted">{ui.hub.sub}</p>
          </div>
          <FeedbackModal />
        </div>

        {mine.length === 0 ? (
          <EmptyState title={ui.empty.circle.title} body="Open a Circle's join link, or ask your organizer for one." />
        ) : (
          <>
            <div style={{ maxWidth: 680 }}>
              <ProfileCard name={fullName ?? "You"} slackId={session.slackUserId} photoVersion={profile?.photo_key ? profile.updated_at : null} />
            </div>

            <section className="stack" style={{ maxWidth: 680 }} aria-labelledby="circles-h">
              <h2 id="circles-h">{ui.hub.circles}</h2>
              {mine.map((p, i) => (
                <CircleCard key={p.id} id={p.id} circleId={p.circle_id} circleName={p.circle_name} intro={p.intro}
                  status={p.status as "active" | "paused"} optOut={!!p.opt_out_next_round} organizer={organizes.has(p.circle_id)} index={i} />
              ))}
            </section>

            <section className="stack" style={{ maxWidth: 680 }} aria-labelledby="met-h">
              <h2 id="met-h">{ui.hub.met}</h2>
              {rounds.length === 0 ? (
                <p className="muted">{ui.empty.history.body}</p>
              ) : (
                <>
                  <Card tilt={-0.4} pin="tape" tape="honey" className="stack">
                    <p className="small muted">{rounds.length} {rounds.length === 1 ? "round" : "rounds"}, {met} where you connected</p>
                    <PunchCard done={Math.min(rounds.length, 8)} />
                  </Card>
                  {rounds.map((r, i) => (
                    <Card key={r.pairId} tilt={i % 2 ? 0.5 : -0.5} pin={i % 3 === 0 ? "pin" : "tape"} tape={(["poppy", "mist", "honey"] as const)[i % 3]} tapeAngle={i % 2 ? 4 : -3} className="stack">
                      <div className="row" style={{ justifyContent: "space-between" }}>
                        <h3>{list(r.partners) || "A round"}</h3>
                        <StateStamp state={r.status === "connected" ? "met" : "brewing"} />
                      </div>
                      <p className="small muted">{r.circleName} · {new Date(r.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}{r.rating ? ` · you rated it ${r.rating} of 5` : ""}</p>
                      {r.starters.map((st) => (
                        <div key={st.id} className="stack">
                          <p className="voice">{st.text}</p>
                          <VoteButtons starterId={st.id} mine={st.mine} />
                        </div>
                      ))}
                    </Card>
                  ))}
                </>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
