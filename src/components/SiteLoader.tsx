"use client";
import { useEffect, useRef, useState } from "react";
import { Loader } from "./Loader";

const MIN_MS = 2100; // long enough for the pour to land and the cups to clink

/**
 * Full-screen pour shown on every full page load. It is in the server HTML, so it paints before anything else.
 * Page animations are held (html[data-loading]) until it lifts, so the match reveal isn't missed behind it.
 * Reduced motion: no overlay at all.
 */
export function SiteLoader() {
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">("show");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      html.removeAttribute("data-loading");
      setPhase("gone");
      return;
    }
    // Restart the pour now that we're hydrated, so it always plays from the top.
    ref.current?.getAnimations({ subtree: true }).forEach((a) => { a.currentTime = 0; });
    const t0 = performance.now();
    let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>;
    const lift = () => {
      t1 = setTimeout(() => {
        html.removeAttribute("data-loading");
        setPhase("leaving");
        t2 = setTimeout(() => setPhase("gone"), 400);
      }, Math.max(0, MIN_MS - (performance.now() - t0)));
    };
    if (document.readyState === "complete") lift();
    else window.addEventListener("load", lift, { once: true });
    return () => { clearTimeout(t1); clearTimeout(t2); window.removeEventListener("load", lift); };
  }, []);

  if (phase === "gone") return null;
  return (
    <div ref={ref} className={`site-loader${phase === "leaving" ? " leaving" : ""}`}>
      <Loader variant="pour" pace={0.5} label="Pull up a chair." />
    </div>
  );
}
