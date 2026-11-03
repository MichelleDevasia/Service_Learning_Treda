import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Plus,
  CheckCircle2,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { AcademicEvent } from '../../../types/student';
import { useStudentPortal } from '../../../context/StudentPortalContext';

export const AcademicCalendarView: React.FC = () => {
  const { calendarEvents, todos, addTodo, toggleTodo, deleteTodo } = useStudentPortal();

  const [currentView, setCurrentView] = useState<'month' | 'week' | 'day'>('month');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedEvent, setSelectedEvent] = useState<AcademicEvent | null>(null);

  // New To-Do Form State
  const [showAddTodo, setShowAddTodo] = useState(false);
  const [newTodoText, setNewTodoText] = useState('');
  const [newTodoDueDate, setNewTodoDueDate] = useState('');
  const [newTodoPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [newTodoCategory, setNewTodoCategory] = useState('MSW 201');

  const filteredEvents = calendarEvents.filter((evt) => {
    if (selectedCategory === 'all') return true;
    return evt.category === selectedCategory;
  });

  const handleAddTodoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTodoText.trim()) return;
    addTodo(newTodoText.trim(), newTodoDueDate || '2026-11-10', newTodoPriority, newTodoCategory);
    setNewTodoText('');
    setNewTodoDueDate('');
    setShowAddTodo(false);
  };

  const categoryMeta: Record<
    string,
    { label: string; bg: string; text: string; border: string; dot: string }
  > = {
    class: { label: 'Class Timetable', bg: 'bg-emerald-950/40', text: 'text-emerald-300', border: 'border-emerald-800/60', dot: 'bg-emerald-400' },
    assignment: { label: 'Assignment Due', bg: 'bg-amber-950/40', text: 'text-amber-300', border: 'border-amber-800/60', dot: 'bg-amber-400' },
    exam: { label: 'Examination', bg: 'bg-rose-950/40', text: 'text-rose-300', border: 'border-rose-800/60', dot: 'bg-rose-400' },
    holiday: { label: 'Holiday', bg: 'bg-purple-950/40', text: 'text-purple-300', border: 'border-purple-800/60', dot: 'bg-purple-400' },
    announcement: { label: 'Announcement', bg: 'bg-blue-950/40', text: 'text-blue-300', border: 'border-blue-800/60', dot: 'bg-blue-400' },
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header with View Controls & Category Chips */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Academic Timetable & Schedule Calendar
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Synchronized schedule for MSW classes, assignment submissions, exams, and personal to-dos.
          </p>
        </div>

        {/* View Switcher (Month / Week / Day) */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start md:self-auto">
          {(['month', 'week', 'day'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setCurrentView(view)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                currentView === view
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {view}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1 rounded-xl border transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-slate-800 border-slate-600 text-white font-semibold'
              : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          All Events ({calendarEvents.length})
        </button>
        {Object.entries(categoryMeta).map(([catKey, meta]) => (
          <button
            key={catKey}
            onClick={() => setSelectedCategory(catKey)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border transition-colors cursor-pointer ${
              selectedCategory === catKey
                ? `${meta.bg} ${meta.border} ${meta.text} font-semibold`
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
            <span>{meta.label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Calendar Events List / Grid */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              November 2026 Academic Events
            </span>
            <div className="flex items-center gap-1 text-slate-400 text-xs">
              <button className="p-1 rounded hover:bg-slate-800 cursor-pointer">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-200">November 2026</span>
              <button className="p-1 rounded hover:bg-slate-800 cursor-pointer">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredEvents.map((event) => {
              const meta = categoryMeta[event.category] || categoryMeta.class;
              return (
                <div
                  key={event.id}
                  onClick={() => setSelectedEvent(event)}
                  className={`p-4 rounded-xl border ${meta.border} ${meta.bg} hover:border-slate-600 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${meta.text}`}>
                        {meta.label}
                      </span>
                      {event.subjectCode && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-slate-900 text-slate-300">
                          {event.subjectCode}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">
                      {event.title}
                    </h3>
                    <p className="text-xs text-slate-300 line-clamp-1">
                      {event.description}
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end text-xs text-slate-400 shrink-0">
                    <div className="flex items-center gap-1 font-semibold text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{event.time}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 mt-0.5">{event.date}</span>
                    {event.location && (
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" /> {event.location}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sidebar: Personal Academic To-Do List */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-left">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Personal To-Do List</h3>
                <span className="text-[11px] text-slate-400">
                  {todos.filter((t) => t.completed).length} of {todos.length} tasks completed
                </span>
              </div>
              <button
                onClick={() => setShowAddTodo(!showAddTodo)}
                className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                title="Add Personal Task"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Add To-Do Form */}
            {showAddTodo && (
              <form onSubmit={handleAddTodoSubmit} className="mt-3 p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <input
                  type="text"
                  placeholder="Task title..."
                  value={newTodoText}
                  onChange={(e) => setNewTodoText(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={newTodoDueDate}
                    onChange={(e) => setNewTodoDueDate(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 focus:outline-none"
                  />
                  <select
                    value={newTodoCategory}
                    onChange={(e) => setNewTodoCategory(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 focus:outline-none"
                  >
                    <option value="MSW 201">MSW 201</option>
                    <option value="MSW 202">MSW 202</option>
                    <option value="MSW 204">MSW 204</option>
                    <option value="Fieldwork">Fieldwork</option>
                    <option value="Exam Prep">Exam Prep</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddTodo(false)}
                    className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                  >
                    Add Task
                  </button>
                </div>
              </form>
            )}

            {/* To-Do Items List */}
            <div className="mt-3 space-y-2">
              {todos.map((todo) => (
                <div
                  key={todo.id}
                  className={`p-2.5 rounded-xl border transition-all flex items-start justify-between gap-2.5 ${
                    todo.completed
                      ? 'bg-slate-950/40 border-slate-850 opacity-60'
                      : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => toggleTodo(todo.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-400 cursor-pointer shrink-0"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 ${todo.completed ? 'text-emerald-500 fill-emerald-500/20' : ''}`}
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <span
                      className={`block text-xs leading-snug ${
                        todo.completed ? 'line-through text-slate-500' : 'text-slate-200 font-medium'
                      }`}
                    >
                      {todo.text}
                    </span>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1">
                      <span className="font-mono text-emerald-400">{todo.category}</span>
                      <span>•</span>
                      <span>Due {todo.dueDate}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => deleteTodo(todo.id)}
                    className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer shrink-0"
                    title="Delete task"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setSelectedEvent(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-block mb-2">
              {selectedEvent.category.toUpperCase()} • {selectedEvent.subjectCode || 'ACADEMIC'}
            </span>

            <h3 className="text-base font-bold text-white mb-2">
              {selectedEvent.title}
            </h3>

            <div className="space-y-2 py-3 border-y border-slate-800 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>{selectedEvent.date} ({selectedEvent.time})</span>
              </div>
              {selectedEvent.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  <span>{selectedEvent.location}</span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-300 mt-3 leading-relaxed">
              {selectedEvent.description}
            </p>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
