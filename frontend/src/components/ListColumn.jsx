import React, { useState } from 'react';
import TaskCard from './TaskCard.jsx';

export default function ListColumn({
  list,
  tasks,
  onDragStart,
  onDropTask,
  onTaskClick,
  onAddTask,
  onDeleteList,
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [dragOver, setDragOver] = useState(false);

  async function submitTask(e) {
    e.preventDefault();
    if (!title.trim()) return;
    await onAddTask(list.id, title.trim());
    setTitle('');
    setAdding(false);
  }

  return (
    <div
      className={`flex flex-col w-72 shrink-0 bg-slate-100 rounded-2xl p-3 h-fit max-h-full transition ${
        dragOver ? 'ring-2 ring-brand-400' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        setDragOver(false);
        onDropTask(e, list.id);
      }}
    >
      <div className="flex items-center justify-between px-1 mb-3">
        <h3 className="text-sm font-semibold text-slate-700">
          {list.title} <span className="text-slate-400 font-normal">({tasks.length})</span>
        </h3>
        <button
          onClick={() => onDeleteList(list.id)}
          className="text-slate-300 hover:text-red-500 text-xs transition"
          title="Delete list"
        >
          ✕
        </button>
      </div>

      <div className="space-y-2 overflow-y-auto pr-0.5" style={{ maxHeight: '65vh' }}>
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            onDragStart={onDragStart}
            onClick={() => onTaskClick(task)}
          />
        ))}
      </div>

      {adding ? (
        <form onSubmit={submitTask} className="mt-2">
          <textarea
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitTask(e);
              }
            }}
            placeholder="Task title…"
            rows={2}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
          />
          <div className="flex gap-2 mt-2">
            <button
              type="submit"
              className="text-sm bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg transition"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setTitle('');
              }}
              className="text-sm text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-200 transition"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="mt-2 text-sm text-slate-500 hover:bg-slate-200 rounded-lg px-2 py-2 text-left transition"
        >
          + Add a task
        </button>
      )}
    </div>
  );
}
