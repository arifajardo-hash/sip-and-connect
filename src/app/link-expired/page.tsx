import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";
import { Stamp } from "@/components/Stamp";

export default function LinkExpired() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section">
        <Card tilt={-1} className="stack" style={{ maxWidth: 480 }}>
          <Stamp tone="sage" rotate={3}>Expired</Stamp>
          <h1>That link has gone cold.</h1>
          <p>Magic links work once and expire after 15 minutes. Run <strong>/sip me</strong> in Slack and we&apos;ll send a fresh one.</p>
        </Card>
      </main>
    </>
  );
}
