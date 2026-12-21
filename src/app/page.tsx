import { Doodles } from "@/components/Doodles";
import { HeroStage } from "@/components/HeroStage";
import { Logo } from "@/components/Logo";

export default function Home() {
  return (
    <div className="landing">
      <Doodles />
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main><HeroStage /></main>
      <footer className="site-footer"><div className="container"><span className="pill">Hand-poured in Slack.</span></div></footer>
    </div>
  );
}
