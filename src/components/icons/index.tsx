import type { SVGProps } from "react";

/* Hand-inked line icons: 24px box, 2px stroke, round caps, slightly wobbly paths. currentColor. */
function Icon({ children, size = 24, ...rest }: { children: React.ReactNode; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}
type P = { size?: number } & SVGProps<SVGSVGElement>;

const MUG = "M5.2 9.6c-.1 3.9.4 8.6 3.4 9.7 1.6.5 3.1.5 4.6 0 3-1.1 3.5-5.8 3.3-9.7-4-.5-7.3-.4-11.3 0z";

export const Cup = (p: P) => (
  <Icon {...p}><path d={MUG} /><path d="M16.6 10.8c2.6-.5 3.7 1.4 2.9 3.2-.5 1.1-1.6 1.7-3.2 1.9" /><path d="M9.4 3.4c-1 1 .9 1.8 0 3M13 3.2c-1 1 .9 1.9 0 3" /></Icon>
);
export const Pair = (p: P) => (
  <Icon {...p}><path d="M2.8 9.2c0 3.6.5 7.6 3.2 8.6 1.3.4 2.5.4 3.7 0 2.5-1 3-5 2.9-8.6-3.2-.4-6.2-.4-9.8 0z" /><path d="M11 6.6c3.3-.4 6.4-.3 9.9.1.1 3.6-.5 7.6-3.1 8.6-1.2.4-2.4.4-3.6 0" /></Icon>
);
export const Ticket = (p: P) => (
  <Icon {...p}><path d="M3.3 7.2c0-.8.6-1.4 1.4-1.4h14.6c.8 0 1.4.6 1.4 1.4v2.4a2.4 2.4 0 0 0 0 4.8v2.4c0 .8-.6 1.4-1.4 1.4H4.7c-.8 0-1.4-.6-1.4-1.4v-2.4a2.4 2.4 0 0 0 0-4.8V7.2z" /><path d="M14.2 7.4v1M14.2 11.5v1M14.2 15.6v1" /></Icon>
);
export const Skip = (p: P) => (
  <Icon {...p}><path d="M3.6 11c0 3.4.5 7.4 3 8.3 1.2.4 2.2.4 3.4 0 2.4-.9 2.9-4.9 2.8-8.3-3-.4-6-.4-9.2 0z" /><path d="M14.6 9.4c1.5-3.1 4.6-3.4 6.2-.6" /><path d="M18.8 8.4l2.2.4.2-2.1" /></Icon>
);
export const Pause = (p: P) => (
  <Icon {...p}><path d={MUG} /><path d="M16.6 10.8c2.6-.5 3.7 1.4 2.9 3.2-.5 1.1-1.6 1.7-3.2 1.9" /><path d="M9.2 12.4v3.4M12.4 12.2v3.4" /></Icon>
);
export const Pin = (p: P) => (
  <Icon {...p}><path d="M14.6 3.6l5.8 5.8-2.4.5-3.1 3.2.2 3.1-1.6 1.5-3.5-3.6-5 5.1" /><path d="M9.4 11.4l-1.2-1.3 1.6-1.6 3.1.3 3.2-3.2" /></Icon>
);
export const Bean = (p: P) => (
  <Icon {...p}><path d="M12 3.4c4.1.1 7 3.7 6.6 8-.4 5.1-4.3 9.4-7.6 9.1C7 20.2 4.9 15.9 5.4 11.4c.4-4.4 3.2-7.9 6.6-8z" /><path d="M11.6 4.2c-2.6 3 2.4 5.8 0 8.6s2.2 5 .4 7.6" /></Icon>
);
export const Connected = (p: P) => (
  <Icon {...p}>
    <g transform="rotate(-14 7.5 14)"><path d="M3.4 10.6c0 3 .4 6.2 2.6 7 1 .4 1.9.4 2.9 0 2.2-.8 2.5-4 2.4-7-2.6-.4-5.3-.3-7.9 0z" /></g>
    <g transform="rotate(14 16.5 14)"><path d="M12.8 10.6c0 3 .4 6.2 2.6 7 1 .4 1.9.4 2.9 0 2.2-.8 2.5-4 2.4-7-2.6-.4-5.3-.3-7.9 0z" /></g>
    <path d="M12 3.6v2.2M8.4 4.8l1 1.6M15.6 4.8l-1 1.6" />
  </Icon>
);
