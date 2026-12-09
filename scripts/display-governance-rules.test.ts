import { describe, expect, it } from 'vitest';
import { findDisplayGovernanceViolations } from './display-governance-rules';

describe('Display Governance Rules', () => {
  it('flags unsafe raw-ID UI rendering and backend projection fallbacks', () => {
    expect(
      findDisplayGovernanceViolations(
        'apps/web/app/admin/example-table.tsx',
        '<td>{studio.id}</td>'
      ).map((v) => v.rule)
    ).toContain('RAW_INTERNAL_ID_JSX_TEXT');

    expect(
      findDisplayGovernanceViolations(
        'apps/web/app/admin/example-audit.tsx',
        '<td>{log.actorId}</td>'
      ).map((v) => v.rule)
    ).toContain('RAW_INTERNAL_ID_JSX_TEXT');

    expect(
      findDisplayGovernanceViolations(
        'apps/web/app/admin/example-size.tsx',
        '<span>{paperSize.toUpperCase()}</span>'
      ).map((v) => v.rule)
    ).toContain('PAPER_SIZE_FORMAT_LABEL');

    expect(
      findDisplayGovernanceViolations(
        'apps/web/src/example-client.ts',
        'const label = `Studio ${id}`;'
      ).map((v) => v.rule)
    ).toContain('RAW_STUDIO_ID_FALLBACK');

    expect(
      findDisplayGovernanceViolations(
        'apps/api/src/repositories/example.repository.ts',
        'return { name: p.name || p.id };'
      ).map((v) => v.rule)
    ).toContain('BACKEND_RAW_ID_DISPLAY_FALLBACK');

    expect(
      findDisplayGovernanceViolations(
        'apps/api/src/repositories/example-queue.repository.ts',
        'return { orderNumber: ord?.orderNumber ?? doc.orderId.slice(0, 10).toUpperCase() };'
      ).map((v) => v.rule)
    ).toContain('BACKEND_RAW_ID_DISPLAY_FALLBACK');
  });

  it('allows legitimate internal IDs in keys, props, DOM ids, API paths, and public references', () => {
    const legitimateUi = `
      <tr key={studio.id} id={\`row-\${studio.id}\`}>
        <td>{studio.name}</td>
        <td>/{studio.slug}</td>
        <td>#{order.orderNumber}</td>
        <td>
          <ActionButton studioId={studio.id} onClick={() => onSelect(studio.id)} />
        </td>
      </tr>
    `;
    expect(
      findDisplayGovernanceViolations('apps/web/app/admin/legit-table.tsx', legitimateUi)
    ).toEqual([]);

    const legitimateApiClient = `
      const url = \`/studios/\${encodeURIComponent(studioId)}/orders\`;
    `;
    expect(
      findDisplayGovernanceViolations('apps/web/src/legit-client.ts', legitimateApiClient)
    ).toEqual([]);

    const legitimateTestFile = '<td>{studio.id}</td>';
    expect(
      findDisplayGovernanceViolations('apps/web/app/admin/example.test.tsx', legitimateTestFile)
    ).toEqual([]);
  });
});
