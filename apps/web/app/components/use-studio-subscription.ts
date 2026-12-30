'use client';

import { useEffect, useState } from 'react';
import {
  StudioSubscriptionRecord,
  SubscriptionPlanDefinition,
  SubscriptionPlanId,
} from '@snapprint/contracts';
import {
  activateStudioTrial,
  createSubscriptionOrder,
  fetchStudioSubscription,
  fetchStudioSubscriptionPlans,
  loadRazorpayCheckoutScript,
  verifySubscriptionPayment,
} from '../../src/subscription-client';
import { resolveSubscriptionPlanLabel } from '@snapprint/domain';
import { useAutoDismiss } from '../hooks/use-auto-dismiss';

export interface UseStudioSubscriptionReturn {
  sub: StudioSubscriptionRecord | null;
  plans: SubscriptionPlanDefinition[];
  loading: boolean;
  loadingPlan: SubscriptionPlanId | null;
  activatingTrial: boolean;
  notice: { kind: 'success' | 'error'; text: string } | null;
  handleActivateTrial: () => Promise<void>;
  handleSelectPlan: (plan: SubscriptionPlanId) => Promise<void>;
}

export function useStudioSubscription(studioId: string): UseStudioSubscriptionReturn {
  const [sub, setSub] = useState<StudioSubscriptionRecord | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState<SubscriptionPlanId | null>(null);
  const [activatingTrial, setActivatingTrial] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useAutoDismiss(notice?.kind === 'success' ? notice : null, () => setNotice(null));

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([fetchStudioSubscription(studioId), fetchStudioSubscriptionPlans(studioId)])
      .then(([subRes, plansRes]) => {
        if (!mounted) return;
        setSub(subRes.subscription);
        setPlans(plansRes.plans);
      })
      .catch(() => {
        if (mounted) setNotice({ kind: 'error', text: 'Failed to load subscription details.' });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [studioId]);

  const handleActivateTrial = async () => {
    setActivatingTrial(true);
    setNotice(null);
    try {
      const res = await activateStudioTrial(studioId);
      setSub(res.subscription);
      const freePlan = plans.find((p) => p.id === res.subscription.plan);
      const grantedDays =
        freePlan?.durationDays ??
        Math.max(
          1,
          Math.round(
            (new Date(res.subscription.expiresAt).getTime() -
              new Date(res.subscription.startsAt).getTime()) /
              86_400_000
          )
        );
      setNotice({ kind: 'success', text: `Free Trial activated (${grantedDays} days granted).` });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Trial activation failed',
      });
    } finally {
      setActivatingTrial(false);
    }
  };

  const handleSelectPlan = async (plan: SubscriptionPlanId) => {
    setLoadingPlan(plan);
    setNotice(null);
    try {
      const orderRes = await createSubscriptionOrder(studioId, plan);
      await loadRazorpayCheckoutScript();
      if (typeof window !== 'undefined' && window.Razorpay) {
        const label = resolveSubscriptionPlanLabel(plan, plans);
        const rzp = new window.Razorpay({
          key: orderRes.keyId,
          amount: orderRes.amountMinor,
          currency: orderRes.currency,
          name: 'SnapPrint Cloud',
          description: `${label} Subscription (${orderRes.durationDays} Days)`,
          order_id: orderRes.gatewayOrderId,
          theme: { color: '#0284c7' },
          modal: { ondismiss: () => setLoadingPlan(null) },
          handler: async (resp) => {
            try {
              const verified = await verifySubscriptionPayment(studioId, {
                gatewayOrderId: resp.razorpay_order_id,
                gatewayPaymentId: resp.razorpay_payment_id,
                gatewaySignature: resp.razorpay_signature,
              });
              setSub(verified.subscription);
              setNotice({ kind: 'success', text: 'Subscription activated successfully.' });
            } catch (err) {
              setNotice({
                kind: 'error',
                text: err instanceof Error ? err.message : 'Verification failed',
              });
            } finally {
              setLoadingPlan(null);
            }
          },
        });
        rzp.open();
        return;
      }
      throw new Error('Payment gateway failed to initialize. Please check your connection.');
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to start payment.',
      });
      setLoadingPlan(null);
    }
  };

  return {
    sub,
    plans,
    loading,
    loadingPlan,
    activatingTrial,
    notice,
    handleActivateTrial,
    handleSelectPlan,
  };
}
