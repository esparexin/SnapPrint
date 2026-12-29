import React from 'react';
import type { ErrorIllustrationKind } from '../../src/error-presentation';

interface ErrorIllustrationProps {
  kind: ErrorIllustrationKind;
}

function PrinterChassis({ accent, children }: { accent: string; children: React.ReactNode }) {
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
      <circle cx="128" cy="64" r="4" fill={accent} />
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
      {children}
    </svg>
  );
}

export function ErrorPrinterIllustration({ kind }: ErrorIllustrationProps) {
  if (kind === 'missing-paper') {
    return (
      <PrinterChassis accent="#0284c7">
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
          y1="80"
          x2="110"
          y2="80"
          stroke="#cbd5e1"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="136" cy="30" r="14" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <circle cx="134" cy="28" r="5" stroke="#0369a1" strokeWidth="2" />
        <line
          x1="138"
          y1="32"
          x2="142"
          y2="36"
          stroke="#0369a1"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </PrinterChassis>
    );
  }

  if (kind === 'paper-jam') {
    return (
      <PrinterChassis accent="#d97706">
        <path
          d="M58 70 L66 94 L82 88 L96 96 L112 87 L118 70"
          fill="#fef3c7"
          stroke="#d97706"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M70 79 H104 M72 85 H96" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="138" cy="30" r="14" fill="#fffbeb" stroke="#d97706" strokeWidth="2" />
        <line
          x1="138"
          y1="23"
          x2="138"
          y2="31"
          stroke="#b45309"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="138" cy="36" r="1.5" fill="#b45309" />
      </PrinterChassis>
    );
  }

  if (kind === 'restricted-access') {
    return (
      <PrinterChassis accent="#d97706">
        <line
          x1="58"
          y1="80"
          x2="118"
          y2="80"
          stroke="#94a3b8"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="58"
          y1="87"
          x2="98"
          y2="87"
          stroke="#cbd5e1"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="136" cy="30" r="15" fill="#fef3c7" stroke="#d97706" strokeWidth="2" />
        <rect
          x="129"
          y="29"
          width="14"
          height="10"
          rx="2.5"
          fill="#ffffff"
          stroke="#92400e"
          strokeWidth="2"
        />
        <path
          d="M132 29 V25.5 A4 4 0 0 1 140 25.5 V29"
          stroke="#92400e"
          strokeWidth="2"
          fill="none"
        />
      </PrinterChassis>
    );
  }

  if (kind === 'connection-failure') {
    return (
      <PrinterChassis accent="#0284c7">
        <line
          x1="58"
          y1="80"
          x2="118"
          y2="80"
          stroke="#cbd5e1"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="138" cy="30" r="15" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <path d="M129 35 L147 25" stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M132 26 H144 M134 34 H142"
          stroke="#0369a1"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </PrinterChassis>
    );
  }

  return (
    <PrinterChassis accent="#dc2626">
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
      <circle cx="138" cy="30" r="15" fill="#fee2e2" stroke="#dc2626" strokeWidth="2" />
      <path
        d="M133 35 L143 25 M133 25 L143 35"
        stroke="#b91c1c"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </PrinterChassis>
  );
}
