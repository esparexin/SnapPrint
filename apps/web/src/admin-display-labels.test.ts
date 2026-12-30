import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../app/components/modal-sheet-shell', () => ({
  ModalSheetShell: ({
    isOpen = true,
    title,
    children,
  }: {
    isOpen?: boolean;
    title?: React.ReactNode;
    children: React.ReactNode;
  }) => (isOpen ? React.createElement('div', null, title, children) : null),
}));

import {
  CustomPaperSize,
  DeletedUserItem,
  PlatformAuditEntry,
  PlatformStudioItem,
  PlatformUserItem,
} from '@snapprint/contracts';
import { AdminAuditTable } from '../app/admin/admin-audit-table';
import { AdminDeletedUsersRow } from '../app/admin/admin-deleted-users-row';
import { AdminShopTableRow } from '../app/admin/admin-shop-table-row';
import { AdminStatusModal } from '../app/admin/admin-status-modal';
import { AdminTenantDeviceList } from '../app/admin/admin-tenant-device-list';
import { AdminTenantFleetSection } from '../app/admin/admin-tenant-fleet-section';
import { AdminTenantOverviewSection } from '../app/admin/admin-tenant-overview-section';
import { AdminUserTableRow } from '../app/admin/admin-user-table-row';

const render = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;
const wrapRow = (row: React.ReactElement) =>
  render(React.createElement('table', null, React.createElement('tbody', null, row)));

const customSize: CustomPaperSize = {
  id: 'cps_a1b2c3d4e5f6',
  studioId: 'std_secret_01',
  printerId: 'prn_secret_1',
  name: 'Wedding Card 5x7',
  width: 5,
  height: 7,
  unit: 'in',
  isEnabled: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const studio: PlatformStudioItem = {
  id: 'std_secret_01',
  slug: 'vikram-xerox',
  name: 'Vikram Xerox',
  status: 'active',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('Issue #227 Regression: Admin Display Labels', () => {
  it('omits raw studio, owner, device, and printer IDs across Tenants, Details, and Fleet', () => {
    const shopRowHtml = wrapRow(
      React.createElement(AdminShopTableRow, {
        studio,
        onInspect: vi.fn(),
        onManageStatus: vi.fn(),
      })
    );
    expect(shopRowHtml).toContain('Vikram Xerox');
    expect(shopRowHtml).not.toContain('/vikram-xerox');
    expect(shopRowHtml).not.toContain('std_secret_01');

    const statusModalHtml = render(
      React.createElement(AdminStatusModal, {
        studio,
        isOpen: true,
        onClose: vi.fn(),
      })
    );
    expect(statusModalHtml).toContain('/vikram-xerox');
    expect(statusModalHtml).not.toContain('std_secret_01');

    const ownerHtml = render(
      React.createElement(AdminTenantOverviewSection, {
        owner: {
          id: 'usr_owner_secret',
          name: 'Vikram',
          email: 'vikram@example.com',
          status: 'active',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
        studio: { ...studio, currency: 'INR', autoApproveOrders: false },
      })
    );
    expect(ownerHtml).toContain('Vikram');
    expect(ownerHtml).not.toContain('usr_owner_secret');

    const deviceHtml = render(
      React.createElement(AdminTenantDeviceList, {
        devices: [
          {
            deviceId: 'dev_secret_1234567890',
            hostname: 'COUNTER-PC',
            osPlatform: 'win32',
            agentVersion: '0.2.6',
            status: 'active',
            lastHeartbeatAt: new Date().toISOString(),
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      })
    );
    expect(deviceHtml).toContain('COUNTER-PC');
    expect(deviceHtml).not.toContain('dev_secret_123');

    const fleetHtml = render(
      React.createElement(AdminTenantFleetSection, {
        printers: [
          {
            id: 'prn_secret_1',
            name: 'Epson L3150',
            driverName: 'EPSON',
            role: 'primary',
            isColorSupported: true,
            supportedPaperSizes: ['A4', 'cps_a1b2c3d4e5f6'],
            status: 'online',
            isDefaultOsPrinter: true,
            lastSeenAt: '2026-12-01T00:00:00.000Z',
            customPaperSizes: [customSize],
          },
        ],
        devices: [],
      })
    );
    expect(fleetHtml).toContain('Wedding Card 5x7');
    expect(fleetHtml).not.toContain('cps_a1b2c3d4e5f6');
  });

  it('renders human labels in Users & RBAC, Deleted Users, and Audit Trail without raw IDs', () => {
    const userItem: PlatformUserItem = {
      id: 'usr_table_secret',
      email: 'staff@vikram.in',
      name: 'Ravi Kumar',
      status: 'active',
      role: 'studio_staff',
      studioId: 'std_secret_01',
      studioName: 'Vikram Xerox',
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const userRowHtml = wrapRow(
      React.createElement(AdminUserTableRow, { user: userItem, onToggleStatus: vi.fn() })
    );
    expect(userRowHtml).toContain('Vikram Xerox');
    expect(userRowHtml).not.toContain('usr_table_secret');
    expect(userRowHtml).not.toContain('std_secret_01');

    const deletedUser: DeletedUserItem = {
      id: 'usr_del_secret',
      email: 'old@vikram.in',
      name: 'Old Staff',
      status: 'deleted',
      role: 'studio_staff',
      studioId: 'std_secret_01',
      studioName: 'Vikram Xerox',
      deletedAt: '2026-12-01T00:00:00.000Z',
      deletedBy: 'usr_admin_secret',
      deletedByLabel: 'Super Admin',
      createdAt: '2026-11-01T00:00:00.000Z',
    };
    const deletedRowHtml = wrapRow(
      React.createElement(AdminDeletedUsersRow, { user: deletedUser })
    );
    expect(deletedRowHtml).toContain('Vikram Xerox');
    expect(deletedRowHtml).toContain('by Super Admin');
    expect(deletedRowHtml).not.toContain('std_secret_01');
    expect(deletedRowHtml).not.toContain('usr_admin_secret');

    const auditLogs: PlatformAuditEntry[] = [
      {
        id: 'audit_1',
        timestamp: '2026-12-01T00:00:00.000Z',
        actorId: 'usr_admin_secret',
        actorLabel: 'Super Admin',
        action: 'studio.status_change',
        targetType: 'studio',
        targetId: 'std_secret_01',
        targetLabel: 'Vikram Xerox',
      },
    ];
    const auditHtml = render(
      React.createElement(AdminAuditTable, { logs: auditLogs, loading: false })
    );
    expect(auditHtml).toContain('Super Admin');
    expect(auditHtml).toContain('Vikram Xerox');
    expect(auditHtml).not.toContain('Actor ID');
    expect(auditHtml).not.toContain('usr_admin_secret');
    expect(auditHtml).not.toContain('std_secret_01');
  });
});
