import { useId } from 'react';

/** Theme "Wuhou Shrine" (idea G) ornaments. All drawn in code: no photos, no external images. */

/** Red seal stamp: 蓉 (Chengdu) by default; the dashboard uses 洪 (theme H). Decorative only. */
export function Seal({ className = '', char = '蓉' }: { className?: string; char?: '蓉' | '洪' }) {
  return (
    <span className={`seal ${className}`} aria-hidden>
      {char}
    </span>
  );
}

/** Small "武侯祠 · เฉิงตู" tag. Decorative only. */
export function ShrineTag({ className = '' }: { className?: string }) {
  return (
    <span className={className} aria-hidden>
      <span className="zh-tag">武侯祠</span> · เฉิงตู
    </span>
  );
}

/** Gold 回纹 key-fret band, 8px high. */
export function Fret() {
  return <span className="fret" aria-hidden />;
}

/**
 * Sunset shrine scene (cypress silhouettes, hall roof, sun). A few dozen paths, no animation.
 * `align` picks which part survives cropping when the box is wider/narrower than 400×140.
 */
export function Scene({ className = '', align = 'xMidYMid' }: { className?: string; align?: 'xMidYMid' | 'xMidYMax' | 'xMaxYMax' }) {
  const id = useId().replace(/:/g, '');
  const sky = `sky${id}`;
  const glow = `glow${id}`;
  return (
    <div className={`scene ${className}`} aria-hidden>
      <svg viewBox="0 0 400 140" preserveAspectRatio={`${align} slice`} focusable="false">
        <defs>
          <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4A0C0E" />
            <stop offset="0.55" stopColor="#B8381F" />
            <stop offset="1" stopColor="#F4B866" />
          </linearGradient>
          <radialGradient id={glow}>
            <stop offset="0" stopColor="#FFE9A8" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="140" fill={`url(#${sky})`} />
        <circle cx="300" cy="74" r="74" fill={`url(#${glow})`} />
        <circle cx="300" cy="72" r="22" fill="#FFE9A8" />
        <path d="M0 108 Q60 82 120 100 T240 98 T400 94 V140 H0Z" fill="#6A1713" opacity=".7" />
        <g fill="#14281D">
          <path d="M36 132 C23 100 27 62 36 26 C45 62 49 100 36 132Z" />
          <path d="M62 132 C49 100 53 62 62 40 C71 62 75 100 62 132Z" />
          <path d="M88 132 C75 100 79 62 88 52 C97 62 101 100 88 132Z" />
          <path d="M376 132 C363 100 367 62 376 34 C385 62 389 100 376 132Z" />
          <path d="M354 132 C341 100 345 62 354 52 C363 62 367 100 354 132Z" />
        </g>
        <rect x="228" y="122" width="144" height="10" fill="#2A0808" />
        <rect x="268" y="130" width="64" height="8" fill="#3A0A0A" />
        <rect x="246" y="96" width="108" height="26" fill="#7A1414" />
        <g fill="#C9A24B">
          <rect x="254" y="96" width="4" height="26" />
          <rect x="276" y="96" width="4" height="26" />
          <rect x="320" y="96" width="4" height="26" />
          <rect x="342" y="96" width="4" height="26" />
        </g>
        <rect x="291" y="104" width="18" height="18" fill="#2A0808" />
        <path d="M224 98 Q262 98 272 80 L328 80 Q338 98 376 98 L370 105 H230Z" fill="#2A0808" stroke="#E0BE6A" strokeWidth="1.5" />
        <path d="M246 80 Q272 80 280 62 L320 62 Q328 80 354 80Z" fill="#2A0808" stroke="#E0BE6A" strokeWidth="1.5" />
        <rect x="293" y="53" width="14" height="9" fill="#E0BE6A" />
        <path d="M300 42 l6 11 h-12Z" fill="#E0BE6A" />
        <path d="M0 130 Q100 120 200 128 T400 126 V140 H0Z" fill="#1E0606" />
        <path d="M120 38 q4 -5 8 0 q4 -5 8 0 M150 28 q3 -4 6 0 q3 -4 6 0" stroke="#2A0808" strokeWidth="1.5" fill="none" />
      </svg>
    </div>
  );
}
