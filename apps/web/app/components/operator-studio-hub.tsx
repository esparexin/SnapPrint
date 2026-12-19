'use client';

import React, { useEffect, useRef } from 'react';
import { Permission } from '@snapprint/contracts';
import { getVisiblePortalTabs, SHOP_MENU_TABS } from '../../src/portal-navigation';
import { OperatorView } from './operator-portal-header';
import { WorkspaceKpiBar } from './workspace-kpi-bar';

export { SHOP_MENU_TABS };

interface OperatorStudioHubProps {
  studioId?: string;
  activeView: OperatorView;
  can?: (permission: Permission) => boolean;
  onNavigate: (view: OperatorView) => void;
}

export function OperatorStudioHub({
  studioId,
  activeView,
  can,
  onNavigate,
}: OperatorStudioHubProps) {
  const visibleTabs = getVisiblePortalTabs(can);
  const tabRefs = useRef<Partial<Record<OperatorView, HTMLButtonElement | null>>>({});
  const menuNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const activeEl = tabRefs.current[activeView];
    const nav = menuNavRef.current;
    if (activeEl && nav) {
      const navRect = nav.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      if (elRect.left < navRect.left) {
        nav.scrollLeft += elRect.left - navRect.left - 12;
      } else if (elRect.right > navRect.right) {
        nav.scrollLeft += elRect.right - navRect.right + 12;
      }
    }
  }, [activeView]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const lastIdx = visibleTabs.length - 1;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = idx === lastIdx ? 0 : idx + 1;
    else if (e.key === 'ArrowLeft') nextIdx = idx === 0 ? lastIdx : idx - 1;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = lastIdx;
    if (nextIdx === null) return;
    e.preventDefault();
    const targetTab = visibleTabs[nextIdx];
    onNavigate(targetTab.id);
    tabRefs.current[targetTab.id]?.focus();
  };

  return (
    <>
      {studioId && (
        <WorkspaceKpiBar
          studioId={studioId}
          className={activeView === 'orders' ? undefined : 'portal-kpi-desktop-only'}
        />
      )}

      <nav ref={menuNavRef} aria-label="Shop Portal Menu" className="portal-menu-nav">
        <div role="tablist" aria-label="Shop Sections" className="portal-tablist">
          {visibleTabs.map((tab, idx) => {
            const isSelected = activeView === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`portal-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => onNavigate(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className="portal-tab"
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
