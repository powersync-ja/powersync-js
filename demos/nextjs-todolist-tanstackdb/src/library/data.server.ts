import 'core-js/actual/map/get-or-insert-computed.js';
import type { TodoAction } from './TodoAction';
import pg from 'pg';
import { DbClient } from '@tanstack/db';
import { createQueries } from './powersync/Queries';
import { PowerSyncClient } from '@tanstack/powersync-direct-db-collection';
import { endpoint } from './powersync/PowerSync';
import { createToken } from './token.server';

const pool = new pg.Pool({ connectionString: 'postgres://postgres:demo@127.0.0.1:55442/postgres' });

export async function snapshot(
  id: string,
  { includeLists = false, mode = 'eager' }: { includeLists?: boolean; mode?: string } = {}
) {
  const db = new DbClient({ runtime: 'server' });
  const client = new PowerSyncClient({ endpoint, getToken: createToken });
  const { listsQuery, tasks } = createQueries({ client, mode: mode === 'on-demand' ? 'on-demand' : 'eager' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('PowerSync server read timed out')), 5000);
    });
    await Promise.race([
      timeout,
      Promise.all([includeLists && db.preloadLiveQuery(listsQuery), db.preloadLiveQuery(tasks(id))])
    ]);
    return db.dehydrate({ shouldDehydrateCollection: () => false });
  } finally {
    clearTimeout(timer);
    await db.cleanup();
  }
}

function validName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 120;
}

export async function writeTask(request: Request) {
  if (request.headers.get('content-type') !== 'application/json') return new Response(null, { status: 415 });
  const action: TodoAction = await request.json().catch(() => null);
  if (!action || typeof action !== 'object') return new Response(null, { status: 400 });
  if (action.type === 'createList' && validName(action.name)) {
    await pool.query('INSERT INTO lists(id,name) VALUES (gen_random_uuid()::text,$1)', [action.name.trim()]);
  } else if (action.type === 'createTodo' && validName(action.title) && typeof action.listId === 'string') {
    await pool.query('INSERT INTO todos(list_id,title) VALUES ($1,$2)', [action.listId, action.title.trim()]);
  } else if ('id' in action && typeof action.id === 'string') {
    switch (action.type) {
      case 'deleteList':
        await pool.query('WITH removed AS (DELETE FROM todos WHERE list_id=$1) DELETE FROM lists WHERE id=$1', [
          action.id
        ]);
        break;
      case 'deleteTodo':
        await pool.query('DELETE FROM todos WHERE id=$1', [action.id]);
        break;
      case 'toggleTodo':
        await pool.query('UPDATE todos SET completed=1-completed WHERE id=$1', [action.id]);
        break;
      default:
        return new Response(null, { status: 400 });
    }
  } else return new Response(null, { status: 400 });
  return new Response(null, { status: 204 });
}

export async function loadList(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id');
  if (!id) return new Response(null, { status: 400 });
  return Response.json(await snapshot(id, { mode: params.get('mode') ?? undefined }), {
    headers: { 'Cache-Control': 'no-store' }
  });
}
