'use client';

import React, { memo, useCallback, useRef } from 'react';
import { SlideToPayProps } from './slide-to-pay-styles';
import { useReducedMotion } from './use-reduced-motion';
import { useSlideGesture } from './use-slide-gesture';

export type { SlideToPayProps };

export const SlideToPay = memo(function SlideToPay({
  amountFormatted,
  enableCounter = true,
  enableOnline = true,
  onSelectCash,
  onSelectOnline,
  loading = false,
  disabled = false,
  resetKey = 0,
}: SlideToPayProps) {
  const reducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const singleRef = useRef<HTMLDivElement>(null);

  const isDual = enableCounter && enableOnline;
  const isOnlineOnly = !enableCounter && enableOnline;

  const getEls = useCallback(
    () => ({
      handle: handleRef.current,
      left: leftRef.current,
      right: rightRef.current,
      single: singleRef.current,
    }),
    []
  );

  const gesture = useSlideGesture({
    enableCounter,
    enableOnline,
    loading,
    disabled,
    resetKey,
    reducedMotion,
    onSelectCash,
    onSelectOnline,
    getEls,
    trackRef,
  });

  const ariaLabel = isDual
    ? `Slide left for Cash or right for Online to pay ${amountFormatted}`
    : isOnlineOnly
      ? `Slide right to Pay Online ${amountFormatted}`
      : `Slide right to Pay ${amountFormatted} at Counter`;

  return (
    <div
      ref={trackRef}
      className={
        isDual
          ? 'sf-slide-track sf-slide-track--dual'
          : isOnlineOnly
            ? 'sf-slide-track sf-slide-track--online'
            : 'sf-slide-track'
      }
      role="region"
      aria-label="Payment Method Selector"
    >
      {loading ? (
        <div role="status" className="sf-slide-single-label">
          <span>Preparing your order… {amountFormatted}</span>
        </div>
      ) : isDual ? (
        <>
          <div className="sf-slide-fill-left" />
          <div className="sf-slide-fill-right" />
          <div ref={leftRef} className="sf-slide-lane-left">
            <div className="sf-slide-title-green">◄ CASH</div>
            <div className="sf-slide-amt-green">{amountFormatted}</div>
          </div>
          <div ref={rightRef} className="sf-slide-lane-right">
            <div className="sf-slide-title-blue">ONLINE ►</div>
            <div className="sf-slide-amt-blue">{amountFormatted}</div>
          </div>
        </>
      ) : isOnlineOnly ? (
        <div ref={singleRef} className="sf-slide-single-label">
          <span>Pay Online — Slide to Pay {amountFormatted}</span>
          <span aria-hidden="true">››</span>
        </div>
      ) : (
        <div ref={singleRef} className="sf-slide-single-label">
          <span>Slide to Pay {amountFormatted} (Pay at Counter)</span>
          <span aria-hidden="true">››</span>
        </div>
      )}
      <button
        ref={handleRef}
        type="button"
        role="slider"
        className="sf-slider-handle"
        tabIndex={disabled || loading ? -1 : 0}
        disabled={disabled || loading}
        aria-label={ariaLabel}
        aria-valuemin={isDual ? -100 : 0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext={amountFormatted}
        aria-busy={loading}
        {...gesture}
        style={{
          left: isDual ? 'calc(50% - 22px)' : '4px',
          cursor: disabled || loading ? 'not-allowed' : 'grab',
          opacity: disabled ? 0.55 : 1,
        }}
      >
        {loading ? '⟳' : isDual ? '↔' : '→'}
      </button>
    </div>
  );
});
