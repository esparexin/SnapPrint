import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PrintQueueJobItem, StaffMember } from '@snapprint/contracts';
import { PortalMembershipStatus } from '../app/components/portal-membership-status';
import { PrintQueueRow } from '../app/components/print-queue-row';
import { PrinterFleetHeader } from '../app/components/printer-fleet-header';
import { StaffRosterList } from '../app/components/staff-roster-list';
import { StudioSubscriptionModal } from '../app/components/studio-subscription-modal';
import { OrderItemsBreakdown } from '../app/s/[slug]/order-items-breakdown';

const render = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Issue #227 Regression: Storefront & Operator Display Labels', () => {
  it('Storefront OrderItemsBreakdown preserves stored paperSizeLabel when custom size is unlisted', () => {
    const html = render(
      React.createElement(OrderItemsBreakdown, {
        items: [
          {
            assetId: 'ast_1234567890abcdef',
            filename: 'poster.pdf',
            paperSize: 'cps_9f8e7d6c5b4a',
            paperSizeLabel: 'A3 Heavy Poster',
            colorMode: 'color',
            sides: 'single_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: 'all',
            documentPageCount: 1,
            selectedPagesCount: 1,
            sheetsCount: 1,
            copies: 1,
            unitPriceMinor: 2500,
            subtotalMinor: 2500,
          },
        ],
        customPaperSizes: [],
      })
    );
    expect(html).toContain('A3 Heavy Poster');
    expect(html).not.toContain('cps_9f8e7d6c5b4a');
  });

  it('Operator headers, modals, queue rows, and staff roster never leak raw IDs on missing data', () => {
    const fleetHtml = render(React.createElement(PrinterFleetHeader, { studioId: 'std_raw_999' }));
    expect(fleetHtml).toContain('Current Shop');
    expect(fleetHtml).not.toContain('std_raw_999');

    const subHtml = render(
      React.createElement(StudioSubscriptionModal, {
        studioId: 'std_raw_999',
        inShell: true,
        onClose: vi.fn(),
      })
    );
    expect(subHtml).toContain('Current Shop');
    expect(subHtml).not.toContain('std_raw_999');

    const deniedHtml = render(
      React.createElement(PortalMembershipStatus, {
        uiState: 'access_denied',
        selectedStudioId: 'std_raw_999',
        onResetStudio: vi.fn(),
      })
    );
    expect(deniedHtml).toContain('selected shop');
    expect(deniedHtml).not.toContain('std_raw_999');

    const queueJob: PrintQueueJobItem = {
      jobId: 'job_raw_1',
      studioId: 'std_raw_999',
      orderId: 'ord_raw_888777',
      orderNumber: 'Order Unavailable',
      itemId: 'item_1',
      assetId: 'ast_1',
      targetPrinterId: 'prn_1',
      printerName: 'Canon LBP2900',
      colorMode: 'bw',
      paperSize: 'cps_9f8e7d6c5b4a',
      paperSizeMeta: { name: '12x18 Glossy', widthMm: 305, heightMm: 457 },
      sides: 'single',
      copies: 1,
      filename: 'card.pdf',
      status: 'pending',
      paymentStatus: 'PAID',
      orderStatus: 'processing',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const queueHtml = render(
      React.createElement(PrintQueueRow, { job: queueJob, busy: false, onRequeue: vi.fn() })
    );
    expect(queueHtml).toContain('Order Unavailable');
    expect(queueHtml).not.toContain('#Order Unavailable');
    expect(queueHtml).toContain('12x18 Glossy');
    expect(queueHtml).not.toContain('ord_raw_888777');
    expect(queueHtml).not.toContain('cps_9f8e7d6c5b4a');

    const staff: StaffMember[] = [
      {
        id: 'std_raw_999_usr_raw_555',
        userId: 'usr_raw_555',
        studioId: 'std_raw_999',
        name: 'Unknown Staff Member',
        role: 'studio_staff',
        status: 'active',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const staffHtml = render(
      React.createElement(StaffRosterList, {
        staff,
        loading: false,
        revokingId: null,
        onRevoke: vi.fn(),
      })
    );
    expect(staffHtml).toContain('Unknown Staff Member');
    expect(staffHtml).toContain('Email unavailable');
    expect(staffHtml).not.toContain('usr_raw_555');
  });
});
