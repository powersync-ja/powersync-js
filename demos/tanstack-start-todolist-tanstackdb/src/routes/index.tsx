import { createFileRoute } from '@tanstack/react-router';
import { createServerOnlyFn } from '@tanstack/react-start';
import { snapshot } from '@/library/data.server';
import { TodoListsWidget } from '@/components/widgets/TodoListsWidget';

const loadInitialList = createServerOnlyFn((mode?: string) => snapshot('a', { includeLists: true, mode }));

export const Route = createFileRoute('/')({
  validateSearch: (search) => ({ mode: typeof search.mode === 'string' ? search.mode : undefined, hold: search.hold }),
  loaderDeps: ({ search }) => ({ mode: search.mode }),
  loader: async ({ context, deps }) => {
    if (import.meta.env.SSR) {
      context.dbClient.hydrate(await loadInitialList(deps.mode));
    }
  },
  component: Tasks
});

function Tasks() {
  const { mode, hold } = Route.useSearch();
  return <TodoListsWidget mode={mode} hold={String(hold) === '1'} />;
}
