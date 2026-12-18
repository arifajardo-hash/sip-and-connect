/* Two overlapping circles: two cups, two people. */
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="Sip & Connect home">
      <svg width="34" height="22" viewBox="0 0 34 22" fill="none" aria-hidden="true">
        <circle cx="11" cy="11" r="9" stroke="var(--cortado)" strokeWidth="2.5" />
        <circle cx="23" cy="11" r="9" stroke="var(--roast)" strokeWidth="2.5" />
      </svg>
      Sip &amp; Connect
    </a>
  );
}
