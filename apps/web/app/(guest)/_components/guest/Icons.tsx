/** Small inline icons for the guest page (no icon font to load). Decorative: always aria-hidden. */
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const CheckIcon = ({ size = 28 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const LinkOffIcon = () => (
  <svg {...base} width={28} height={28} strokeWidth={1.8}><path d="M9.5 14.5l-1 1a3.5 3.5 0 01-5-5l2-2M14.5 9.5l1-1a3.5 3.5 0 015 5l-2 2M4 4l16 16" /></svg>
);
export const PhoneIcon = () => (
  <svg {...base} width={22} height={22} strokeWidth={1.8}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
);
export const CloseIcon = () => (
  <svg {...base} width={18} height={18}><path d="M6 6l12 12M18 6L6 18" /></svg>
);
