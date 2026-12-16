import { snapshot } from '@/library/data.server';
import SystemProvider from '@/components/providers/SystemProvider';

export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string; hold?: string }> }) {
  const { mode, hold } = await searchParams;
  const state = await snapshot('a', { includeLists: true, mode });
  return <SystemProvider state={state} mode={mode} hold={hold === '1'} />;
}
