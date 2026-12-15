import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const readWebFile = (relPath: string) =>
  fs.readFileSync(path.resolve(__dirname, '../app', relPath), 'utf-8');

describe('Phase 3 targeted lazy-loading boundaries', () => {
  it('defers Storefront DocumentPreviewModal, SmartPaperAdjustmentEditor, and OrderConfirmationView via next/dynamic', () => {
    const modalsSource = readWebFile('s/[slug]/storefront-preview-modals.tsx');
    const workflowSource = readWebFile('s/[slug]/document-print-workflow.tsx');
    const lazySource = readWebFile('s/[slug]/storefront-lazy-views.ts');

    expect(modalsSource).toContain("import dynamic from 'next/dynamic'");
    expect(modalsSource).toContain("import('./document-preview-modal')");
    expect(modalsSource).toContain("import('./smart-paper-adjustment-editor')");
    expect(modalsSource).not.toMatch(/from '\.\/document-preview-modal'/);
    expect(modalsSource).not.toMatch(/from '\.\/smart-paper-adjustment-editor'/);

    expect(lazySource).toContain("import dynamic from 'next/dynamic'");
    expect(lazySource).toContain("import('./order-confirmation-view')");
    expect(workflowSource).not.toMatch(/from '\.\/order-confirmation-view'/);
  });

  it('keeps Operator OrderFulfillmentView synchronous while deferring non-initial modals and tabs', () => {
    const portalModalSection = readWebFile('components/portal-modal-section.tsx');
    const portalLazyViews = readWebFile('components/portal-lazy-views.ts');
    const portalModals = readWebFile('components/portal-modals.tsx');
    const operatorPortal = readWebFile('components/operator-portal.tsx');
    const portalUnauth = readWebFile('components/portal-unauthenticated.tsx');

    expect(portalModalSection).toContain(
      "import { OrderFulfillmentView } from './order-fulfillment-view'"
    );
    expect(portalLazyViews).toContain("import('./printer-page-setup-view')");
    expect(portalLazyViews).toContain("import('./profile-settings-view')");
    expect(portalLazyViews).toContain("import('./setup-wizard-modal')");
    expect(portalLazyViews).toContain("import('./shop-payment-modal')");
    expect(portalLazyViews).toContain("import('./staff-management-modal')");
    expect(portalLazyViews).toContain("import('./studio-qr-modal')");
    expect(portalLazyViews).toContain("import('./studio-subscription-modal')");

    expect(portalModals).toContain("import('./agent-pairing-modal')");
    expect(portalModals).not.toMatch(/from '\.\/agent-pairing-modal'/);

    expect(operatorPortal).toContain("import('./user-profile-modal')");
    expect(operatorPortal).not.toMatch(/from '\.\/user-profile-modal'/);

    expect(portalUnauth).toContain("import('./owner-register-form')");
    expect(portalUnauth).not.toMatch(/from '\.\/owner-register-form'/);
  });

  it('keeps Admin overview components synchronous while deferring inactive tabs and modals', () => {
    const adminView = readWebFile('admin/admin-portal-view.tsx');
    const adminLazyViews = readWebFile('admin/admin-lazy-views.ts');

    expect(adminView).toContain("import { AdminKpiGrid } from './admin-kpi-grid'");
    expect(adminView).toContain("import { AdminShopTable } from './admin-shop-table'");
    expect(adminLazyViews).toContain("import('./admin-audit-table')");
    expect(adminLazyViews).toContain("import('./admin-deleted-users-view')");
    expect(adminLazyViews).toContain("import('./admin-plans-view')");
    expect(adminLazyViews).toContain("import('./admin-portal-modals')");
    expect(adminLazyViews).toContain("import('./admin-printer-pricing-view')");
    expect(adminLazyViews).toContain("import('./admin-subscriptions-view')");
    expect(adminLazyViews).toContain("import('./admin-user-table')");
  });
});
