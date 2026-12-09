import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  CustomPaperSize,
  PlatformStudioItem,
  PrintJobRecord,
  SubscriptionPlanDefinition,
} from '@snapprint/contracts';
import { AdminPlansTableRow } from '../app/admin/admin-plans-table-row';
import { AdminPrinterSizesPanel } from '../app/admin/admin-printer-sizes-panel';
import { AdminJobsReportTable } from '../app/admin/admin-reports-table-views';
import { AdminSubscriptionsTableRow } from '../app/admin/admin-subscriptions-table-row';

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

describe('Issue #227 Regression: Admin Paper Sizes, Plans & Subscriptions Labels', () => {
  it('resolves duplex paper sizes, report job sizes, plans, and dynamic subscriptions without raw IDs', () => {
    const sizesHtml = render(
      React.createElement(AdminPrinterSizesPanel, {
        printerId: 'prn_secret_1',
        selectedSizes: ['letter', 'cps_a1b2c3d4e5f6'],
        selectedDuplexSizes: ['letter'],
        customSizes: [customSize],
        isDuplexSupported: true,
        saving: false,
        onToggleStandardSize: vi.fn(),
        onToggleDuplexSize: vi.fn(),
        onCreateCustomSize: vi.fn(),
        onToggleCustomSize: vi.fn(),
        onDeleteCustomSize: vi.fn(),
      })
    );
    expect(sizesHtml).toContain('LETTER');
    expect(sizesHtml).toContain('Wedding Card 5x7');
    expect(sizesHtml).not.toContain('cps_a1b2c3d4e5f6');

    const reportJobsHtml = render(
      React.createElement(AdminJobsReportTable, {
        jobs: [
          {
            jobId: 'job_rep_1',
            studioId: 'std_secret_01',
            orderId: 'ord_rep_1',
            itemId: 'item_1',
            assetId: 'ast_1',
            targetPrinterId: 'prn_1',
            printerName: 'HP M126nw',
            colorMode: 'bw',
            paperSize: 'cps_a1b2c3d4e5f6',
            paperSizeMeta: { name: 'Folio Sheet', widthMm: 215, heightMm: 330 },
            sides: 'single',
            copies: 2,
            filename: 'deed.pdf',
            status: 'completed',
            createdAt: '2026-12-01T00:00:00.000Z',
          } as PrintJobRecord,
        ],
      })
    );
    expect(reportJobsHtml).toContain('Folio Sheet');
    expect(reportJobsHtml).not.toContain('cps_a1b2c3d4e5f6');

    const plan: SubscriptionPlanDefinition = {
      id: 'plan_internal_99',
      name: 'Festive 45-Day Pack',
      durationDays: 45,
      priceRupees: 499,
      category: 'paid',
      isActive: true,
    };
    const planHtml = wrapRow(
      React.createElement(AdminPlansTableRow, { plan, onEdit: vi.fn(), onDelete: vi.fn() })
    );
    expect(planHtml).toContain('Festive 45-Day Pack');
    expect(planHtml).not.toContain('plan_internal_99');

    const subRowHtml = wrapRow(
      React.createElement(AdminSubscriptionsTableRow, {
        studio: { ...studio, subscription: { plan: 'plan_internal_99', status: 'active' } },
        plans: [plan],
        onInspect: vi.fn(),
        onManageSubscription: vi.fn(),
      })
    );
    expect(subRowHtml).toContain('Festive 45-Day Pack');
    expect(subRowHtml).not.toContain('plan_internal_99');
  });
});
