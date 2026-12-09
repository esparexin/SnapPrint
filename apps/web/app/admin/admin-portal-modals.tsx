'use client';

import React from 'react';
import { PlatformStudioItem, User } from '@snapprint/contracts';
import { UserProfileModal } from '../components/user-profile-modal';
import { AdminCreateUserModal } from './admin-create-user-modal';
import { AdminStatusModal } from './admin-status-modal';
import { AdminSubscriptionOverrideModal } from './admin-subscription-override-modal';
import { AdminTenantDetailsModal } from './admin-tenant-details-modal';

export interface AdminPortalModalsProps {
  selectedStudio: PlatformStudioItem | null;
  inspectStudio: PlatformStudioItem | null;
  overrideSubStudio?: PlatformStudioItem | null;
  showCreateAdmin: boolean;
  showAccountSettings?: boolean;
  currentUser?: User;
  onCloseSelected: () => void;
  onCloseInspect: () => void;
  onCloseOverrideSub?: () => void;
  onCloseCreate: () => void;
  onCloseAccountSettings?: () => void;
  onUserUpdated?: (user: User) => void;
  onEmailChanged?: () => void;
  onConfigurePrinters?: (studioId: string) => void;
  onReload: () => void;
}

export function AdminPortalModals({
  selectedStudio,
  inspectStudio,
  overrideSubStudio,
  showCreateAdmin,
  showAccountSettings,
  currentUser,
  onCloseSelected,
  onCloseInspect,
  onCloseOverrideSub,
  onCloseCreate,
  onCloseAccountSettings,
  onUserUpdated,
  onEmailChanged,
  onConfigurePrinters,
  onReload,
}: AdminPortalModalsProps) {
  return (
    <>
      {selectedStudio && (
        <AdminStatusModal
          studio={selectedStudio}
          isOpen
          onClose={onCloseSelected}
          onUpdated={onReload}
        />
      )}
      {inspectStudio && (
        <AdminTenantDetailsModal
          studio={inspectStudio}
          isOpen
          onClose={onCloseInspect}
          onConfigurePrinters={onConfigurePrinters}
        />
      )}
      {overrideSubStudio && (
        <AdminSubscriptionOverrideModal
          studioId={overrideSubStudio.id}
          studioName={overrideSubStudio.name}
          isOpen
          onClose={onCloseOverrideSub ?? (() => {})}
          onUpdated={onReload}
        />
      )}
      {showCreateAdmin && (
        <AdminCreateUserModal
          isOpen={showCreateAdmin}
          onClose={onCloseCreate}
          onCreated={onReload}
        />
      )}
      {showAccountSettings && currentUser && (
        <UserProfileModal
          isOpen
          user={currentUser}
          allowAccountClosure={false}
          onClose={onCloseAccountSettings ?? (() => {})}
          onUserUpdated={(u) => onUserUpdated?.(u)}
          onEmailChanged={onEmailChanged}
        />
      )}
    </>
  );
}
