import { useStudentText } from '../../../i18n/useStudentText';
import React, { useState } from 'react';
import { CheckCircle2, Edit3, ListTodo, Plus, Trash2, X } from 'lucide-react';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import type { ToDoTask } from '../../../types/student';

export const PersonalTodoPanel: React.FC = () => {
  const ui = useStudentText();
  const { todos, addTodo, editTodo, toggleTodo, deleteTodo, tasksReady, tasksBusy, taskError, refreshTasks } = useStudentPortal();

  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newText, setNewText] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [newCategory, setNewCategory] = useState('General Academic');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const pendingCount = todos.filter((t) => !t.completed).length;
  const completedCount = todos.filter((t) => t.completed).length;

  const visibleTodos = todos.filter((t) => {
    if (filter === 'pending') return !t.completed;
    if (filter === 'completed') return t.completed;
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    if (!await addTodo(newText.trim(), newDueDate, newPriority, newCategory.trim() || 'General Academic')) return;
    setNewText('');
    setNewDueDate('');
    setNewPriority('medium');
    setShowAdd(false);
  };

  const startEdit = (task: ToDoTask) => {
    setEditingId(task.id);
    setEditText(task.text);
    setEditDueDate(task.dueDate || '');
    setEditPriority(task.priority);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editText.trim()) return;
    if (!await editTodo(editingId, {
      text: editText.trim(),
      dueDate: editDueDate,
      priority: editPriority,
    })) return;
    setEditingId(null);
  };

  return (
    <fieldset disabled={tasksBusy} className="min-w-0 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-left">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-emerald-400" />
            <span>{ui("Personal To-do List")}</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {ui("Private to your account ·")} {pendingCount} {ui('pending')}, {completedCount} {ui("completed")}
          </p>
        </div>
        <button
          type="button"
          disabled={!tasksReady}
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          {showAdd ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showAdd ? ui('Cancel') : ui('Add Task')}</span>
        </button>
      </div>

      <div className="text-xs text-slate-300" aria-live="polite">
        {tasksBusy ? ui('Syncing tasks?') : <button type="button" className="text-teal-300 underline" onClick={refreshTasks}>{ui("Refresh tasks")}</button>}
        {taskError && <p role="alert" className="mt-1 text-rose-300">{taskError}</p>}
      </div>
      <div className="flex items-center gap-1.5 text-xs">
        {(
          [
            { id: 'all', label: `All (${todos.length})` },
            { id: 'pending', label: `Pending (${pendingCount})` },
            { id: 'completed', label: `Completed (${completedCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {ui(tab.label)}
          </button>
        ))}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs"
        >
          <input
            type="text"
            required
            placeholder={ui("Task title (e.g. Review Unit 3 field notes)")}
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white outline-none focus:border-emerald-500"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 outline-none focus:border-emerald-500"
              title={ui("Optional due date")}
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 outline-none"
            >
              <option value="low">{ui("Low Priority")}</option>
              <option value="medium">{ui("Medium Priority")}</option>
              <option value="high">{ui("High Priority")}</option>
            </select>
            <input
              type="text"
              placeholder={ui("Category")}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
            >
              {ui("Save Task")}
            </button>
          </div>
        </form>
      )}

      {visibleTodos.length === 0 ? (
        <div className="p-6 rounded-xl bg-slate-950 border border-slate-800/80 text-center text-xs text-slate-500">
          {!tasksReady ? (tasksBusy ? ui('Loading your tasks?') : ui('Task list unavailable. Refresh to retry.')) : todos.length === 0
            ? ui('No personal tasks yet. Click "Add Task" to create your private study checklist.')
            : ui('No tasks match this filter.')}
        </div>
      ) : (
        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {visibleTodos.map((task) => {
            const isEditing = editingId === task.id;
            return (
              <div
                key={task.id}
                className={`p-3 rounded-xl border transition-all ${
                  task.completed
                    ? 'bg-slate-950/60 border-slate-800/60 opacity-75'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                }`}
              >
                {isEditing ? (
                  <form onSubmit={saveEdit} className="space-y-2 text-xs">
                    <input
                      type="text"
                      required
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                      />
                      <select
                        value={editPriority}
                        onChange={(e) =>
                          setEditPriority(e.target.value as 'low' | 'medium' | 'high')
                        }
                        className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                      >
                        <option value="low">{ui("Low")}</option>
                        <option value="medium">{ui("Medium")}</option>
                        <option value="high">{ui("High")}</option>
                      </select>
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold ml-auto"
                      >
                        {ui("Save")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300"
                      >
                        {ui("Cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleTodo(task.id)}
                      className="mt-0.5 text-slate-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                      title={task.completed ? ui('Mark as pending') : ui('Mark as completed')}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 ${
                          task.completed ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-xs font-medium ${
                          task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {task.text}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 mt-1">
                        {task.dueDate && <span>{ui("Due:")} {task.dueDate}</span>}
                        <span className="capitalize">{task.priority}</span>
                        {task.category && <span>• {task.category}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        className="p-1 rounded text-slate-500 hover:text-amber-400 cursor-pointer"
                        title={ui("Edit task")}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTodo(task.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                        title={ui("Delete task")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </fieldset>
  );
};
