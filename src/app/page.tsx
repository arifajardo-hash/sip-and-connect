import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Logo } from "@/components/Logo";
import { PunchCard } from "@/components/PunchCard";
import { Stamp } from "@/components/Stamp";
import { Cup, Pair, Pause, Ticket } from "@/components/icons";

export default function Home() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="stack">
              <h1 className="hero-title">You two should talk.</h1>
              <p style={{ fontSize: 19 }}>
                Sip &amp; Connect pairs you with someone in your Slack channel, says the first hello, and then gets out of the way. You pick the time.
              </p>
              <div className="row">
                <Button href="#how">See how a round works</Button>
                <Button variant="secondary" href="#circles">What&apos;s a Circle?</Button>
              </div>
            </div>

            <Card tilt={1.5} className="stack" style={{ paddingTop: 36 }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div className="row" style={{ gap: 0 }}>
                  <Avatar name="Maya Chen" />
                  <span style={{ marginLeft: -10 }}><Avatar name="Sam Ortiz" /></span>
                </div>
                <Stamp thunk rotate={-6}>Matched</Stamp>
              </div>
              <p className="voice">&ldquo;I run support by day and bake sourdough by night. Ask me about my starter, the bread one.&rdquo;</p>
              <p className="small muted">Maya Chen, in #design-crit</p>
            </Card>
          </div>
        </section>

        <div className="container"><div className="perforated" aria-hidden="true" /></div>

        <section className="section" id="how">
          <div className="container stack">
            <h2>How a round works</h2>
            <div className="scatter">
              <Card tilt={-1.5} className="stack" style={{ width: 300 }}>
                <Cup size={32} />
                <h3>Pull up a chair</h3>
                <p>Join your Circle from its Slack channel and write a line or two about yourself.</p>
              </Card>
              <Card tilt={1.2} pin="tape" className="stack" style={{ width: 250, marginTop: 28 }}>
                <Pair size={32} />
                <h3>Meet someone new</h3>
                <p>Each round we pair you up and send a hello with a couple of things to talk about.</p>
              </Card>
              <Card tilt={-0.8} className="stack" style={{ width: 330, marginTop: 8 }}>
                <Ticket size={32} />
                <h3>Pick your own time</h3>
                <p>Then we step back. Not this round? Skip it or pause before pairing, no explanation needed.</p>
                <div className="row small"><Pause size={20} /> <span>Pausing is always one tap.</span></div>
              </Card>
            </div>
          </div>
        </section>

        <div className="container"><div className="perforated" aria-hidden="true" /></div>

        <section className="section" id="circles">
          <div className="container split">
            <div className="stack">
              <h2>One channel, one Circle</h2>
              <p>A Circle is a Slack channel. Whoever opts in from it is in the pool, and pairs only form inside it. Your history stays yours.</p>
            </div>
            <Card tilt={-1} pin="tape" className="stack">
              <h3>Maya&apos;s punch card</h3>
              <PunchCard done={5} />
              <p className="small muted">Five coffees so far. Three to go.</p>
            </Card>
          </div>
        </section>
      </main>

      <footer className="site-footer"><div className="container small muted">Hand-poured in Slack.</div></footer>
    </>
  );
}
