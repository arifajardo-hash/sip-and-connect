import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { CoffeeRing, RingBullet } from "@/components/CoffeeRing";
import { EmptyState } from "@/components/EmptyState";
import { Logo } from "@/components/Logo";
import { Swash } from "@/components/Marginalia";
import { MatchCard } from "@/components/MatchCard";
import { PunchCard } from "@/components/PunchCard";
import { Ticket, TearLine } from "@/components/Ticket";
import { Cup, Pair, Pause, Ticket as TicketIcon } from "@/components/icons";
import { ui } from "@/lib/copy";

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
                Sip &amp; Connect pairs you with someone in your Slack channel, says the first hello, then gets out of the way. You pick the time.
              </p>
              <div className="row" style={{ gap: 16 }}>
                <Button variant="stamp" href="#start">{ui.cta.startCircle}</Button>
                <Button variant="secondary" href="#how">{ui.cta.howItWorks}</Button>
                <a className="text-link" href="#circles">{ui.cta.whatsCircle}</a>
              </div>
            </div>

            <div className="relative">
              <CoffeeRing size={260} style={{ top: -50, right: -50 }} />
              <MatchCard
                a="Maya Chen" b="Sam Ortiz" stampTone="pine"
                intro="“I run support by day and bake sourdough by night. Ask me about my starter, the bread one.”"
                from="Maya Chen, in #design-crit"
              />
            </div>
          </div>
        </section>

        <div className="container"><div className="perforated" aria-hidden="true" /></div>

        <section className="section relative" id="how">
          <CoffeeRing size={200} style={{ top: 10, left: -70 }} />
          <div className="container stack relative">
            <h2>How a round works</h2>
            <div className="scatter">
              <Card tilt={-1.5} pin="pin" at={42} className="stack" style={{ width: 300 }}>
                <Cup size={32} />
                <h3>Pull up a chair</h3>
                <p>Join your Circle from its Slack channel and write a line or two about you. That&apos;s the whole signup.</p>
              </Card>
              <Card tilt={1.2} pin="tape" tape="mist" tapeAngle={4} at={62} className="stack" style={{ width: 250, marginTop: 28 }}>
                <Pair size={32} />
                <h3>Meet someone new</h3>
                <p>Each round we pair you with a Circle-mate and send a hello with a couple of things to get you started.</p>
              </Card>
              <Card tilt={-0.8} pin="tape" tape="honey" tapeAngle={-6} at={30} className="stack" style={{ width: 330, marginTop: 8 }}>
                <TicketIcon size={32} />
                <h3>Pick your own time</h3>
                <p>Then we step back. You two find a slot that suits you both. Not this round? Skip it or pause, no explanation owed.</p>
                <p className="small"><RingBullet /><Pause size={18} style={{ verticalAlign: -3 }} /> Pausing is always one tap.</p>
              </Card>
            </div>
          </div>
        </section>

        <div className="container"><div className="perforated" aria-hidden="true" /></div>

        <section className="section" id="circles">
          <div className="container split">
            <div className="stack">
              <div>
                <h2>One channel, one Circle</h2>
                <Swash width={210} />
              </div>
              <p>A Circle is a Slack channel. Whoever opts in from it is in the pool, and pairs only form inside it. Your history stays yours.</p>
            </div>
            <Ticket tilt={-1}>
              <h3>Maya&apos;s punch card</h3>
              <div style={{ marginTop: 14 }}><PunchCard done={5} punchNew /></div>
              <TearLine />
              <p className="small muted">Five coffees so far. Three to go.</p>
            </Ticket>
          </div>
        </section>

        <div className="container"><div className="perforated" aria-hidden="true" /></div>

        <section className="section" id="start">
          <div className="container split">
            <div className="stack">
              <h2>Start a Circle</h2>
              <p>Three steps, two minutes, no meeting about the meeting.</p>
              <ol className="steps">
                <li>Add the Sip &amp; Connect bot to your channel.</li>
                <li>Type <strong>/sip setup</strong>.</li>
                <li>Ask people to type <strong>/sip join</strong>.</li>
              </ol>
            </div>
            <EmptyState tilt={1.5} title={ui.empty.circle.title} body={ui.empty.circle.body} />
          </div>
        </section>
      </main>

      <footer className="site-footer"><div className="container small muted">Hand-poured in Slack.</div></footer>
    </>
  );
}
