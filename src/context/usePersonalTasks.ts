import { useEffect, useRef, useState } from 'react';
import { authService } from '../services/authService';
import { INITIAL_STUDENT_TODOS } from '../data/studentData';
import type { ToDoTask } from '../types/student';

const root = '/api/v1/student/tasks';
type Fields = Omit<ToDoTask, 'id'>;

export function usePersonalTasks(owner: string | null, key: string, connected: boolean) {
  const [state, setState] = useState({ key: '', rows: [] as ToDoTask[] });
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const writing = useRef(false);
  const generation = useRef(0);
  const todos = state.key === key ? state.rows : [];

  useEffect(() => {
    const current = ++generation.current;
    const load = async () => {
      setBusy(true);
      setError('');
      try {
        if (connected && !owner) throw new Error('Sign in to view your tasks.');
        const saved = localStorage.getItem(key);
        let rows: ToDoTask[];
        if (!connected) rows = saved ? JSON.parse(saved) : INITIAL_STUDENT_TODOS;
        else if (saved) {
          rows = await authService.request<ToDoTask[]>(root + '/import?account=' + owner, { method: 'POST', body: saved });
          if (current !== generation.current) return;
          if (localStorage.getItem(key) === saved) localStorage.removeItem(key);
          window.dispatchEvent(new Event('treda-inbox'));
        } else rows = await authService.request<ToDoTask[]>(root);
        if (current === generation.current) setState({ key, rows });
      } catch {
        if (current === generation.current) setError('Unable to load or transfer tasks. Any browser copy has been preserved. Please retry.');
      } finally {
        if (current === generation.current) setBusy(false);
      }
    };
    void load();
    return () => { generation.current++; };
  }, [key, owner, connected, revision]);

  async function save(id: string | null, fields?: Fields) {
    if (busy || writing.current || state.key !== key) return false;
    const current = generation.current;
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      const result = connected ? await authService.request<ToDoTask>(root + (id ? '/' + id : ''), {
        method: !id ? 'POST' : fields ? 'PUT' : 'DELETE', body: JSON.stringify(fields),
      }) : { id: id || 'todo_' + Date.now(), ...fields! };
      if (current !== generation.current) return false;
      const rows = !id ? [result, ...todos] : fields ? todos.map(t => t.id === id ? result : t) : todos.filter(t => t.id !== id);
      if (!connected) localStorage.setItem(key, JSON.stringify(rows));
      setState({ key, rows });
      if (connected) window.dispatchEvent(new Event('treda-inbox'));
      return true;
    } catch (e) {
      if (current === generation.current) setError(e instanceof Error ? e.message : 'Unable to save task.');
      return false;
    } finally {
      writing.current = false;
      if (current === generation.current) setBusy(false);
    }
  }

  function update(id: string, changes: Partial<Fields>) {
    const row = todos.find(t => t.id === id);
    if (!row) return Promise.resolve(false);
    const { text, priority, category, dueDate, completed } = row;
    return save(id, { text, priority, category, dueDate, completed, ...changes });
  }

  return {
    todos, tasksReady: state.key === key, taskError: error, tasksBusy: busy, refreshTasks: () => refresh(v => v + 1),
    addTodo: (text: string, dueDate: string, priority: Fields['priority'], category: string) =>
      save(null, { text, dueDate, priority, category, completed: false }),
    editTodo: update,
    toggleTodo: (id: string) => update(id, { completed: !todos.find(t => t.id === id)?.completed }),
    deleteTodo: (id: string) => save(id),
  };
}
