'use client';

import { useState } from 'react';
import { DbClient, DbProvider } from '@tanstack/react-db';
import { TodoListsWidget, type TodoListsProps } from '@/components/widgets/TodoListsWidget';

import type { DehydratedDbState } from '@tanstack/db';

export default function SystemProvider({ state, mode, hold }: TodoListsProps & { state: DehydratedDbState }) {
  const [db] = useState(() => {
    const client = new DbClient();
    client.hydrate(state);
    return client;
  });
  return (
    <DbProvider client={db}>
      <TodoListsWidget mode={mode} hold={hold} />
    </DbProvider>
  );
}
