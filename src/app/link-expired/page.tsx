import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";

export default function LinkExpired() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section">
        <Card className="stack" style={{ maxWidth: 480 }}>
          <span className="ticket">Link used up</span>
          <h1>That link has gone cold.</h1>
          <p className="muted">Magic links work once and expire after 15 minutes. Run <code>/sip me</code> in Slack and we&apos;ll pour you a fresh one.</p>
        </Card>
      </main>
    </>
  );
}
