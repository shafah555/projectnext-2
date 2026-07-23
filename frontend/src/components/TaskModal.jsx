import React, { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import api from '../api/axios';
import Avatar from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function TaskModal({ task, members, onClose, onUpdated, onDeleted }) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [priority, setPriority] = useState(task.priority);
  const [assigneeId, setAssigneeId] = useState(task.assignee_id || '');
  const [dueDate, setDueDate] = useState(task.due_date ? task.due_date.slice(0, 10) : '');
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [savingField, setSavingField] = useState('');
  const { user } = useAuth();
  const { socket } = useSocket();

  useEffect(() => {
    loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  useEffect(() => {
    if (!socket) return;
    function handleNewComment(comment) {
      if (comment.taskId === task.id) {
        setComments((prev) => [...prev, comment]);
      }
    }
    function handleDeletedComment({ taskId, id }) {
      if (taskId === task.id) {
        setComments((prev) => prev.filter((c) => c.id !== id));
      }
    }
    socket.on('comment:created', handleNewComment);
    socket.on('comment:deleted', handleDeletedComment);
    return () => {
      socket.off('comment:created', handleNewComment);
      socket.off('comment:deleted', handleDeletedComment);
    };
  }, [socket, task.id]);

  async function loadComments() {
    const { data } = await api.get(`/tasks/${task.id}/comments`);
    setComments(data.comments);
  }

  async function saveField(field, value) {
    setSavingField(field);
    try {
      const payload = { [field]: value === '' ? null : value };
      const { data } = await api.patch(`/tasks/${task.id}`, payload);
      onUpdated(data.task);
    } finally {
      setSavingField('');
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    if (!newComment.trim()) return;
    const content = newComment;
    setNewComment('');
    const { data } = await api.post(`/tasks/${task.id}/comments`, { content });
    // Add locally too (socket event will also arrive but for the sender it's fine to dedupe by id)
    setComments((prev) => (prev.some((c) => c.id === data.comment.id) ? prev : [...prev, data.comment]));
  }

  async function handleDelete() {
    if (!window.confirm('Delete this task permanently?')) return;
    await api.delete(`/tasks/${task.id}`);
    onDeleted(task.id);
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-100">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== task.title && saveField('title', title)}
            className="w-full text-lg font-semibold text-slate-800 focus:outline-none focus:bg-slate-50 rounded-lg px-2 py-1 -mx-2"
          />
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="sm:col-span-2 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
                Description
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => saveField('description', description)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
                placeholder="Add a more detailed description…"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-2">
                Comments ({comments.length})
              </label>
              <div className="space-y-3 mb-3 max-h-56 overflow-y-auto pr-1">
                {comments.map((c) => (
                  <div key={c.id} className="flex gap-2">
                    <Avatar name={c.author_name} color={c.author_color} size={28} />
                    <div className="flex-1 bg-slate-50 rounded-lg px-3 py-2">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs font-semibold text-slate-700">{c.author_name}</span>
                        <span className="text-[10px] text-slate-400">
                          {formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-0.5 whitespace-pre-wrap">{c.content}</p>
                    </div>
                  </div>
                ))}
                {comments.length === 0 && (
                  <p className="text-sm text-slate-400">No comments yet. Start the discussion!</p>
                )}
              </div>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <Avatar name={user?.name} color={user?.avatarColor} size={28} />
                <input
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment…"
                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <button
                  type="submit"
                  className="px-3 py-2 text-sm rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-medium transition"
                >
                  Send
                </button>
              </form>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
                Assignee
              </label>
              <select
                value={assigneeId}
                onChange={(e) => {
                  setAssigneeId(e.target.value);
                  saveField('assigneeId', e.target.value);
                }}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => {
                  setPriority(e.target.value);
                  saveField('priority', e.target.value);
                }}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
                Due date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  saveField('dueDate', e.target.value);
                }}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {savingField && <p className="text-xs text-slate-400">Saving {savingField}…</p>}

            <button
              onClick={handleDelete}
              className="w-full text-sm text-red-500 hover:bg-red-50 rounded-lg py-2 transition"
            >
              Delete task
            </button>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-lg text-slate-600 hover:bg-slate-100 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
