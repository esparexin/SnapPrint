'use client';

import { useEffect, useRef, useState } from 'react';
import { UserMembership } from '@snapprint/contracts';
import { fetchOperatorStudios } from '../../src/workspace-client';

export function extractTargetStudioIds(memberships?: UserMembership[]): string[] {
  if (!memberships || memberships.length === 0) return [];
  return Array.from(
    new Set(
      memberships
        .map((m) => m.studioId)
        .filter((id): id is string => Boolean(id && id !== 'platform_scope'))
    )
  );
}

export function useStudioNames(memberships?: UserMembership[]): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({});
  const attemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const seeded: Record<string, string> = {};
    for (const m of memberships ?? []) {
      if (m.studioId && m.studioId !== 'platform_scope' && m.studioName?.trim()) {
        seeded[m.studioId] = m.studioName.trim();
        attemptedRef.current.add(m.studioId);
      }
    }
    if (Object.keys(seeded).length > 0) {
      setNames((prev) => ({ ...seeded, ...prev }));
    }

    const studioIds = extractTargetStudioIds(memberships);
    const missingIds = studioIds.filter(
      (id) => !names[id] && !seeded[id] && !attemptedRef.current.has(id)
    );
    if (missingIds.length === 0) return;

    for (const id of missingIds) attemptedRef.current.add(id);

    let mounted = true;
    fetchOperatorStudios()
      .then((entries) => {
        if (!mounted) return;
        setNames((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            if (entry.studio?.id && entry.studio.name?.trim()) {
              next[entry.studio.id] = entry.studio.name.trim();
            }
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [memberships]);

  return names;
}
