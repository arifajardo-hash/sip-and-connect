import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";

const steps = [
  { n: "01", title: "Pull up a chair", body: "Join your Circle from its Slack channel and write a line or two about you." },
  { n: "02", title: "Meet someone new", body: "Every round, we pair you with a Circle-mate and send a hello with a couple of things to talk about." },
  { n: "03", title: "Pick your own time", body: "Then we step back. You two choose when. Skip or pause any round, no questions asked." },
];

export default function Home() {
  return (
    <>
      <header className="site-header">
        <div className="container"><Logo /></div>
      </header>

      <main>
        <section className="hero">
          <div className="container stack">
            <span className="ticket">Round 04 · Coffee chats for Slack</span>
            <h1 className="hero-title">You two should talk.</h1>
            <p className="lead">Sip &amp; Connect pairs you with someone in your Circle, says the first hello, and gets out of the way.</p>
            <div className="row">
              <Button href="#how">How it works</Button>
              <Button variant="secondary" href="#circles">What&apos;s a Circle?</Button>
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="container stack">
            <h2>How it works</h2>
            <div className="grid-3">
              {steps.map((s) => (
                <Card key={s.n} className="stack">
                  <span className="ticket">{s.n}</span>
                  <h3>{s.title}</h3>
                  <p className="muted">{s.body}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <div className="container"><div className="ring-divider" aria-hidden="true"><span /></div></div>

        <section className="section" id="circles">
          <div className="container stack">
            <h2>One channel, one Circle</h2>
            <p className="muted" style={{ maxWidth: 560 }}>
              A Circle is a Slack channel. Whoever opts in from it is in the pool. Low pressure, easy to skip, always judgment-free.
            </p>
            <Card className="stack" style={{ maxWidth: 420 }}>
              <div className="pair-demo">
                <Avatar name="Maya Chen" />
                <Avatar name="Sam Ortiz" />
                <Badge tone="connected">Connected</Badge>
              </div>
              <p><span className="ring-bullet" />Maya &amp; Sam, over a refill.</p>
              <div className="row">
                <Badge>Starter</Badge>
                <Badge tone="paused">Paused</Badge>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container"><span className="ticket">Hand-poured in Slack</span></div>
      </footer>
    </>
  );
}
