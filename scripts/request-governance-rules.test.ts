import { describe, expect, it } from 'vitest';
import { findRequestGovernanceViolations } from './request-governance-rules';

const view = 'apps/web/app/admin/example-view.tsx';

describe('Frontend request ownership governance', () => {
  it('flags a managed client read made directly from a UI effect', () => {
    const violations = findRequestGovernanceViolations(
      view,
      `
      import { listDeletedUsers as listAccounts } from '../../src/platform-admin-client';
      useEffect(() => { listAccounts({ limit: 20 }); }, []);
    `
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('managed resource reads');
  });

  it('accepts a scoped query loader but rejects direct reads hidden under a namespace and an interval', () => {
    const client = "import * as admin from '../../src/platform-admin-client.js';";
    const loader =
      'useServerRequest(key, (signal) => admin.listDeletedUsers(query, fetch, signal));';
    expect(findRequestGovernanceViolations(view, client + loader)).toEqual([]);
    const violations = findRequestGovernanceViolations(
      view,
      client + loader + 'setInterval(() => admin.listDeletedUsers(query), 1000);'
    );
    expect(violations).toHaveLength(2);
  });

  it('rejects raw HTTP and out-of-scope EventSource while allowing the typed studio event owner', () => {
    expect(
      findRequestGovernanceViolations(view, "fetch('/admin/studios'); new EventSource(url);")
    ).toHaveLength(2);
    const path = 'apps/web/app/hooks/use-studio-events.ts';
    expect(findRequestGovernanceViolations(path, 'new EventSource(url);')).toHaveLength(1);
    expect(
      findRequestGovernanceViolations(
        path,
        `
      import { StudioRealtimeEventSchema, StudioRealtimeEventTypeSchema } from '@snapprint/contracts';
      new EventSource(url);
    `
      )
    ).toEqual([]);
  });
});
