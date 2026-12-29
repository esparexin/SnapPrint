import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { PortalTopbarActions } from '../app/components/portal-topbar-actions.js';
import { WorkstationFleetSection } from '../app/components/workstation-fleet-section.js';
import { EmptyPrinterState } from '../app/components/empty-printer-state.js';
import { AgentDevice } from './printer-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('PC Agent Pairing Flow & Single Binding Governance', () => {
  describe('PortalTopbarActions', () => {
    it('renders "+ Pair PC Agent" button when no PC is bound', () => {
      const html = renderToStaticMarkup(
        PortalTopbarActions({
          canPair: true,
          isBound: false,
          onPairClick: vi.fn(),
          onSignOut: vi.fn(),
          signingOut: false,
        })
      );

      expect(html).toContain('+ Pair PC Agent');
      expect(html).not.toContain('PC Agent Status');
    });

    it('renders "PC Agent Status" when a PC is already bound', () => {
      const html = renderToStaticMarkup(
        PortalTopbarActions({
          canPair: true,
          isBound: true,
          onPairClick: vi.fn(),
          onSignOut: vi.fn(),
          signingOut: false,
        })
      );

      expect(html).toContain('PC Agent Status');
      expect(html).not.toContain('+ Pair PC Agent');
    });

    it('renders Pause Orders and Resume Orders beside Download when onToggleOrders is provided', () => {
      const pauseHtml = renderToStaticMarkup(
        PortalTopbarActions({
          canPair: true,
          isBound: true,
          onPairClick: vi.fn(),
          onSignOut: vi.fn(),
          signingOut: false,
          isAcceptingOrders: true,
          onToggleOrders: vi.fn(),
        })
      );
      expect(pauseHtml).toContain('Download');
      expect(pauseHtml).toContain('Pause Orders');
      expect(pauseHtml.indexOf('Download')).toBeLessThan(pauseHtml.indexOf('Pause Orders'));

      const resumeHtml = renderToStaticMarkup(
        PortalTopbarActions({
          canPair: true,
          isBound: true,
          onPairClick: vi.fn(),
          onSignOut: vi.fn(),
          signingOut: false,
          isAcceptingOrders: false,
          onToggleOrders: vi.fn(),
        })
      );
      expect(resumeHtml).toContain('Resume Orders');
    });
  });

  describe('WorkstationFleetSection', () => {
    const activeDevice: AgentDevice = {
      deviceId: 'dev_pos_01',
      studioId: 'std_test',
      hostname: 'SHOP-DESKTOP-POS',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      status: 'active',
      isOnline: true,
      lastHeartbeatAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    const unboundDevice: AgentDevice = {
      ...activeDevice,
      deviceId: 'dev_pos_old',
      status: 'unbound',
    };

    it('hides "+ Pair Workstation" when an active PC is bound, requiring unbind first', () => {
      const html = renderToStaticMarkup(
        React.createElement(WorkstationFleetSection, {
          devices: [activeDevice],
          loading: false,
          onPairAgent: vi.fn(),
          onUnbindDevice: vi.fn(),
        })
      );

      expect(html).not.toContain('+ Pair Workstation');
      expect(html).toContain('Unbind Workstation');
    });

    it('shows "+ Pair Workstation" when all devices are unbound or fleet is empty', () => {
      const emptyHtml = renderToStaticMarkup(
        React.createElement(WorkstationFleetSection, {
          devices: [],
          loading: false,
          onPairAgent: vi.fn(),
          onUnbindDevice: vi.fn(),
        })
      );
      expect(emptyHtml).toContain('+ Pair Workstation');

      const unboundHtml = renderToStaticMarkup(
        React.createElement(WorkstationFleetSection, {
          devices: [unboundDevice],
          loading: false,
          onPairAgent: vi.fn(),
          onUnbindDevice: vi.fn(),
        })
      );
      expect(unboundHtml).toContain('+ Pair Workstation');
    });

    it('renders Active, Inactive, and All filter tabs with counts and Delete Workstation buttons', () => {
      const html = renderToStaticMarkup(
        React.createElement(WorkstationFleetSection, {
          devices: [activeDevice, unboundDevice],
          loading: false,
          onPairAgent: vi.fn(),
          onUnbindDevice: vi.fn(),
          onDeleteDevice: vi.fn(),
        })
      );

      expect(html).toContain('All (2)');
      expect(html).toContain('Active (1)');
      expect(html).toContain('Inactive (1)');
      expect(html).toContain('Delete Workstation');
      expect(html).toContain('SHOP-DESKTOP-POS');
      expect(html).toContain('Unbound');
    });

    it('renders delete buttons for unbound workstations when onDeleteDevice is provided', () => {
      const html = renderToStaticMarkup(
        React.createElement(WorkstationFleetSection, {
          devices: [unboundDevice],
          loading: false,
          onPairAgent: vi.fn(),
          onUnbindDevice: vi.fn(),
          onDeleteDevice: vi.fn(),
        })
      );

      expect(html).toContain('Delete Workstation');
      expect(html).not.toContain('Unbind Workstation');
    });
  });

  describe('EmptyPrinterState', () => {
    it('renders simplified empty state and shows "Generate Pairing Key" when unbound or "View Paired PC" when bound', () => {
      const unboundHtml = renderToStaticMarkup(
        EmptyPrinterState({ onPairAgent: vi.fn(), isBound: false })
      );
      expect(unboundHtml).toContain('portal-empty-card');
      expect(unboundHtml).toContain('No Printers Connected');
      expect(unboundHtml).not.toContain('Page Setup &amp; Rates Unavailable');
      expect(unboundHtml).toContain('Generate Pairing Key');
      expect(unboundHtml).not.toContain('View Paired PC');

      const boundHtml = renderToStaticMarkup(
        EmptyPrinterState({ onPairAgent: vi.fn(), isBound: true })
      );
      expect(boundHtml).toContain('View Paired PC');
      expect(boundHtml).not.toContain('Generate Pairing Key');
    });
  });
});
