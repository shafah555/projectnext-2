import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import Navbar from '../components/Navbar.jsx';
import CreateProjectModal from '../components/CreateProjectModal.jsx';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadProjects();
  }, []);

  async function loadProjects() {
    setLoading(true);
    try {
      const { data } = await api.get('/projects');
      setProjects(data.projects);
    } finally {
      setLoading(false);
    }
  }

  function handleCreated(project) {
    setShowModal(false);
    setProjects((prev) => [{ ...project, role: 'owner', member_count: 1, task_count: 0 }, ...prev]);
    navigate(`/projects/${project.id}`);
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 overflow-y-auto bg-slate-50">
        <div className="max-w-6xl mx-auto px-6 py-10">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">
                Welcome back, {user?.name?.split(' ')[0]} 👋
              </h1>
              <p className="text-slate-500 text-sm mt-1">Here are your projects</p>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition"
            >
              + New Project
            </button>
          </div>

          {loading ? (
            <div className="text-slate-400 text-sm">Loading projects…</div>
          ) : projects.length === 0 ? (
            <div className="text-center py-24 bg-white rounded-2xl border border-dashed border-slate-200">
              <p className="text-slate-500 mb-4">You don't have any projects yet.</p>
              <button
                onClick={() => setShowModal(true)}
                className="bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition"
              >
                Create your first project
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md hover:border-brand-200 transition group"
                >
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-semibold text-slate-800 group-hover:text-brand-600 transition">
                      {p.name}
                    </h3>
                    <span className="text-[10px] uppercase font-semibold tracking-wide text-brand-600 bg-brand-50 px-2 py-1 rounded-full">
                      {p.role}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 line-clamp-2 mb-4 min-h-[2.5rem]">
                    {p.description || 'No description provided.'}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-slate-400">
                    <span>👥 {p.member_count} member{p.member_count == 1 ? '' : 's'}</span>
                    <span>📋 {p.task_count} task{p.task_count == 1 ? '' : 's'}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {showModal && (
        <CreateProjectModal onClose={() => setShowModal(false)} onCreated={handleCreated} />
      )}
    </div>
  );
}
