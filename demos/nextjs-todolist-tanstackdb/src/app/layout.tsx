import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { ThemeProviderContainer } from '@/components/providers/ThemeProviderContainer';
import './globals.css';

export const metadata = { title: 'PowerSync In-Memory Collection · Next.js SSR', icons: { icon: 'data:,' } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppRouterCacheProvider>
          <ThemeProviderContainer>{children}</ThemeProviderContainer>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
