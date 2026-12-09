import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AdminPlanModal } from '../app/admin/admin-plan-modal';
import { AdminPlansView } from '../app/admin/admin-plans-view';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Admin Plans Tab & Modal View', () => {
  it('renders plans catalog container with centralized button and table classes', () => {
    const html = renderToStaticMarkup(React.createElement(AdminPlansView));
    expect(html).toContain('Subscription Plans Catalog');
    expect(html).toContain('+ Add New Plan');
    expect(html).toContain('class="admin-btn admin-btn--primary"');
    expect(html).toContain('class="admin-table-wrap"');
    expect(html).toContain('PLAN NAME');
    expect(html).toContain('CATEGORY');
    expect(html).toContain('DURATION');
    expect(html).toContain('PRICE');
  });

  it('delegates AdminPlanModal to centralized ModalSheetShell', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../app/admin/admin-plan-modal.tsx'),
      'utf-8'
    );
    expect(src).toContain('ModalSheetShell');
    expect(src).toContain('Add New Subscription Plan');
    expect(src).toContain('maxWidth="480px"');
  });

  it('renders admin plan modal for creating a new plan', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPlanModal, {
        plan: null,
        inShell: true,
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    expect(html).toContain('Plan Identifier (ID)');
    expect(html).toContain('Duration (Days)');
    expect(html).toContain('Price (₹)');
    expect(html).toContain('Create Plan');
  });

  it('renders admin plan modal for editing an existing plan', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPlanModal, {
        plan: {
          id: 'free',
          name: 'Free Trial',
          durationDays: 31,
          priceRupees: 0,
          category: 'free',
          intervalMonths: 1,
          isActive: true,
          description: '31-day trial',
        },
        inShell: true,
        onClose: vi.fn(),
        onSaved: vi.fn(),
      })
    );
    expect(html).toContain('31');
    expect(html).toContain('Update Plan');
  });
});
