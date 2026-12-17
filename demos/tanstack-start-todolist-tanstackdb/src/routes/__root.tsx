import { ThemeProviderContainer } from '@/components/providers/ThemeProviderContainer';
import type { DbClient } from '@tanstack/db';
import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import css from '@/app/globals.css?url';

export const Route = createRootRouteWithContext<{ dbClient: DbClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'PowerSync In-Memory Collection · TanStack Start SSR' }
    ],
    links: [
      { rel: 'stylesheet', href: css },
      { rel: 'icon', href: 'data:,' }
    ]
  }),
  component: Outlet,
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <ThemeProviderContainer>{children}</ThemeProviderContainer>
        <Scripts />
      </body>
    </html>
  )
});
