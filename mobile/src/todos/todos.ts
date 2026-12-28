export type Todo = {
  id: string;
  title: string;
  done: boolean;
};

// 아래 함수들은 받은 배열을 고치지 않고 새 배열을 돌려준다.
// React는 배열이 새것으로 바뀌어야 화면을 다시 그린다.

export function addTodo(todos: Todo[], id: string, title: string): Todo[] {
  const trimmed = title.trim();
  if (trimmed === '') return todos;
  return [{ id, title: trimmed, done: false }, ...todos];
}

export function toggleTodo(todos: Todo[], id: string): Todo[] {
  return todos.map((todo) => (todo.id === id ? { ...todo, done: !todo.done } : todo));
}

export function removeTodo(todos: Todo[], id: string): Todo[] {
  return todos.filter((todo) => todo.id !== id);
}
