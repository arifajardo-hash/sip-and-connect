import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";
import { Stamp } from "@/components/Stamp";
import { ui } from "@/lib/copy";

export default function LinkExpired() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section">
        <Card tilt={-1} className="stack" style={{ maxWidth: 480 }}>
          <Stamp tone="sage" rotate={3} thunk>Expired</Stamp>
          <h1>{ui.expired.title}</h1>
          <p>Open your Circle&apos;s join link again, or in Slack type <strong>/sip me</strong> for a fresh one.</p>
        </Card>
      </main>
    </>
  );
}
