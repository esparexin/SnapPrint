'use client';

import { useEffect, useState } from 'react';
import { fetchStudio, updateStudioProfile } from '../../src/workspace-client';

export function useStudioOrderAcceptance(studioId?: string) {
  const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setToggleError(null);
    if (!studioId) {
      setIsAcceptingOrders(true);
      return;
    }
    fetchStudio(studioId)
      .then((res) => {
        if (mounted) {
          setIsAcceptingOrders(res.studio.settings?.isAcceptingOrders ?? true);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [studioId]);

  const toggleAcceptingOrders = async () => {
    if (!studioId || toggling) return;
    setToggling(true);
    setToggleError(null);
    try {
      const res = await updateStudioProfile(studioId, {
        isAcceptingOrders: !isAcceptingOrders,
      });
      setIsAcceptingOrders(res.studio.settings?.isAcceptingOrders ?? !isAcceptingOrders);
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : 'Failed to update order acceptance.');
    } finally {
      setToggling(false);
    }
  };

  return { isAcceptingOrders, toggling, toggleError, toggleAcceptingOrders };
}
