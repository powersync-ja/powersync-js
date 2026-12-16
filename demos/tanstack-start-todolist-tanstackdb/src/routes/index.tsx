import { createFileRoute } from '@tanstack/react-router';
import { TodoListsWidget } from '@/components/widgets/TodoListsWidget';

export const Route = createFileRoute('/')({
  validateSearch: (search) => ({ mode: typeof search.mode === 'string' ? search.mode : undefined, hold: search.hold }),
  loaderDeps: ({ search }) => ({ mode: search.mode }),
  loader: async ({ context, deps }) => {
    if (import.meta.env.SSR) {
      const { snapshot } = await import('@/library/data.server');
      context.dbClient.hydrate(await snapshot('a', { includeLists: true, mode: deps.mode }));
    }
  },
  component: Tasks
});

function Tasks() {
  const { mode, hold } = Route.useSearch();
  return <TodoListsWidget mode={mode} hold={String(hold) === '1'} />;
}
