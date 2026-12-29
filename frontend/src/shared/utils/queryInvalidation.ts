import type { QueryClient } from '@tanstack/react-query';

export const RABBIT_CATALOG_QUERY_KEYS = [
  ['rabbits'],
  ['assignments'],
  ['assignedRabbits'],
  ['availableRabbits'],
] as const;

export function invalidateQueryKeys(
  queryClient: QueryClient,
  queryKeys: ReadonlyArray<readonly unknown[]>
): void {
  for (const queryKey of queryKeys) {
    queryClient.invalidateQueries({ queryKey });
  }
}
