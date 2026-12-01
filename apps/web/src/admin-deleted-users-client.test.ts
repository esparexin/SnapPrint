import { describe, expect, it, vi } from 'vitest';
import { listDeletedUsers } from './platform-admin-client.js';

describe('Platform Admin Deleted Users Client', () => {
  it('fetches deleted users with search and pagination query parameters', async () => {
    const mockResponse = {
      users: [
        {
          id: 'usr_del_1',
          email: 'former@studio.com',
          name: 'Former Owner',
          status: 'closed',
          role: 'studio_owner',
          studioId: 'std_1',
          deletedAt: '2026-11-30T10:00:00.000Z',
          deletedBy: 'usr_del_1',
          deletionReason: 'Business relocation',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      total: 1,
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    } as Response);

    const result = await listDeletedUsers({ search: 'former', limit: 20, skip: 0 }, mockFetch);
    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://127.0.0.1:3001/admin/deleted-users?search=former&limit=20',
      expect.objectContaining({ method: 'GET' })
    );
  });
});
