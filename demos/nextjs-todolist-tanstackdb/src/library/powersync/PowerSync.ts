import { PowerSyncClient } from '@tanstack/powersync-direct-db-collection';
import { createQueries } from './Queries';

export const endpoint = 'http://127.0.0.1:58184';

export function createSystem(mode: 'eager' | 'on-demand', hold: boolean) {
  // ?hold=1 lets you inspect the server results before the first sync.
  const { promise, resolve: resume } = Promise.withResolvers<void>();
  if (!hold) resume();
  const client = new PowerSyncClient({
    endpoint,
    getToken: async (signal) => {
      await promise;
      const response = await fetch('/token', { signal });
      if (!response.ok) throw Error('Could not fetch the PowerSync token');
      return response.text();
    }
  });

  return { client, resume, ...createQueries({ client, mode }) };
}
