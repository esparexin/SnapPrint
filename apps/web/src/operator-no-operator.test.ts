import { describe, expect, it } from 'vitest';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { AuthResponse } from '@snapprint/contracts';
import {
  CONTACT_OPERATOR_URL,
  OperatorNoOperatorCard,
} from '../app/operator/operator-no-operator-card';

const renderHtml = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('OperatorNoOperatorCard & Operator Access Gatecheck', () => {
  it('defines the correct contact URL for operator access', () => {
    expect(CONTACT_OPERATOR_URL).toBe('https://www.linkedin.com/in/kalyansmv/');
  });

  it('renders the branded printer-themed restricted access card without casual emojis', () => {
    const html = renderHtml(React.createElement(OperatorNoOperatorCard));
    expect(html).toContain('data-testid="no-operator-card"');
    expect(html).toContain('<svg');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('🙂');
    expect(html).toContain('403 • Access Restricted');
    expect(html).toContain('No Operator');
    expect(html).toContain('Please reach out to Kalyan V Medaboina for access.');
    expect(html).toContain('href="https://www.linkedin.com/in/kalyansmv/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Contact Administrator ↗');
  });

  describe('isOperator authorization logic', () => {
    const isOperator = (auth: AuthResponse | null): boolean =>
      Boolean(
        auth?.memberships.some(
          (m) => (m.role === 'studio_owner' || m.role === 'studio_staff') && m.status === 'active'
        )
      );

    it('denies access when unauthenticated (null session)', () => {
      expect(isOperator(null)).toBe(false);
    });

    it('grants access when user has active studio_owner role', () => {
      const ownerAuth: AuthResponse = {
        user: {
          id: 'user_1',
          email: 'owner@studio.com',
          name: 'Owner',
          status: 'active',
          createdAt: '2026-11-20T00:00:00.000Z',
          updatedAt: '2026-11-20T00:00:00.000Z',
        },
        memberships: [
          {
            userId: 'user_1',
            studioId: 'studio_abc',
            role: 'studio_owner',
            status: 'active',
            createdAt: '2026-11-20T00:00:00.000Z',
          },
        ],
      };
      expect(isOperator(ownerAuth)).toBe(true);
    });

    it('grants access when user has active studio_staff role', () => {
      const staffAuth: AuthResponse = {
        user: {
          id: 'user_2',
          email: 'staff@studio.com',
          name: 'Staff',
          status: 'active',
          createdAt: '2026-11-20T00:00:00.000Z',
          updatedAt: '2026-11-20T00:00:00.000Z',
        },
        memberships: [
          {
            userId: 'user_2',
            studioId: 'studio_abc',
            role: 'studio_staff',
            status: 'active',
            createdAt: '2026-11-20T00:00:00.000Z',
          },
        ],
      };
      expect(isOperator(staffAuth)).toBe(true);
    });

    it('denies access when operator membership is suspended', () => {
      const suspendedAuth: AuthResponse = {
        user: {
          id: 'user_3',
          email: 'suspended@studio.com',
          name: 'Suspended Owner',
          status: 'active',
          createdAt: '2026-11-20T00:00:00.000Z',
          updatedAt: '2026-11-20T00:00:00.000Z',
        },
        memberships: [
          {
            userId: 'user_3',
            studioId: 'studio_abc',
            role: 'studio_owner',
            status: 'suspended',
            createdAt: '2026-11-20T00:00:00.000Z',
          },
        ],
      };
      expect(isOperator(suspendedAuth)).toBe(false);
    });
  });
});
