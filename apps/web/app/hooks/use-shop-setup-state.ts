'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchMyStudios, StudioOnboardingProfile } from '../../src/studio-client';
import type { NavGuardFn } from './use-unsaved-changes-guard';

export const SHOP_WIZARD_STEPS = [
  { num: 1, title: 'Shop Details' },
  { num: 2, title: 'Capabilities' },
  { num: 3, title: 'Payment Modes' },
  { num: 4, title: 'Activation' },
];

interface UseShopSetupStateOptions {
  initialStudio?: StudioOnboardingProfile | { id: string };
  onStudioCreated?: (studio: StudioOnboardingProfile) => void;
  navGuardRef?: React.MutableRefObject<NavGuardFn | null>;
}

export function useShopSetupState({
  initialStudio,
  onStudioCreated,
  navGuardRef,
}: UseShopSetupStateOptions) {
  const initialStudioId = initialStudio?.id;
  const hasFullInitialStudio = Boolean(initialStudio && 'name' in initialStudio);
  const [currentStep, setCurrentStep] = useState<number>(initialStudio ? 2 : 1);
  const [studio, setStudio] = useState<StudioOnboardingProfile | null>(
    hasFullInitialStudio ? (initialStudio as StudioOnboardingProfile) : null
  );
  const [loadingStudio, setLoadingStudio] = useState(
    Boolean(initialStudioId && !hasFullInitialStudio)
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activatedResult, setActivatedResult] = useState<{
    studioId: string;
    status: string;
    publicUrl: string;
  } | null>(null);

  const localGuardRef = useRef<NavGuardFn | null>(null);
  const createdStudioRef = useRef<StudioOnboardingProfile | null>(null);
  const completedRef = useRef(false);
  const onCreatedRef = useRef(onStudioCreated);
  onCreatedRef.current = onStudioCreated;
  const activeGuardRef = navGuardRef || localGuardRef;
  const runGuarded = (fn: () => void) =>
    activeGuardRef.current ? activeGuardRef.current(fn) : fn();

  useEffect(() => {
    return () => {
      if (!initialStudioId && createdStudioRef.current && !completedRef.current) {
        onCreatedRef.current?.(createdStudioRef.current);
      }
    };
  }, [initialStudioId]);

  useEffect(() => {
    if (!initialStudioId || hasFullInitialStudio) return;
    let mounted = true;
    setLoadingStudio(true);
    setLoadError(null);
    fetchMyStudios()
      .then((res) => {
        if (!mounted) return;
        const match = res.studios.find((s) => s.id === initialStudioId);
        if (match) setStudio(match);
        else setLoadError('Shop setup details could not be loaded for this account.');
      })
      .catch(() => mounted && setLoadError('Failed to load shop setup details.'))
      .finally(() => mounted && setLoadingStudio(false));
    return () => void (mounted = false);
  }, [initialStudioId, hasFullInitialStudio]);

  return {
    currentStep,
    setCurrentStep,
    studio,
    setStudio,
    loadingStudio,
    loadError,
    activatedResult,
    setActivatedResult,
    activeGuardRef,
    runGuarded,
    markCreated: (saved: StudioOnboardingProfile) => {
      if (!studio?.id) createdStudioRef.current = saved;
    },
    markCompleted: () => {
      completedRef.current = true;
    },
  };
}
