import React, { useState, useEffect } from 'react';
import {
  FolderTree,
  Search,
  Plus,
  Edit2,
  Trash2,
  Code,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Download
} from 'lucide-react';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
  traccarGetGroups,
  traccarCreateGroup,
  traccarUpdateGroup,
  traccarDeleteGroup
} from '../api';
import { exportToExcel } from '../utils/exportUtils';

export default function Groups() {
  const [groups, setGroups] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    groupId: 0,
    attributes: '{\n}'
  });
  const [formErrors, setFormErrors] = useState({});

  // Load Groups from Traccar API
  const fetchGroups = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await traccarGetGroups();
      setGroups(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('[Groups API Error]:', err.message);
      setError(err.message || 'Failed to load groups from Traccar API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  // Search Filtering
  const filteredGroups = groups.filter(g => {
    const nameStr = g.name || '';
    const parentObj = groups.find(pg => pg.id === g.groupId);
    const parentName = parentObj ? parentObj.name : 'Root';
    return (
      nameStr.toLowerCase().includes(searchTerm.toLowerCase()) ||
      parentName.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      groupId: 0,
      attributes: '{\n}'
    });
    setFormErrors({});
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (group) => {
    setSelectedGroup(group);
    setFormData({
      name: group.name || '',
      groupId: typeof group.groupId === 'number' ? group.groupId : 0,
      attributes: group.attributes ? JSON.stringify(group.attributes, null, 2) : '{}'
    });
    setFormErrors({});
    setIsEditModalOpen(true);
  };

  const handleOpenDelete = (group) => {
    setSelectedGroup(group);
    setIsDeleteModalOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.name || !formData.name.trim()) {
      errors.name = 'Group Name is required';
    }
    if (formData.attributes && formData.attributes.trim()) {
      try {
        JSON.parse(formData.attributes);
      } catch (e) {
        errors.attributes = 'Invalid JSON: ' + e.message;
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveAdd = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      let parsedAttrs = {};
      if (formData.attributes && formData.attributes.trim()) {
        parsedAttrs = JSON.parse(formData.attributes);
      }

      const payload = {
        name: formData.name.trim(),
        groupId: Number(formData.groupId) || 0,
        attributes: parsedAttrs
      };

      await traccarCreateGroup(payload);
      setActionSuccess(`Group "${formData.name}" created successfully.`);
      setIsAddModalOpen(false);
      await fetchGroups(); // Fresh GET synchronization
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to create group' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!validateForm()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      let parsedAttrs = {};
      if (formData.attributes && formData.attributes.trim()) {
        parsedAttrs = JSON.parse(formData.attributes);
      }

      const payload = {
        id: Number(selectedGroup.id),
        name: formData.name.trim(),
        groupId: Number(formData.groupId) || 0,
        attributes: parsedAttrs
      };

      await traccarUpdateGroup(selectedGroup.id, payload);
      setActionSuccess(`Group "${formData.name}" updated successfully.`);
      setIsEditModalOpen(false);
      await fetchGroups(); // Fresh GET synchronization
    } catch (err) {
      setFormErrors({ submit: err.message || 'Failed to update group' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await traccarDeleteGroup(selectedGroup.id);
      setActionSuccess(`Group "${selectedGroup.name}" deleted successfully.`);
      setIsDeleteModalOpen(false);
      await fetchGroups(); // Fresh GET synchronization
    } catch (err) {
      setError(`Failed to delete group: ${err.message}`);
      setIsDeleteModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Action Success Alert */}
      {actionSuccess && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 p-4 rounded-2xl flex items-center justify-between text-xs font-bold animate-fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {actionSuccess}
          </span>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-300">&times;</button>
        </div>
      )}

      {/* Global API Error Alert */}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={fetchGroups}>Retry</Button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-500/10 text-sky-500 rounded-xl">
            <FolderTree className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Device Groups</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Organize fleet vehicles into hierarchical group trees in Traccar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToExcel(groups, 'Groups_Report.xlsx', 'Groups', 'groups')} className="flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </Button>
          <Button variant="secondary" size="sm" onClick={fetchGroups} disabled={isLoading} className="flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" size="md" onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Group
          </Button>
        </div>
      </div>

      {/* Search & Stats Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border dark:border-slate-800 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search group name or parent..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20 text-slate-800 dark:text-slate-200"
          />
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Total Groups: <strong className="text-slate-800 dark:text-slate-200">{groups.length}</strong></span>
          <span>Showing: <strong className="text-sky-500">{filteredGroups.length}</strong></span>
        </div>
      </div>

      {/* Groups Table */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-sky-500" />
          <p className="text-xs font-semibold text-slate-400">Loading Groups from Traccar API...</p>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <FolderTree className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Groups Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {searchTerm ? `No group names matched "${searchTerm}". Try resetting search.` : 'Get started by creating your first device group.'}
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Group ID</th>
                  <th className="py-3.5 px-4">Group Name</th>
                  <th className="py-3.5 px-4">Parent Group</th>
                  <th className="py-3.5 px-4">Attributes Preview</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800 text-xs">
                {filteredGroups.map(group => {
                  const parentGroupObj = groups.find(g => g.id === group.groupId);
                  const parentName = parentGroupObj ? parentGroupObj.name : 'Root';
                  return (
                    <tr key={group.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-400">#{group.id}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <FolderTree className="w-4 h-4 text-sky-500 shrink-0" />
                        {group.name}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={group.groupId === 0 ? 'default' : 'info'}>
                          {parentName}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs truncate">
                        <code className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                          {group.attributes ? JSON.stringify(group.attributes) : '{}'}
                        </code>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(group)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-sky-500 transition-colors"
                            title="Edit Group"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenDelete(group)}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-slate-500 hover:text-red-500 transition-colors"
                            title="Delete Group"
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

      {/* Modal Add Group */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => !isSubmitting && setIsAddModalOpen(false)}
        title="Add New Group"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveAdd} loading={isSubmitting}>Save Group</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-500 rounded-xl text-xs">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Group Name *"
            placeholder="e.g. Cold Storage Fleet"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={formErrors.name}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Parent Group
            </label>
            <select
              value={formData.groupId}
              onChange={(e) => setFormData({ ...formData, groupId: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700/60 rounded-xl text-sm text-slate-900 dark:text-slate-100"
            >
              <option value={0}>Root (No Parent)</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name} (#{g.id})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Attributes (JSON Editor)
            </label>
            <textarea
              rows={4}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border rounded-xl focus:outline-none ${
                formErrors.attributes ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.attributes && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.attributes}</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal Edit Group */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => !isSubmitting && setIsEditModalOpen(false)}
        title={`Edit Group — ${selectedGroup?.name || ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsEditModalOpen(false)} disabled={isSubmitting}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveEdit} loading={isSubmitting}>Update Group</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formErrors.submit && (
            <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 text-red-500 rounded-xl text-xs">
              {formErrors.submit}
            </div>
          )}

          <Input
            label="Group Name *"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={formErrors.name}
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Parent Group
            </label>
            <select
              value={formData.groupId}
              onChange={(e) => setFormData({ ...formData, groupId: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-sm"
            >
              <option value={0}>Root (No Parent)</option>
              {groups.filter(g => g.id !== selectedGroup?.id).map(g => (
                <option key={g.id} value={g.id}>
                  {g.name} (#{g.id})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Attributes (JSON Editor)
            </label>
            <textarea
              rows={4}
              value={formData.attributes}
              onChange={(e) => setFormData({ ...formData, attributes: e.target.value })}
              className={`w-full p-3 font-mono text-xs bg-slate-950 text-sky-300 border rounded-xl focus:outline-none ${
                formErrors.attributes ? 'border-red-500' : 'border-slate-800'
              }`}
            />
            {formErrors.attributes && (
              <p className="text-[11px] text-red-500 font-semibold">{formErrors.attributes}</p>
            )}
          </div>
        </div>
      </Modal>

      {/* Confirmation Dialog for Delete */}
      <ConfirmDialog
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Group?"
        message={`Are you sure you want to remove group "${selectedGroup?.name}" from Traccar?`}
        confirmText="Yes, Delete Group"
        loading={isSubmitting}
      />
    </div>
  );
}
