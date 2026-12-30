'use client';

import React from 'react';
import { ActionMenu, ActionMenuItem, ActionMenuProps } from '../components/action-menu';

export type AdminActionMenuItem = ActionMenuItem;
export type AdminActionMenuProps = ActionMenuProps;

export function AdminActionMenu(props: AdminActionMenuProps) {
  return (
    <ActionMenu
      triggerClassName="admin-btn admin-btn--sm admin-btn--secondary admin-btn--icon"
      {...props}
    />
  );
}
