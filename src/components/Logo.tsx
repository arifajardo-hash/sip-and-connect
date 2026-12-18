import { SteamCurl } from "./Marginalia";

/* Two overlapping mugs forming one connected shape, with one slow steam curl (the only ambient motion). */
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="Sip & Connect home">
      <svg width="36" height="29" viewBox="0 -5 36 29" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8.5c0 5 .6 11 4.8 12.3 1.8.5 3.5.5 5.3 0 4.2-1.3 4.8-7.3 4.6-12.3-4.7-.5-9.8-.5-14.7 0z" />
        <path d="M17 6.8c4.7-.5 9.8-.5 14.7 0 .2 5-.4 11-4.6 12.3-1.8.5-3.5.5-5.3 0" />
        <g transform="translate(-1 0)"><SteamCurl /></g>
      </svg>
      Sip &amp; Connect
    </a>
  );
}
