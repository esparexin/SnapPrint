import { z } from 'zod';

export const DeletedUserItemSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  phone: z.string().optional(),
  status: z.enum(['deleted', 'closed']),
  role: z.enum(['platform_admin', 'studio_owner', 'studio_staff']),
  studioId: z.string().nullable().optional(),
  studioName: z.string().nullable().optional(),
  deletedAt: z.string().datetime(),
  deletedBy: z.string().min(1),
  deletedByLabel: z.string().optional(),
  deletionReason: z.string().optional(),
  createdAt: z.string().datetime(),
});

export type DeletedUserItem = z.infer<typeof DeletedUserItemSchema>;

export const ListDeletedUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50).optional(),
  skip: z.coerce.number().int().nonnegative().default(0).optional(),
});

export type ListDeletedUsersQuery = z.infer<typeof ListDeletedUsersQuerySchema>;

export const ListDeletedUsersResponseSchema = z.object({
  users: z.array(DeletedUserItemSchema),
  total: z.number().int().nonnegative(),
});

export type ListDeletedUsersResponse = z.infer<typeof ListDeletedUsersResponseSchema>;
