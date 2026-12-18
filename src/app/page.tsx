import { HeroStage } from "@/components/HeroStage";
import { Logo } from "@/components/Logo";

export default function Home() {
  return (
    <div className="landing">
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main><HeroStage /></main>
      <footer className="site-footer"><div className="container small muted">Hand-poured in Slack.</div></footer>
    </div>
  );
}
