import React, { useState } from 'react';
import api from '../api/axios';
import Avatar from './Avatar';

export default function InviteMemberModal({ projectId, members, onClose, onInvited }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const { data } = await api.post(`/projects/${projectId}/members`, { email });
      onInvited(data.member);
      setSuccess(`${data.member.name} was added to the project.`);
      setEmail('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to invite member.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Project members</h2>

        <div className="space-y-2 mb-5 max-h-48 overflow-y-auto">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-1">
              <Avatar name={m.name} color={m.avatar_color} size={30} />
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-700">{m.name}</p>
                <p className="text-xs text-slate-400">{m.email}</p>
              </div>
              <span className="text-[10px] uppercase font-semibold text-slate-400">{m.role}</span>
            </div>
          ))}
        </div>

        <hr className="mb-4 border-slate-100" />

        <h3 className="text-sm font-semibold text-slate-700 mb-2">Invite a teammate</h3>
        {error && (
          <div className="bg-red-50 text-red-600 text-sm rounded-lg px-3 py-2 mb-3">{error}</div>
        )}
        {success && (
          <div className="bg-green-50 text-green-600 text-sm rounded-lg px-3 py-2 mb-3">{success}</div>
        )}
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 text-sm rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white font-medium transition"
          >
            {loading ? 'Inviting…' : 'Invite'}
          </button>
        </form>
        <p className="text-xs text-slate-400 mt-2">
          The teammate must already have a ProjectNext account with this email.
        </p>

        <div className="flex justify-end mt-5">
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
