import { useId } from 'react';

interface GeminiLogoProps {
  size?: number;
  variant?: 'mark' | 'full';
  className?: string;
}

export function GeminiLogo({
  size = 28,
  variant = 'mark',
  className = '',
}: GeminiLogoProps) {
  const gradId = useId();
  const innerGradId = useId();
  const glowId = useId();

  const isLarge = variant === 'full' || size >= 56;
  const outerStroke = isLarge ? 3.2 : 4.2;
  const innerStroke = isLarge ? 2.1 : 2.8;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      role="img"
      aria-label="AXIOM AI logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00F0FF" />
          <stop offset="48%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient id={innerGradId} x1="14" y1="28" x2="86" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="55%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#06B6D4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient core glow (transparent edges, no background box) */}
      <circle cx="50" cy="50" r="22" fill={`url(#${glowId})`} />

      {/* Outer Hexagon Wireframe */}
      <polygon
        points="50,6 88,28 88,72 50,94 12,72 12,28"
        stroke={`url(#${gradId})`}
        strokeWidth={outerStroke}
        strokeLinejoin="round"
      />

      {/* Inner Sacred-Geometry Lattice */}
      <g
        stroke={`url(#${innerGradId})`}
        strokeWidth={innerStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Top horizontal chord */}
        <line x1="12" y1="28" x2="88" y2="28" />
        {/* Center vertical & diagonal axes */}
        <line x1="50" y1="6" x2="50" y2="94" />
        <line x1="12" y1="28" x2="88" y2="72" />
        <line x1="88" y1="28" x2="12" y2="72" />

        {/* Tall crystal facets from top & bottom */}
        <line x1="50" y1="6" x2="12" y2="72" />
        <line x1="50" y1="6" x2="88" y2="72" />
        <line x1="12" y1="28" x2="50" y2="94" />
        <line x1="88" y1="28" x2="50" y2="94" />

        {/* Inner central triangle & lower chevron */}
        <polyline points="12,72 50,28 88,72" />
        <polyline points="12,72 50,61 88,72" />
      </g>

      {/* Luminous Center Core Node */}
      <circle cx="50" cy="50" r={isLarge ? 5.2 : 6.2} fill="#22D3EE" />
      <circle cx="50" cy="50" r={isLarge ? 2.4 : 3} fill="#ECFEFF" />
    </svg>
  );
}
