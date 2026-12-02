'use client';

import { useEffect, useRef, useState } from 'react';

/** Tracks expanded document cards and auto-expands newly uploaded documents. */
export function useExpandedDocs(assetIds: readonly string[]) {
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const key = assetIds.join('|');

  useEffect(() => {
    const newIds = assetIds.filter((id) => !seenRef.current.has(id));
    if (newIds.length > 0) {
      newIds.forEach((id) => seenRef.current.add(id));
      setExpandedIds([newIds[newIds.length - 1]]);
      return;
    }
    const valid = new Set(assetIds);
    setExpandedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [key]);

  const toggleExpand = (assetId: string) =>
    setExpandedIds((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId]
    );

  const resetExpanded = () => {
    seenRef.current.clear();
    setExpandedIds([]);
  };

  return { expandedIds, toggleExpand, resetExpanded };
}
