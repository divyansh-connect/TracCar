import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogIn,
  Download,
  Link2,
  RefreshCw,
  X,
  User as UserIcon
} from 'lucide-react';

import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { traccarGetUsers, traccarDeleteUser } from '../services/traccarApi';
import { exportToExcel } from '../utils/exportUtils';
import UserFormModal from './users/UserFormModal';
import UserConnectionsModal from './users/UserConnectionsModal';

/**
 * Format expiration date consistently as YYYY-MM-DD, or '-' if missing / invalid.
 */
function formatExpiration(expirationTime) {
  if (!expirationTime) return '-';
  try {
    const d = new Date(expirationTime);
    if (isNaN(d.getTime())) return '-';
    return d.toISOString().split('T')[0];
  } catch {
    return '-';
  }
}

export default function Clients({
  currentUser,
  onUsersChanged,
  onDeleteClient,
  onSwitchUser
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [switchingUserId, setSwitchingUserId] = useState(null);

  // Real Traccar Users State
  const [realUsers, setRealUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // Modals & Dialogs States
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [targetUser, setTargetUser] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [formUserId, setFormUserId] = useState(undefined); // undefined = closed, null = create, number = edit
  const [linkUser, setLinkUser] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    setFetchError(null);
    try {
      const users = await traccarGetUsers(true);
      setRealUsers(Array.isArray(users) ? users : []);
    } catch (err) {
      console.warn('[Users] Error fetching Traccar users:', err.message);
      setFetchError(err.message || 'Failed to fetch users from Traccar.');
      setRealUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleSwitchUserClick = async (userId, e) => {
    if (e) e.stopPropagation();
    if (!onSwitchUser) return;
    setSwitchingUserId(userId);
    try {
      await onSwitchUser(userId);
    } finally {
      setSwitchingUserId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return realUsers;

    return realUsers.filter((user) => {
      const nameStr = (user.name || '').toLowerCase();
      const emailStr = (user.email || '').toLowerCase();
      return nameStr.includes(term) || emailStr.includes(term);
    });
  }, [realUsers, searchTerm]);

  const handleOpenAdd = () => setFormUserId(null);

  const handleOpenEdit = (userId, e) => {
    if (e) e.stopPropagation();
    setFormUserId(userId);
  };

  const handleOpenLink = (user, e) => {
    if (e) e.stopPropagation();
    setLinkUser(user);
  };

  const handleUserSaved = async (saved, wasEdit) => {
    setFormUserId(undefined);
    setSuccessMsg(`User "${saved.name || saved.email}" ${wasEdit ? 'updated' : 'created'} successfully.`);
    await loadUsers();
    onUsersChanged?.();
  };

  const handleOpenDelete = (user, e) => {
    if (e) e.stopPropagation();
    setTargetUser(user);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!targetUser) return;
    setDeleting(true);
    try {
      if (onDeleteClient) {
        await onDeleteClient(targetUser.id);
      } else {
        await traccarDeleteUser(targetUser.id);
      }
      setSuccessMsg(`User "${targetUser.name || targetUser.email || targetUser.id}" deleted successfully.`);
      setIsDeleteOpen(false);
      setTargetUser(null);
      await loadUsers();
      onUsersChanged?.();
    } catch (err) {
      console.error('[Users] Delete user error:', err.message);
      setFetchError(`Failed to delete user: ${err.message}`);
      setIsDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    const exportData = filteredUsers.map((u) => ({
      Name: u.name || '-',
      Email: u.email || '-',
      Admin: u.administrator ? 'Yes' : 'No',
      Disabled: u.disabled ? 'Yes' : 'No',
      Expiration: formatExpiration(u.expirationTime)
    }));
    exportToExcel(exportData, 'Users_Report.xlsx', 'Users');
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Title & Action Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Users</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            Manage Traccar user accounts, permissions, and system access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadUsers}
            disabled={loadingUsers}
            title="Refresh users"
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loadingUsers ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={filteredUsers.length === 0}
            className="flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </Button>
          <Button size="sm" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add User
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-4 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search users by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-9 py-2 bg-slate-50 dark:bg-slate-800/50 border dark:border-slate-800 rounded-xl text-sm focus:outline-none focus:border-sky-500 transition-colors"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Showing <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredUsers.length}</span> of {realUsers.length} users
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-3.5 rounded-2xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {successMsg}
          </span>
          <button onClick={() => setSuccessMsg(null)} className="font-semibold text-emerald-800 dark:text-emerald-300 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Error Message */}
      {fetchError && (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-semibold text-sm">Failed to load users</p>
              <p className="text-xs opacity-90">{fetchError}</p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={loadUsers}>
            Retry
          </Button>
        </div>
      )}

      {/* Main Content Area: Responsive Traccar Users Table */}
      {loadingUsers ? (
        <div className="flex items-center justify-center py-16 bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 shadow-sm">
          <div className="flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Loading users from Traccar...</p>
          </div>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border dark:border-slate-800 space-y-3 shadow-sm">
          <div className="p-3 w-12 h-12 mx-auto bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400 flex items-center justify-center">
            <UserIcon className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-800 dark:text-slate-200">No users found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {searchTerm ? `No users match the search filter "${searchTerm}".` : 'No user records were returned by the Traccar API.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-850 border-b dark:border-slate-800 text-slate-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3.5 px-4">Name</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Admin</th>
                  <th className="py-3.5 px-4">Disabled</th>
                  <th className="py-3.5 px-4">Expiration</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {filteredUsers.map((user) => {
                  const displayName = user.name || '-';
                  const displayEmail = user.email || '-';
                  const isAdmin = Boolean(user.administrator);
                  const isDisabled = Boolean(user.disabled);
                  const expFormatted = formatExpiration(user.expirationTime);

                  const isSwitching = switchingUserId === user.id;
                  const isSelf = currentUser && Number(currentUser.id) === Number(user.id);
                  // Administrator can switch to any other user who is not disabled
                  const canSwitch = Boolean(onSwitchUser && (currentUser?.administrator ?? true) && !isSelf && !isDisabled);

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/75 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Name */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold text-xs shrink-0 border border-sky-100 dark:border-sky-900/40">
                            {(displayName[0] || 'U').toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                              {displayName}
                            </span>
                            {user.id && (
                              <span className="text-[10px] text-slate-400 font-mono">
                                #{user.id}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {displayEmail}
                      </td>

                      {/* Admin */}
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                            Yes
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-medium">
                            No
                          </span>
                        )}
                      </td>

                      {/* Disabled */}
                      <td className="py-3 px-4">
                        {isDisabled ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60">
                            Yes
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-medium">
                            No
                          </span>
                        )}
                      </td>

                      {/* Expiration */}
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {expFormatted}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Login as User */}
                          {canSwitch && (
                            <button
                              id={`switch-user-${user.id}`}
                              onClick={(e) => handleSwitchUserClick(user.id, e)}
                              disabled={isSwitching}
                              className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition-colors disabled:opacity-50"
                              title="Login as User"
                              aria-label="Login as User"
                            >
                              {isSwitching ? (
                                <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
                              ) : (
                                <LogIn className="w-4 h-4" />
                              )}
                            </button>
                          )}

                          {/* Link / Connections */}
                          <button
                            id={`link-user-${user.id}`}
                            onClick={(e) => handleOpenLink(user, e)}
                            title="Connections (Link)"
                            aria-label="Connections"
                            className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors"
                          >
                            <Link2 className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          <button
                            id={`edit-user-${user.id}`}
                            onClick={(e) => handleOpenEdit(user.id, e)}
                            title="Edit User"
                            aria-label="Edit User"
                            className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {/* Delete */}
                          <button
                            id={`delete-user-${user.id}`}
                            onClick={(e) => handleOpenDelete(user, e)}
                            disabled={isSelf}
                            title={isSelf ? 'Cannot delete current logged-in user account' : 'Delete User'}
                            aria-label="Delete User"
                            className={`p-1.5 rounded-lg transition-colors ${
                              isSelf
                                ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                                : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit User Modal */}
      <UserFormModal
        isOpen={formUserId !== undefined}
        userId={formUserId ?? null}
        currentUser={currentUser}
        onClose={() => setFormUserId(undefined)}
        onSaved={handleUserSaved}
      />

      {/* User Connections (Link) Modal */}
      <UserConnectionsModal
        isOpen={Boolean(linkUser)}
        user={linkUser}
        currentUser={currentUser}
        onClose={() => {
          setLinkUser(null);
          loadUsers();
          onUsersChanged?.();
        }}
      />

      {/* Delete User Confirm Dialog */}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setTargetUser(null);
        }}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete User"
        message={`Are you sure you want to permanently delete user "${targetUser?.name || targetUser?.email || ''}"? This action will remove the user account and revoke all permissions.`}
        confirmText="Yes, Delete User"
        variant="danger"
      />
    </div>
  );
}
