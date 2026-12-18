import type { Metadata } from "next";
import { Card } from "@/components/Card";
import { CoffeeRing } from "@/components/CoffeeRing";
import { CountUp } from "@/components/CountUp";
import { EmptyState } from "@/components/EmptyState";
import { Loader } from "@/components/Loader";
import { Logo } from "@/components/Logo";
import { MatchCard } from "@/components/MatchCard";
import { StateStamp } from "@/components/Stamp";
import { Ticket, TearLine } from "@/components/Ticket";
import { ui } from "@/lib/copy";
import { InlineSipDemo, ProgressDemo, PunchDemo, RunRoundDemo, ToastDemo } from "./BrandDemos";

export const metadata: Metadata = { title: "Brand kit · Sip & Connect", robots: { index: false } };

export default function Brand() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container stack" style={{ paddingBottom: 64 }}>
        <h1>Brand kit</h1>
        <p className="muted">A working reference for the motifs, loaders and motion. Not linked from the site.</p>

        <section className="section stack">
          <h2>Loaders</h2>
          <div className="scatter" style={{ alignItems: "flex-end" }}>
            <Card pin="tape" tilt={-1}><Loader variant="pour" /><p className="small muted" style={{ marginTop: 8 }}>Pour across the distance. Page and async waits.</p></Card>
            <Card pin="tape" tape="mist" tilt={1}><Loader variant="shuffle" /><p className="small muted" style={{ marginTop: 8 }}>Round shuffle. Shown while a round is made.</p></Card>
            <Card pin="pin" tilt={-0.5} className="stack"><InlineSipDemo /><p className="small muted">Inline sip. Button and field waits.</p></Card>
          </div>
        </section>

        <section className="section stack">
          <h2>Stamps</h2>
          <div className="row" style={{ gap: 28 }}>
            <StateStamp state="brewing" /><StateStamp state="matched" /><StateStamp state="met" /><StateStamp state="paused" />
          </div>
        </section>

        <section className="section stack">
          <h2>Tape and pins, varied</h2>
          <div className="scatter">
            <Card pin="tape" tape="honey" tapeAngle={-5} at={30} tilt={-1.5} style={{ width: 220 }}><p>Honey tape</p></Card>
            <Card pin="tape" tape="poppy" tapeAngle={4} at={65} tilt={1} style={{ width: 260, marginTop: 14 }}><p>Poppy tape, used sparingly</p></Card>
            <Card pin="tape" tape="mist" tapeAngle={-2} at={50} tilt={0.6} style={{ width: 200 }}><p>Mist tape</p></Card>
            <Card pin="pin" interactive tilt={-1} style={{ width: 240, marginTop: 10 }}><p>Interactive card: hover me. A little lift and a pin wiggle.</p></Card>
          </div>
        </section>

        <section className="section stack">
          <h2>Round moments</h2>
          <div className="split" style={{ alignItems: "start" }}>
            <div className="relative"><CoffeeRing size={220} style={{ top: -40, left: -40 }} /><MatchCard a="Priya Nair" b="Leo Park" intro="“Ask me about the terrible houseplant I keep alive out of spite.”" from="Priya Nair, in #ops" /></div>
            <Ticket tilt={1}>
              <h3>Next round</h3>
              <p className="small muted">Sample ticket for anything schedule-related.</p>
              <TearLine />
              <div className="row small"><span>Round 04</span></div>
            </Ticket>
          </div>
          <PunchDemo />
          <p className="small muted">The run-a-round flow: shuffle while it runs, MATCHED when it lands (fake 3.5s action).</p>
          <RunRoundDemo />
        </section>

        <section className="section stack">
          <h2>Progress, counts, toasts</h2>
          <ProgressDemo />
          <p className="small muted">Sample numbers, scroll-triggered count-up:</p>
          <div className="row" style={{ gap: 40 }}>
            <div><div className="hero-title"><CountUp to={128} /></div><p className="small">coffees (sample)</p></div>
            <div><div className="hero-title"><CountUp to={12} /></div><p className="small">rounds (sample)</p></div>
          </div>
          <ToastDemo />
        </section>

        <section className="section stack">
          <h2>Empty states</h2>
          <div className="scatter">
            <div style={{ width: 280 }}><EmptyState title={ui.empty.circle.title} body={ui.empty.circle.body} /></div>
            <div style={{ width: 300 }}><EmptyState tilt={1} title={ui.paused.title} body={ui.paused.body} /></div>
            <div style={{ width: 280 }}><EmptyState tilt={-0.6} title={ui.empty.wall.title} body={ui.empty.wall.body} /></div>
          </div>
        </section>
      </main>
    </>
  );
}
