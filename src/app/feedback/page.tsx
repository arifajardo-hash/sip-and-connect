import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";
import { getSession } from "@/lib/auth";
import { ui } from "@/lib/copy";
import { FeedbackForm } from "./FeedbackForm";

export const metadata: Metadata = { title: "Feedback · Sip & Connect", robots: { index: false } };

export default async function Feedback() {
  const session = await getSession();
  if (!session) redirect("/link-expired");
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack">
        <h1>{ui.feedbackPage.title}</h1>
        <Card tilt={-0.8} pin="tape" tape="mist" className="stack" style={{ maxWidth: 560 }}>
          <p className="muted">{ui.feedbackPage.body}</p>
          <FeedbackForm />
        </Card>
      </main>
    </>
  );
}
