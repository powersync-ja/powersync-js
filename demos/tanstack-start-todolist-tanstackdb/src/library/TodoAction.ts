export type TodoAction =
  | { type: 'createList'; name: string }
  | { type: 'deleteList'; id: string }
  | { type: 'createTodo'; listId: string; title: string }
  | { type: 'toggleTodo'; id: string }
  | { type: 'deleteTodo'; id: string };
