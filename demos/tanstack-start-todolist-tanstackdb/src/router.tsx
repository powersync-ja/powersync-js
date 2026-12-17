import { createRouter } from '@tanstack/react-router';
import { DbClient } from '@tanstack/react-db';
import { routerWithDbClient } from '@tanstack/react-router-with-db';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const dbClient = new DbClient({ runtime: import.meta.env.SSR ? 'server' : 'browser' });
  const router = createRouter({ routeTree, context: { dbClient } });
  return routerWithDbClient(router, dbClient);
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
