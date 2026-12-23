"use client";
import { useEffect, useRef, useState } from "react";
import { Card } from "./Card";
import { CoffeeRing } from "./CoffeeRing";
import { Loader } from "./Loader";
import { Swash } from "./Marginalia";
import { MatchCard } from "./MatchCard";
import { PunchCard } from "./PunchCard";
import { TearLine, Ticket } from "./Ticket";
import { Cup, Pair, Pause, Ticket as TicketIcon } from "./icons";
import { EmptyState } from "./EmptyState";
import { Button } from "@/components/Button";
import { ui } from "@/lib/copy";

type Tab = "brew" | "how" | "circle";
const TABS: { id: Tab; label: string }[] = [
  { id: "brew", label: ui.cta.startCircle },
  { id: "how", label: ui.cta.howItWorks },
  { id: "circle", label: ui.cta.whatsCircle },
];
const POUR_MS = 900;

function HowItWorks({ web }: { web: boolean }) {
  return (
    <div className="stack stage-settle">
      <h2>How a round works</h2>
      <div className="scatter" style={{ justifyContent: "center" }}>
        <Card tilt={-1.5} pin="pin" at={42} className="stack" style={{ width: 290 }}>
          <span className="step-badge" aria-hidden="true">01</span>
          <Cup size={32} />
          <h3>Pull up a chair</h3>
          <p>{web ? "Open your Circle's link and write a line or two about you. That's the whole signup." : "Join your Circle from its Slack channel and write a line or two about you. That's the whole signup."}</p>
        </Card>
        <Card tilt={1.2} pin="tape" tape="mist" tapeAngle={4} at={62} className="stack" style={{ width: 245, marginTop: 24 }}>
          <span className="step-badge" aria-hidden="true">02</span>
          <Pair size={32} />
          <h3>Meet someone new</h3>
          <p>{web ? "Each round we pair you with a Circle-mate. Your organizer sends you a hello with a couple of things to get you started." : "Each round we pair you with a Circle-mate and send a hello with a couple of things to get you started."}</p>
        </Card>
        <Card tilt={-0.8} pin="tape" tape="honey" tapeAngle={-6} at={30} className="stack" style={{ width: 320, marginTop: 6 }}>
          <span className="step-badge" aria-hidden="true">03</span>
          <TicketIcon size={32} />
          <h3>Pick your own time</h3>
          <p>Then we step back. You two find a slot that suits you both. Not this round? Skip it or pause, no explanation owed.</p>
          <span className="pill"><Pause size={18} /> Pausing is always one tap.</span>
        </Card>
      </div>
    </div>
  );
}

function BrewACircle({ web }: { web: boolean }) {
  return (
    <div className="split stage-settle" style={{ maxWidth: 860, margin: "0 auto" }}>
      <div className="stack">
        <h2>{ui.cta.startCircle}</h2>
        <p>Three steps, two minutes, no meeting about the meeting.</p>
        <ol className="steps">
          {web ? (
            <>
              <li><span>Name your Circle and say who you are.</span></li>
              <li><span>Share the join link with your people.</span></li>
              <li><span>Run a round and send each hello.</span></li>
            </>
          ) : (
            <>
              <li><span>Add the Sip &amp; Connect bot to your channel.</span></li>
              <li><span>Type <strong>/sip setup</strong>.</span></li>
              <li><span>Ask people to type <strong>/sip join</strong>.</span></li>
            </>
          )}
        </ol>
        {web && <div><Button variant="stamp" href="/start">{ui.cta.startCircle}</Button></div>}
      </div>
      <EmptyState tilt={1.5} title={ui.empty.circle.title} body={ui.empty.circle.body} />
    </div>
  );
}

