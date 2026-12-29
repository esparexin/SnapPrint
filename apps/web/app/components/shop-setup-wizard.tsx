'use client';

import React, { MutableRefObject } from 'react';
import { getWizardContainerStyle } from '../../src/shop-wizard-dirty-helpers';
import { StudioOnboardingProfile } from '../../src/studio-client';
import { SHOP_WIZARD_STEPS, useShopSetupState } from '../hooks/use-shop-setup-state';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { getNoticeBoxStyle } from './operator-portal-styles';
import { ShopActivatedCard } from './shop-activated-card';
import { ShopActivationStep } from './shop-activation-step';
import { ShopCapabilitiesStep } from './shop-capabilities-step';
import { ShopDetailsStep } from './shop-details-step';
import { ShopPaymentStep } from './shop-payment-step';
import { ShopSetupHeader } from './shop-setup-header';
import { ShopSetupStepper } from './shop-setup-stepper';

interface ShopSetupWizardProps {
  initialStudio?: StudioOnboardingProfile | { id: string };
  onStudioCreated?: (studio: StudioOnboardingProfile) => void;
  onComplete: (activatedStudio: StudioOnboardingProfile | null) => void;
  onCancel?: () => void;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
}

export function ShopSetupWizard({
  initialStudio,
  onStudioCreated,
  onComplete,
  onCancel,
  inShell = false,
  navGuardRef,
}: ShopSetupWizardProps) {
  const s = useShopSetupState({ initialStudio, onStudioCreated, navGuardRef });

  if (s.activatedResult) {
    return (
      <ShopActivatedCard
        publicUrl={s.activatedResult.publicUrl}
        onGoToDashboard={() => (s.markCompleted(), onComplete(s.studio))}
      />
    );
  }

  return (
    <div style={getWizardContainerStyle(inShell)}>
      <ShopSetupHeader onCancel={onCancel ? () => s.runGuarded(onCancel) : undefined} />
      <ShopSetupStepper currentStep={s.currentStep} steps={SHOP_WIZARD_STEPS} />
      {s.loadingStudio && !s.studio && (
        <p role="status" style={{ margin: '0.5rem 0', fontSize: '0.875rem', color: '#64748b' }}>
          Loading shop setup...
        </p>
      )}
      {s.loadError && !s.studio && (
        <div role="alert" style={getNoticeBoxStyle('error')}>
          {s.loadError}
        </div>
      )}
      {s.currentStep === 1 && (
        <ShopDetailsStep
          studioId={s.studio?.id}
          initialValues={{
            name: s.studio?.name,
            slug: s.studio?.slug,
            tagline: s.studio?.tagline,
            city: s.studio?.location?.city,
            phone: s.studio?.contactPhone,
          }}
          inShell={inShell}
          navGuardRef={s.activeGuardRef}
          onSuccess={(saved) => (s.markCreated(saved), s.setStudio(saved), s.setCurrentStep(2))}
          onCancel={onCancel ? () => s.runGuarded(onCancel) : undefined}
        />
      )}
      {s.currentStep === 2 && s.studio && (
        <ShopCapabilitiesStep
          studioId={s.studio.id}
          initialCapabilities={s.studio.capabilities}
          inShell={inShell}
          navGuardRef={s.activeGuardRef}
          onSuccess={(saved) => (s.setStudio(saved), s.setCurrentStep(3))}
          onBack={() => s.runGuarded(() => s.setCurrentStep(1))}
        />
      )}
      {s.currentStep === 3 && s.studio && (
        <ShopPaymentStep
          studioId={s.studio.id}
          initialPayment={s.studio.payment}
          initialSettings={s.studio.settings}
          inShell={inShell}
          navGuardRef={s.activeGuardRef}
          onSuccess={(saved) => (s.setStudio(saved), s.setCurrentStep(4))}
          onBack={() => s.runGuarded(() => s.setCurrentStep(2))}
        />
      )}
      {s.currentStep === 4 && s.studio && (
        <ShopActivationStep
          studio={s.studio}
          onActivated={(res) => s.setActivatedResult(res)}
          onBack={() => s.setCurrentStep(3)}
        />
      )}
    </div>
  );
}
