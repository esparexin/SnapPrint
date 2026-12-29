import React from 'react';
import { SCENARIO_VISUALS } from '../../src/error-illustration-specs';
import type { ErrorIllustrationKind } from '../../src/error-presentation';

export function ErrorPrinterIllustration({ kind }: { kind: ErrorIllustrationKind }) {
  const v = SCENARIO_VISUALS[kind];
  return (
    <svg
      width="176"
      height="116"
      viewBox="0 0 176 116"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="sp-error-svg"
    >
      <ellipse cx="88" cy="106" rx="54" ry="5" fill="#e2e8f0" />
      <rect
        x="48"
        y="18"
        width="80"
        height="24"
        rx="4"
        fill="#f8fafc"
        stroke="#94a3b8"
        strokeWidth="2"
      />
      <rect
        x="30"
        y="40"
        width="116"
        height="42"
        rx="10"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="2.2"
      />
      <rect x="40" y="49" width="96" height="8" rx="4" fill="#f1f5f9" />
      <circle cx="128" cy="64" r="4" fill={v.accent} />
      <circle cx="116" cy="64" r="2.5" fill="#cbd5e1" />
      <rect
        x="46"
        y="70"
        width="84"
        height="28"
        rx="4"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="2"
      />
      {v.trayType === 'empty' && (
        <>
          <rect
            x="58"
            y="10"
            width="60"
            height="24"
            rx="3"
            fill="#ffffff"
            stroke="#0284c7"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
          <line
            x1="66"
            y1="82"
            x2="110"
            y2="82"
            stroke="#cbd5e1"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {v.trayType === 'jam' && (
        <>
          <path
            d="M58 70 L66 94 L82 88 L96 96 L112 87 L118 70"
            fill="#fef3c7"
            stroke="#d97706"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M70 79 H104 M72 85 H96"
            stroke="#b45309"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
      {v.trayType === 'lines' && (
        <path d="M58 80 H118 M58 87 H98" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
      )}
      {v.trayType === 'maintenance' && (
        <>
          <rect
            x="58"
            y="77"
            width="60"
            height="14"
            rx="2"
            fill="#fee2e2"
            stroke="#f87171"
            strokeWidth="1.5"
          />
          <line
            x1="65"
            y1="84"
            x2="111"
            y2="84"
            stroke="#b91c1c"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      <circle cx="138" cy="30" r="14" fill={v.badgeBg} stroke={v.badgeBorder} strokeWidth="2" />
      <path
        d={v.badgeMark}
        stroke={v.badgeStroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
