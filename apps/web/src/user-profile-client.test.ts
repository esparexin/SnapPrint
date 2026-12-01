import { describe, expect, it, vi } from 'vitest';
import { closeUserAccount, updateUserProfile } from './user-profile-client.js';

describe('user-profile-client', () => {
  it('updateUserProfile makes PATCH request with validated payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: {
          id: 'usr_1',
          email: 'updated@example.com',
          name: 'Updated Name',
          status: 'active',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      }),
    });

    const user = await updateUserProfile(
      {
        name: 'Updated Name',
        email: 'updated@example.com',
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/profile'),
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
      })
    );
    expect(user.name).toBe('Updated Name');
  });

  it('closeUserAccount makes POST request with confirmation payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Account closed successfully' }),
    });

    const res = await closeUserAccount(
      {
        confirmPhrase: 'CLOSE MY ACCOUNT',
        reason: 'Leaving platform',
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/profile/close-account'),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );
    expect(res.success).toBe(true);
  });
});
