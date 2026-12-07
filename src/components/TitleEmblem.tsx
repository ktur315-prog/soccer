import React from 'react';

export const TitleEmblem: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    className="w-12 h-12 shrink-0"
    aria-hidden="true"
  >
    <polygon
      points="32,3 58,15 54,44 32,61 10,44 6,15"
      fill="#0d1b14"
      stroke="#d9f94e"
      strokeWidth="2.5"
    />
    <circle cx="32" cy="30" r="15" fill="#f4f7f5" stroke="#08120c" strokeWidth="2" />
    <polygon
      points="32,20 39,26 36,34 28,34 25,26"
      fill="#101814"
    />
    <path
      d="M32 15 L32 20 M39 26 L46 24 M36 34 L41 41 M28 34 L23 41 M25 26 L18 24"
      stroke="#101814"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M17 48 Q32 54 47 48"
      fill="none"
      stroke="#d9f94e"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);

export const FootIcon: React.FC<{ side: 'left' | 'right'; className?: string }> = ({
  side,
  className = 'w-6 h-6',
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    style={side === 'left' ? { transform: 'scaleX(-1)' } : undefined}
    aria-hidden="true"
  >
    <path
      d="M6 4v8.5c0 1.4-.9 2.6-2.2 3.3C2.7 16.4 2 17.5 2 18.8 2 20.1 3 21 4.4 21h13.8c1.5 0 2.8-1.1 2.8-2.5 0-1.1-.7-2-1.8-2.4l-4.7-1.6c-1.5-.5-2.5-1.9-2.5-3.5V4H6z"
      fill="currentColor"
    />
  </svg>
);
