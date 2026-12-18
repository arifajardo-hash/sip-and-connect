import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { ui } from "@/lib/copy";

export const metadata: Metadata = { title: "Start a Circle · Sip & Connect" };

export default function Start() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section">
        <div className="split">
          <div className="stack">
            <h1>Start a Circle</h1>
            <p>Three steps, two minutes, no meeting about the meeting.</p>
            <ol className="steps">
              <li>Add the Sip &amp; Connect bot to your channel.</li>
              <li>Type <strong>/sip setup</strong>.</li>
              <li>Ask people to type <strong>/sip join</strong>.</li>
            </ol>
            <div><Button variant="secondary" href="/">Back to the pour</Button></div>
          </div>
          <EmptyState tilt={1.5} title={ui.empty.circle.title} body={ui.empty.circle.body} />
        </div>
      </main>
    </>
  );
}
