import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import api from '../api/axios';
import Navbar from '../components/Navbar.jsx';
import ListColumn from '../components/ListColumn.jsx';
import TaskModal from '../components/TaskModal.jsx';
import InviteMemberModal from '../components/InviteMemberModal.jsx';
import Avatar from '../components/Avatar.jsx';
import { useSocket } from '../context/SocketContext';

export default function ProjectBoard() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [lists, setLists] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [showInvite, setShowInvite] = useState(false);
  const [addingList, setAddingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [draggedTask, setDraggedTask] = useState(null);
  const { socket, joinProject, leaveProject } = useSocket();
  const navigate = useNavigate();

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/projects/${projectId}`);
      setProject(data.project);
      setLists(data.lists);
      setTasks(data.tasks);
      setMembers(data.members);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load project.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  // Join/leave the project's real-time room
  useEffect(() => {
    joinProject(projectId);
    return () => leaveProject(projectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, socket]);

  // Real-time listeners
  useEffect(() => {
    if (!socket) return;

    const onTaskCreated = (task) => setTasks((prev) => [...prev, task]);
    const onTaskUpdated = (task) =>
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
    const onTaskDeleted = ({ id }) => setTasks((prev) => prev.filter((t) => t.id !== id));
    const onListCreated = (list) => setLists((prev) => [...prev, list]);
    const onListUpdated = (list) =>
      setLists((prev) => prev.map((l) => (l.id === list.id ? list : l)));
    const onListDeleted = ({ id }) => setLists((prev) => prev.filter((l) => l.id !== id));
    const onMemberAdded = (member) =>
      setMembers((prev) => (prev.some((m) => m.id === member.id) ? prev : [...prev, member]));
    const onMemberRemoved = ({ userId }) =>
      setMembers((prev) => prev.filter((m) => m.id !== userId));

    socket.on('task:created', onTaskCreated);
    socket.on('task:updated', onTaskUpdated);
    socket.on('task:deleted', onTaskDeleted);
    socket.on('list:created', onListCreated);
    socket.on('list:updated', onListUpdated);
    socket.on('list:deleted', onListDeleted);
    socket.on('member:added', onMemberAdded);
    socket.on('member:removed', onMemberRemoved);

    return () => {
      socket.off('task:created', onTaskCreated);
      socket.off('task:updated', onTaskUpdated);
      socket.off('task:deleted', onTaskDeleted);
      socket.off('list:created', onListCreated);
      socket.off('list:updated', onListUpdated);
      socket.off('list:deleted', onListDeleted);
      socket.off('member:added', onMemberAdded);
      socket.off('member:removed', onMemberRemoved);
    };
  }, [socket]);

  async function handleAddList(e) {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    const { data } = await api.post(`/projects/${projectId}/lists`, { title: newListTitle.trim() });
    setLists((prev) => (prev.some((l) => l.id === data.list.id) ? prev : [...prev, data.list]));
    setNewListTitle('');
    setAddingList(false);
  }

  async function handleDeleteList(listId) {
    if (!window.confirm('Delete this list and all its tasks?')) return;
    await api.delete(`/projects/lists/${listId}`);
    setLists((prev) => prev.filter((l) => l.id !== listId));
    setTasks((prev) => prev.filter((t) => t.list_id !== listId));
  }

  async function handleAddTask(listId, title) {
    const { data } = await api.post('/tasks', { listId, title });
    setTasks((prev) => (prev.some((t) => t.id === data.task.id) ? prev : [...prev, data.task]));
  }

  function handleDragStart(e, task) {
    setDraggedTask(task);
    e.dataTransfer.effectAllowed = 'move';
  }

  async function handleDropTask(e, listId) {
    e.preventDefault();
    if (!draggedTask || draggedTask.list_id === listId) {
      setDraggedTask(null);
      return;
    }
    const taskId = draggedTask.id;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, list_id: listId } : t)));
    setDraggedTask(null);
    try {
      await api.patch(`/tasks/${taskId}`, { listId });
    } catch {
      loadBoard(); // revert on failure
    }
  }

  function handleTaskUpdated(updatedTask) {
    setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
    setSelectedTask(updatedTask);
  }

  function handleTaskDeleted(taskId) {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setSelectedTask(null);
  }

  if (loading) {
    return (
      <div className="h-screen flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center text-slate-400">Loading board…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
          <p>{error}</p>
          <Link to="/dashboard" className="text-brand-600 hover:underline text-sm">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <div>
          <Link to="/dashboard" className="text-xs text-slate-400 hover:text-brand-600 transition">
            ← All projects
          </Link>
          <h1 className="text-xl font-bold text-slate-800">{project.name}</h1>
          {project.description && (
            <p className="text-sm text-slate-500 mt-0.5">{project.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {members.slice(0, 5).map((m) => (
              <div key={m.id} className="ring-2 ring-white rounded-full">
                <Avatar name={m.name} color={m.avatar_color} size={32} />
              </div>
            ))}
          </div>
          <button
            onClick={() => setShowInvite(true)}
            className="text-sm border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-lg text-slate-600 transition"
          >
            + Invite
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto p-6">
        <div className="flex gap-4 h-full items-start">
          {lists
            .sort((a, b) => a.position - b.position)
            .map((list) => (
              <ListColumn
                key={list.id}
                list={list}
                tasks={tasks.filter((t) => t.list_id === list.id).sort((a, b) => a.position - b.position)}
                onDragStart={handleDragStart}
                onDropTask={handleDropTask}
                onTaskClick={setSelectedTask}
                onAddTask={handleAddTask}
                onDeleteList={handleDeleteList}
              />
            ))}

          <div className="w-72 shrink-0">
            {addingList ? (
              <form onSubmit={handleAddList} className="bg-slate-100 rounded-2xl p-3">
                <input
                  autoFocus
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  placeholder="List title…"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    type="submit"
                    className="text-sm bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg transition"
                  >
                    Add list
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingList(false)}
                    className="text-sm text-slate-500 px-3 py-1.5 rounded-lg hover:bg-slate-200 transition"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setAddingList(true)}
                className="w-full text-sm text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-2xl px-3 py-3 text-left transition"
              >
                + Add another list
              </button>
            )}
          </div>
        </div>
      </div>

      {selectedTask && (
        <TaskModal
          task={selectedTask}
          members={members}
          onClose={() => setSelectedTask(null)}
          onUpdated={handleTaskUpdated}
          onDeleted={handleTaskDeleted}
        />
      )}

      {showInvite && (
        <InviteMemberModal
          projectId={projectId}
          members={members}
          onClose={() => setShowInvite(false)}
          onInvited={(member) =>
            setMembers((prev) => (prev.some((m) => m.id === member.id) ? prev : [...prev, member]))
          }
        />
      )}
    </div>
  );
}
