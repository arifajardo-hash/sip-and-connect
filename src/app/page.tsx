import { Doodles } from "@/components/Doodles";
import { HeroStage } from "@/components/HeroStage";
import { Logo } from "@/components/Logo";
import { slackEnabled } from "@/lib/mode";

// Reads env at request time, so this page is rendered on demand, not at build.
export const dynamic = "force-dynamic";

export default function Home() {
  const web = !slackEnabled();
  return (
    <div className="landing">
      <Doodles />
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main><HeroStage web={web} /></main>
      <footer className="site-footer"><div className="container"><span className="pill">{web ? "Hand-poured." : "Hand-poured in Slack."}</span></div></footer>
    </div>
  );
}
