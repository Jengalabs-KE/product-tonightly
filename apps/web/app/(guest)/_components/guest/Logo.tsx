/** The Plansy wordmark (brand/v2/logo/plansy-wordmark.svg), drawn inline. Colours come from CSS. */
export function Logo({ height = 24, tone = "colour" }: { height?: number; tone?: "colour" | "white" }) {
  const w = (height * 364.9) / 138;
  return (
    <svg
      viewBox="-12 2 364.9 138"
      width={w}
      height={height}
      role="img"
      aria-label="Plansy"
      className={tone === "white" ? "pg-logo pg-logo--white" : "pg-logo"}
    >
      <path
        className="pg-logo-mark"
        fillRule="evenodd"
        transform="translate(-24.375,30.625) scale(0.9375)"
        d="M26,42 A32,32 0 1 1 44.6,71.1 L35.4,94.2 Q32,101.2 28,97.8 Q26,95.8 26,91 Z M58,27 A15,15 0 1 0 58.01,27 Z"
      />
      <g className="pg-logo-ink" fill="none" strokeWidth="14">
        <path d="M76.00,14 V100" />
        <circle cx="121.00" cy="70" r="23.0" />
        <path d="M144.00,40 V100" />
        <path d="M166.00,40 V100" />
        <path d="M166.00,100 V70 A23.0,23.0 0 0 1 212.00,70 V100" />
        <path strokeWidth="12.88" d="M265.24,53.81 A16.5,11.78 0 1 0 249.94,70.00 A16.5,11.78 0 1 1 234.64,86.19" />
        <path d="M287.88,40 V70 A23.0,23.0 0 0 0 333.88,70" />
        <path d="M333.88,40 V106.0 A15,15 0 0 1 318.88,121.0 H289.88" />
      </g>
    </svg>
  );
}
