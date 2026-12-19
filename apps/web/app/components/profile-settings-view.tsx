'use client';

import React, { MutableRefObject, useEffect, useRef, useState } from 'react';
import { Studio, User, UserRole } from '@snapprint/contracts';
import { hasPermission } from '@snapprint/domain';
import {
  getNextProfileSectionIndex,
  getSegmentedBtnStyle,
  PROFILE_SETTINGS_SECTIONS,
  type ProfileSettingsSection,
  segmentedBarStyle,
  settingsHeaderStyle,
} from '../../src/profile-settings-styles';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { ShopProfileSection } from './shop-profile-section';
import { UserProfileSection } from './user-profile-section';

export type { ProfileSettingsSection };

export interface ProfileSettingsViewProps {
  studioId: string;
  studio: Studio;
  user?: User;
  operatorRole?: string;
  studioLoading?: boolean;
  studioError?: string | null;
  onRetryStudio?: () => void;
  initialSection?: ProfileSettingsSection;
  inShell?: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onClose: () => void;
  onUpdatedStudio: (updated: Studio) => void;
  onUserUpdated?: (updated: User) => void;
  onEmailChanged?: () => void;
}

export function ProfileSettingsView(props: ProfileSettingsViewProps) {
  const { studio, user, operatorRole, initialSection, inShell = true, navGuardRef } = props;
  const canManageStudio = !operatorRole || hasPermission(operatorRole as UserRole, 'manage_studio');
  const [section, setSection] = useState<ProfileSettingsSection>(
    initialSection ?? (canManageStudio ? 'shop' : 'account')
  );
  const tabRefs = useRef<Partial<Record<ProfileSettingsSection, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!initialSection && typeof window !== 'undefined') {
      if (new URLSearchParams(window.location.search).get('tab') === 'user_profile') {
        setSection('account');
      }
    }
  }, [initialSection]);

  const switchSection = (next: ProfileSettingsSection, focusTab = false) => {
    if (next === section) return;
    const apply = () => {
      setSection(next);
      if (focusTab) tabRefs.current[next]?.focus();
    };
    if (navGuardRef?.current) navGuardRef.current(apply);
    else apply();
  };

  const subtitle =
    section === 'shop'
      ? `${studio.name || 'Current Shop'}${studio.slug ? ` · /s/${studio.slug}` : ''}`
      : user?.email || studio.name || 'Operator Account';

  return (
    <div className="portal-section-card" style={{ padding: '20px' }}>
      <div style={settingsHeaderStyle}>
        <div>
          <h2 id="profile-settings-title" className="portal-section-title">
            Profile &amp; Settings
          </h2>
          <div style={{ fontSize: '0.8125rem', color: '#64748b', marginTop: '2px' }}>
            {subtitle}
          </div>
        </div>
        <div role="tablist" aria-label="Profile and Settings Sections" style={segmentedBarStyle}>
          {PROFILE_SETTINGS_SECTIONS.map((s, idx) => {
            const isSelected = section === s.id;
            return (
              <button
                key={s.id}
                ref={(el) => void (tabRefs.current[s.id] = el)}
                id={`profile-settings-tab-${s.id}`}
                type="button"
                role="tab"
                className="portal-chip-btn"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => switchSection(s.id)}
                onKeyDown={(e) => {
                  const next = getNextProfileSectionIndex(
                    e.key,
                    idx,
                    PROFILE_SETTINGS_SECTIONS.length
                  );
                  if (next !== null) {
                    e.preventDefault();
                    switchSection(PROFILE_SETTINGS_SECTIONS[next].id, true);
                  }
                }}
                style={getSegmentedBtnStyle(isSelected)}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" aria-labelledby={`profile-settings-tab-${section}`}>
        {section === 'shop' ? (
          <ShopProfileSection
            {...props}
            canManageStudio={canManageStudio}
            onUpdated={props.onUpdatedStudio}
            inShell={inShell}
            embedded
          />
        ) : user ? (
          <UserProfileSection
            user={user}
            allowAccountClosure={operatorRole !== 'platform_admin'}
            inShell={inShell}
            embedded
            navGuardRef={navGuardRef}
            onClose={props.onClose}
            onUserUpdated={(u) => props.onUserUpdated?.(u)}
            onEmailChanged={props.onEmailChanged}
          />
        ) : (
          <p role="status" style={{ margin: 0, fontSize: '0.875rem', color: '#64748b' }}>
            Account details are unavailable. Please refresh or sign in again.
          </p>
        )}
      </div>
    </div>
  );
}
