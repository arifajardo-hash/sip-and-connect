import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { StartForm } from "./StartForm";

export const metadata: Metadata = { title: "Start a Circle · Sip & Connect" };
export const dynamic = "force-dynamic";

export default function Start() {
  return (
    <>
      <header className="site-header"><div className="container"><Logo /></div></header>
      <main className="container section stack" style={{ maxWidth: 560 }}>
        <h1>Start a Circle</h1>
        <p className="muted">Name it, tell us who you are, and you get a link to share. You run the rounds from your Circle page.</p>
        <StartForm />
      </main>
    </>
  );
}
