import { ListPlatformStudiosQuery, ListPlatformStudiosQuerySchema } from '@snapprint/contracts';
import { adminRequestKey } from './admin-requests';
import { listPlatformStudios } from './platform-admin-client';

export function adminStudioDirectoryRequest(input: ListPlatformStudiosQuery) {
  const query = ListPlatformStudiosQuerySchema.safeParse(input);
  const key = adminRequestKey(
    'studios',
    input.status ?? '',
    input.search?.trim() ?? '',
    query.data?.limit ?? 0,
    query.data?.skip ?? 0
  );
  return {
    key,
    load: (signal: AbortSignal) => {
      if (!query.success) return Promise.reject(query.error);
      return listPlatformStudios(query.data, fetch, signal);
    },
  };
}
