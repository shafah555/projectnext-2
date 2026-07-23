import React from 'react';
import Avatar from './Avatar';

const priorityStyles = {
  low: 'bg-slate-100 text-slate-500',
  medium: 'bg-amber-50 text-amber-600',
  high: 'bg-red-50 text-red-600',
};

export default function TaskCard({ task, onClick, onDragStart }) {
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, task)}
      onClick={onClick}
      className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm hover:shadow-md hover:border-brand-200 cursor-pointer transition group"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-slate-700 group-hover:text-brand-600 transition">
          {task.title}
        </p>
      </div>
      <div className="flex items-center justify-between">
        <span
          className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
            priorityStyles[task.priority] || priorityStyles.medium
          }`}
        >
          {task.priority}
        </span>
        {task.assignee_name ? (
          <Avatar name={task.assignee_name} color={task.assignee_color} size={24} />
        ) : (
          <span className="text-slate-300 text-xs">Unassigned</span>
        )}
      </div>
      {task.due_date && (
        <p className="text-[11px] text-slate-400 mt-2">
          Due {new Date(task.due_date).toLocaleDateString()}
        </p>
      )}
    </div>
  );
}
