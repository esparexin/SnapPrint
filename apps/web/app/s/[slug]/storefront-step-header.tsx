'use client';

import React from 'react';
import type { DerivedStageStep, StorefrontStage } from './storefront-workflow-state';

interface StorefrontStepHeaderProps {
  currentStage: StorefrontStage;
  stages: readonly DerivedStageStep[];
  backStage: StorefrontStage | null;
  onBack: () => void;
}

export function StorefrontStepHeader({
  currentStage,
  stages,
  backStage,
  onBack,
}: StorefrontStepHeaderProps) {
  const stepIndex = Math.max(1, stages.findIndex((step) => step.id === currentStage) + 1);
  const currentLabel = stages.find((step) => step.id === currentStage)?.label;
  const stepText = currentLabel
    ? `Step ${stepIndex} of ${stages.length} · ${currentLabel}`
    : `Step ${stepIndex} of ${stages.length}`;

  return (
    <nav className="sf-stepper-nav" aria-label="Print workflow progress">
      <div className="sf-stepper-top">
        {backStage && (
          <button type="button" onClick={onBack} className="sf-back-btn">
            <span aria-hidden="true">←</span> Back
          </button>
        )}
        <span className="sf-stepper-kicker" aria-current="step">
          {stepText}
        </span>
      </div>
    </nav>
  );
}