function WhatsACircle({ web }: { web: boolean }) {
  return (
    <div className="split stage-settle" style={{ maxWidth: 860, margin: "0 auto" }}>
      <div className="stack">
        <div>
          <h2>One channel, one Circle</h2>
          <Swash width={210} />
        </div>
        <p>{web ? "A Circle is a group with its own join link. Whoever joins is in the pool, and pairs only form inside it. Your history stays yours." : "A Circle is a Slack channel. Whoever opts in from it is in the pool, and pairs only form inside it. Your history stays yours."}</p>
      </div>
      <Ticket tilt={-1}>
        <h3>Maya&apos;s punch card</h3>
        <div style={{ marginTop: 14 }}><PunchCard done={5} punchNew /></div>
        <TearLine />
        <p className="small muted">Five coffees so far. Three to go.</p>
      </Ticket>
    </div>
  );
}

/** Top block plus one stage. The two learn buttons behave as tabs and pour their content into the stage in place. */
export function HeroStage({ web = false }: { web?: boolean }) {
  const [selected, setSelected] = useState<Tab | null>(null);
  const [shown, setShown] = useState<Tab | null>(null);
  const [pouring, setPouring] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function choose(id: Tab) {
    const next = selected === id ? null : id; // pressing the active tab again returns to the match card
    setSelected(next);
    if (timer.current) clearTimeout(timer.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPouring(false);
      setShown(next);
      return;
    }
    setPouring(true);
    timer.current = setTimeout(() => { setShown(next); setPouring(false); }, POUR_MS);
  }

  // Manual activation: arrows move focus, Enter or Space chooses.
  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const last = TABS.length - 1;
    const to = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to === null) return;
    e.preventDefault();
    tabRefs.current[to]?.focus();
  }

  return (
    <>
      <section className="hero-top container stack">
        <h1 className="hero-title pop" style={{ "--i": 0 } as React.CSSProperties}>You two should talk.</h1>
        <p className="pop" style={{ fontSize: 19, "--i": 1 } as React.CSSProperties}>
          {web ? "Sip & Connect pairs you with someone in your Circle, says the first hello, then gets out of the way. You pick the time." : "Sip & Connect pairs you with someone in your Slack channel, says the first hello, then gets out of the way. You pick the time."}
        </p>
        <div className="row pop" style={{ gap: 16, "--i": 2 } as React.CSSProperties}>
          <div className="tabs" role="tablist" aria-label="Learn more">
            {TABS.map((t, i) => (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[i] = el; }}
                id={`tab-${t.id}`}
                role="tab"
                type="button"
                aria-selected={selected === t.id}
                aria-controls="stage-panel"
                tabIndex={selected === t.id || (!selected && i === 0) ? 0 : -1}
                className={`btn ${t.id === "brew" ? "btn-stamp" : "btn-secondary"} tab`}
                onClick={() => choose(t.id)}
                onKeyDown={(e) => onKeyDown(e, i)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="container" style={{ width: "100%" }}><div className="perforated" aria-hidden="true" /></div>

      <section className="stage container">
        <CoffeeRing size={240} style={{ top: 10, right: 20 }} />
        <div
          id="stage-panel"
          role="tabpanel"
          className="stage-inner"
          aria-labelledby={selected ? `tab-${selected}` : undefined}
          aria-label={selected ? undefined : "A match, as it lands"}
          aria-busy={pouring}
        >
          {pouring ? (
            <Loader variant="pour" pace={0.3} />
          ) : shown === "brew" ? (
            <BrewACircle key="brew" web={web} />
          ) : shown === "how" ? (
            <HowItWorks key="how" web={web} />
          ) : shown === "circle" ? (
            <WhatsACircle key="circle" web={web} />
          ) : (
            <div className="stage-card" key="match">
              <MatchCard
                a="Maya Chen" b="Sam Ortiz" stampTone="pine"
                intro="“I run support by day and bake sourdough by night. Ask me about my starter, the bread one.”"
                from="Maya Chen, in #design-crit"
              />
            </div>
          )}
        </div>
      </section>
    </>
  );
}
