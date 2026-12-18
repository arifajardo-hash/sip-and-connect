import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk, Newsreader } from "next/font/google";
import { SiteLoader } from "@/components/SiteLoader";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-bricolage", display: "swap" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-hanken", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], style: ["italic"], weight: ["400"], variable: "--font-newsreader", display: "swap" });

export const metadata: Metadata = {
  title: "Sip & Connect",
  description: "Random coffee chats for your Slack Circle. Pull up a chair.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-loading="" className={`${bricolage.variable} ${hanken.variable} ${newsreader.variable}`}>
      <head>
        {/* Without JS the loader can't lift, so hide it and let animations run. */}
        <noscript><style>{`.site-loader{display:none!important}html[data-loading] *{animation-play-state:running!important}`}</style></noscript>
      </head>
      <body>
        <SiteLoader />
        {/* Ink-bleed edge for rubber stamps */}
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
          <filter id="ink-rough"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" /></filter>
        </svg>
        {children}
      </body>
    </html>
  );
}
