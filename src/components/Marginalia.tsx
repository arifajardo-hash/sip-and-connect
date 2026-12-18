/* Hand-drawn marginalia. Use sparingly: one swash, one steam curl. */
export function Swash({ width = 160 }: { width?: number }) {
  return (
    <svg className="swash" width={width} height="12" viewBox="0 0 160 12" fill="none" stroke="var(--honey)" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true" preserveAspectRatio="none">
      <path d="M2 8.2c22-4.6 48-5.8 74-3.4 26 2.2 52 2.4 82-.6" />
    </svg>
  );
}

export function SteamCurl() {
  return (
    <g className="steam" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M11 6.4c-1.8-1.5 1.6-2.8 0-5" />
    </g>
  );
}
