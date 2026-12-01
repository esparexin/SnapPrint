import { describe, expect, it } from 'vitest';
import {
  DeletedUserItemSchema,
  ListDeletedUsersQuerySchema,
  ListDeletedUsersResponseSchema,
} from './deleted-users.js';

describe('Deleted Users Contract Schemas', () => {
  it('validates DeletedUserItemSchema', () => {
    const item = {
      id: 'usr_del_123',
      email: 'former_owner@studio.com',
      name: 'Former Owner',
      phone: '+919876543210',
      status: 'closed' as const,
      role: 'studio_owner' as const,
      studioId: 'std_main',
      deletedAt: '2026-11-30T10:00:00.000Z',
      deletedBy: 'usr_del_123',
      deletionReason: 'Business relocation',
      createdAt: '2026-01-01T10:00:00.000Z',
    };

    const parsed = DeletedUserItemSchema.parse(item);
    expect(parsed.id).toBe('usr_del_123');
    expect(parsed.status).toBe('closed');
  });

  it('validates ListDeletedUsersQuerySchema with coercion and defaults', () => {
    const query = ListDeletedUsersQuerySchema.parse({
      search: 'former',
      limit: '25',
      skip: '50',
    });

    expect(query.search).toBe('former');
    expect(query.limit).toBe(25);
    expect(query.skip).toBe(50);
  });

  it('validates ListDeletedUsersResponseSchema', () => {
    const response = {
      users: [
        {
          id: 'usr_del_1',
          email: 'deleted@test.com',
          name: 'Deleted User',
          status: 'deleted' as const,
          role: 'studio_staff' as const,
          deletedAt: '2026-11-30T12:00:00.000Z',
          deletedBy: 'admin_1',
          createdAt: '2026-01-01T12:00:00.000Z',
        },
      ],
      total: 1,
    };

    const parsed = ListDeletedUsersResponseSchema.parse(response);
    expect(parsed.total).toBe(1);
    expect(parsed.users[0].status).toBe('deleted');
  });
});
