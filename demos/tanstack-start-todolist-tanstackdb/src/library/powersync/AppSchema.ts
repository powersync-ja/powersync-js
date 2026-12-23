export type ListRecord = {
  id: string;
  name: string;
};

export type TodoRecord = {
  id: string;
  list_id: string;
  title: string;
  completed: number;
};

export type AppSchema = {
  lists: ListRecord;
  todos: TodoRecord;
};
