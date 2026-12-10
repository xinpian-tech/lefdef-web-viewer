// SPDX-License-Identifier: MIT

import React from 'react';
import { cn } from '@/lib/utils';

export interface AppIconProps {
  size?: 16 | 24 | 32 | 64 | number;
  className?: string;
}

/**
 * OS X Yosemite Round Graphical Desktop Application Badge.
 * Uses a circular brushed aluminum ring with an Aqua silicon reticle,
 * simplified detail at small pixel sizes, pure #000000 alpha drop shadow,
 * and subtle inner rim glow (never an iOS rounded-square squircle).
 */
export const AppIcon: React.FC<AppIconProps> = ({ size = 64, className }) => {
  const isMini = size <= 20;
  const isMedium = size > 20 && size <= 36;
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn('shrink-0', className)}
      style={{
        filter: 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.32))',
      }}
    >
      <defs>
        <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDFDFD" />
          <stop offset="52%" stopColor="#D7D9DE" />
          <stop offset="100%" stopColor="#A9AEB8" />
        </linearGradient>
        <linearGradient id={`${uid}-disc`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4CA2FF" />
          <stop offset="58%" stopColor="#0C67F2" />
          <stop offset="100%" stopColor="#063FA3" />
        </linearGradient>
        <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>

      {/* Circular outer bezel */}
      <circle
        cx="32"
        cy="32"
        r="30"
        fill={`url(#${uid}-rim)`}
        stroke="rgba(0,0,0,0.28)"
        strokeWidth="1"
      />

      {/* Inner Aqua silicon wafer core */}
      <circle
        cx="32"
        cy="32"
        r="25"
        fill={`url(#${uid}-disc)`}
        stroke="rgba(255,255,255,0.42)"
        strokeWidth="0.9"
      />

      {/* Top overhead lighting specular highlight */}
      <ellipse cx="32" cy="19" rx="16" ry="8" fill={`url(#${uid}-sheen)`} />

      {/* Pixel-grid simplified metallization geometry */}
      {isMini ? (
        <g stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" fill="none">
          <path d="M21 24h22" />
          <path d="M21 32h14v9h8" />
          <rect x="27" y="21" width="10" height="10" rx="1.5" fill="#FFD166" stroke="none" />
        </g>
      ) : isMedium ? (
        <g>
          <rect
            x="20"
            y="20"
            width="24"
            height="24"
            rx="2"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.5"
          />
          <path
            d="M14 26h14M14 38h10v-12h18M38 14v36"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="26" y="24" width="12" height="10" rx="1" fill="#FFD166" />
        </g>
      ) : (
        <g>
          {/* Precision reticle grid */}
          <rect
            x="17"
            y="17"
            width="30"
            height="30"
            rx="2.5"
            fill="rgba(255,255,255,0.12)"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="1.2"
          />
          {/* Horizontal M1 / M3 metallization buses */}
          <rect x="13" y="21.5" width="38" height="3" rx="1" fill="rgba(255,255,255,0.92)" />
          <rect x="13" y="39.5" width="38" height="3" rx="1" fill="rgba(255,255,255,0.92)" />
          {/* Vertical M2 trunks */}
          <rect x="21.5" y="13" width="3" height="38" rx="1" fill="#A5E8FF" />
          <rect x="39.5" y="13" width="3" height="38" rx="1" fill="#A5E8FF" />
          {/* Highlighted standard cell & pin macros */}
          <rect
            x="27"
            y="27"
            width="10"
            height="10"
            rx="1.2"
            fill="#FFD166"
            stroke="rgba(0,0,0,0.28)"
            strokeWidth="0.7"
          />
          {/* Via pillars */}
          <circle cx="23" cy="23" r="2.2" fill="#FFFFFF" />
          <circle cx="41" cy="41" r="2.2" fill="#FFFFFF" />
          <circle cx="41" cy="23" r="2.2" fill="#FFD166" />
          <circle cx="23" cy="41" r="2.2" fill="#FFD166" />
        </g>
      )}
    </svg>
  );
};
