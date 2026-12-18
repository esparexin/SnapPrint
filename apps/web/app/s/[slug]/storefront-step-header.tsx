'use client';

import React from 'react';
import type { DerivedStageStep, StorefrontStage } from './storefront-workflow-state';

interface StorefrontStepHeaderProps {
  currentStage: StorefrontStage;
  stages: readonly DerivedStageStep[];
  backStage: StorefrontStage | null;
  onSelectStage: (stage: StorefrontStage) => void;
  onBack: () => void;
}

export function StorefrontStepHeader({
  currentStage,
  stages,
  backStage,
  onSelectStage,
  onBack,
}: StorefrontStepHeaderProps) {
  return (
    <nav className="sf-stepper-nav" aria-label="Print workflow steps">
      <div className="sf-stepper-top">
        {backStage ? (
          <button type="button" onClick={onBack} className="sf-back-btn">
            <span aria-hidden="true">←</span> Back
          </button>
        ) : (
          <span className="sf-stepper-kicker">Step 1 of 4</span>
        )}
      </div>
      <ol className="sf-stage-list">
        {stages.map((step, index) => {
          const isCurrent = step.id === currentStage;
          const cls = [
            'sf-stage-pill',
            isCurrent ? 'sf-stage-pill--current' : '',
            step.completed ? 'sf-stage-pill--done' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li key={step.id} className="sf-stage-item">
              <button
                type="button"
                disabled={!step.enabled || isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelectStage(step.id)}
                className={cls}
              >
                <span className="sf-stage-num" aria-hidden="true">
                  {step.completed ? '✓' : index + 1}
                </span>
                <span className="sf-stage-label">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
