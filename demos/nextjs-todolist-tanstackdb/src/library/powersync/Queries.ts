import { collectionOptions, count, eq, sum, type InitialQueryBuilder } from '@tanstack/db';
import { powerSyncCollectionOptions, type PowerSyncClient } from '@tanstack/powersync-direct-db-collection';
import type { AppSchema } from './AppSchema';

type Source = { client: PowerSyncClient; mode: 'eager' | 'on-demand' };

export function createQueries(source: Source) {
  function table<K extends keyof AppSchema>(id: K) {
    type T = AppSchema[K];
    const streams = [{ name: 'everything' }];
    return collectionOptions(
      powerSyncCollectionOptions<T>({
        id,
        table: id,
        client: source.client,
        parse: (row) => row as T,
        ...(source.mode === 'eager' ? { streams } : { getSubscriptions: () => streams })
      })
    );
  }
  const listsCollection = table('lists');
  const todosCollection = table('todos');

  const listsQuery = {
    queryKey: ['todo-lists'],
    query: (q: InitialQueryBuilder) =>
      q
        .from({ lists: listsCollection })
        .leftJoin({ todos: todosCollection }, ({ lists, todos }) => eq(lists.id, todos.list_id))
        .groupBy(({ lists }) => [lists.id, lists.name])
        .select(({ lists, todos }) => ({
          id: lists.id,
          name: lists.name,
          total_tasks: count(todos?.id),
          completed_tasks: sum(todos?.completed)
        }))
  };
  const tasks = (id: string) => ({
    queryKey: ['tasks', id],
    query: (q: InitialQueryBuilder) =>
      q
        .from({ todo: todosCollection })
        .where(({ todo }) => eq(todo.list_id, id))
        .select(({ todo }) => ({ id: todo.id, title: todo.title, completed: todo.completed }))
  });
  return { listsQuery, tasks };
}
