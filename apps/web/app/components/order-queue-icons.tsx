import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

function Svg({
  size = 13,
  viewBox = '0 0 24 24',
  strokeWidth = '2',
  style,
  children,
}: {
  size?: number;
  viewBox?: string;
  strokeWidth?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    >
      {children}
    </svg>
  );
}

export function EyeIcon({ size = 13, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

export function EyeOffIcon({ size = 13, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="23" x2="23" y2="1" />
    </Svg>
  );
}

export function CheckIcon({ size = 13, style }: IconProps) {
  return (
    <Svg size={size} strokeWidth="2.5" style={style}>
      <polyline points="20 6 9 17 4 12" />
    </Svg>
  );
}

export function CancelIcon({ size = 12, style }: IconProps) {
  return (
    <Svg size={size} strokeWidth="2.5" style={style}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </Svg>
  );
}

export function RetryIcon({ size = 12, style }: IconProps) {
  return (
    <Svg size={size} strokeWidth="2.5" style={style}>
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
    </Svg>
  );
}

export function TrashIcon({ size = 12, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </Svg>
  );
}

export function LockIcon({ size = 11, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </Svg>
  );
}

export function MoreVerticalIcon({ size = 14, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <circle cx="12" cy="5" r="1.75" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1.75" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function ClockIcon({ size = 11, style }: IconProps) {
  return (
    <Svg size={size} style={style}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15 14" />
    </Svg>
  );
}
