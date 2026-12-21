import React, { useState } from 'react';
import { Loader2, Users } from 'lucide-react';
import { traccarGetDeviceUsers } from '../../services/traccarApi';

export default function DeviceUsersCell({ deviceId, onManageLinks }) {
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleLoadUsers = async (e) => {
    if (e) e.stopPropagation();
    setLoading(true);
    setError(null);
    try {
      const res = await traccarGetDeviceUsers(deviceId);
      setUsers(Array.isArray(res) ? res : []);
    } catch (err) {
      setError('Failed');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
        <span>Loading...</span>
      </span>
    );
  }

  if (error) {
    return (
      <button
        type="button"
        onClick={handleLoadUsers}
        className="text-xs text-rose-500 hover:underline font-semibold"
      >
        Retry
      </button>
    );
  }

  if (users !== null) {
    if (users.length === 0) {
      return (
        <span
          onClick={onManageLinks}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-400 dark:text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer transition-colors"
          title="Click to assign users"
        >
          <Users className="w-3 h-3" />
          <span>Assign</span>
        </span>
      );
    }

    const names = users.map(u => u.name || u.email || `#${u.id}`).join(', ');
    return (
      <span
        onClick={onManageLinks}
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-100 dark:border-sky-900/40 cursor-pointer hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors max-w-[170px]"
        title={`Assigned users: ${names}. Click to edit.`}
      >
        <Users className="w-3 h-3 shrink-0 text-sky-500" />
        <span className="truncate">{users.length === 1 ? (users[0].name || users[0].email || `#${users[0].id}`) : `${users.length} Users`}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLoadUsers}
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-300 dark:hover:border-sky-700 transition-colors shadow-2xs"
    >
      <Users className="w-3 h-3 text-slate-400" />
      <span>Show</span>
    </button>
  );
}
