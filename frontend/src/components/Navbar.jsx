import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import Avatar from './Avatar';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();

  return (
    <nav className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0">
      <Link to="/dashboard" className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white font-bold">
          P
        </div>
        <span className="font-semibold text-slate-800 text-lg">ProjectNext</span>
      </Link>

      <div className="flex items-center gap-4">
        <span
          className={`text-xs px-2 py-1 rounded-full ${
            connected ? 'bg-green-50 text-green-600' : 'bg-slate-100 text-slate-400'
          }`}
          title="Real-time connection status"
        >
          {connected ? '● Live' : '○ Offline'}
        </span>
        <NotificationBell />
        {user && <Avatar name={user.name} color={user.avatarColor} size={34} />}
        <button
          onClick={logout}
          className="text-sm text-slate-500 hover:text-slate-800 transition"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
