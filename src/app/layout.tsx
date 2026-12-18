import type { Metadata } from "next";
import { Fraunces, Hanken_Grotesk, Space_Mono } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], axes: ["SOFT", "opsz"], variable: "--font-fraunces", display: "swap" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-hanken", display: "swap" });
const spaceMono = Space_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-space-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Sip & Connect",
  description: "Random coffee chats for your Slack Circle. Pull up a chair.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${hanken.variable} ${spaceMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
