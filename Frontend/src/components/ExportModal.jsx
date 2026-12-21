import React, { useState, useEffect } from 'react';
import { Download, FileText, FileSpreadsheet, FileCode } from 'lucide-react';
import Modal from './ui/Modal';
import Button from './ui/Button';
import { downloadExportApi } from '../api';

export default function ExportModal({ isOpen, onClose, defaultModule = 'vehicles', onExportSuccess }) {
  const [targetModule, setTargetModule] = useState(defaultModule);
  const [exportFormat, setExportFormat] = useState('excel');
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (defaultModule) {
      setTargetModule(defaultModule);
    }
  }, [defaultModule, isOpen]);

  const modules = [
    { id: 'vehicles', label: 'Vehicles / Devices Master Directory' },
    { id: 'drivers', label: 'Drivers Registry' },
    { id: 'users', label: 'User Accounts & Tenant Permissions' },
    { id: 'geofences', label: 'Geofences & Safety Zones' },
    { id: 'groups', label: 'Device Groups Hierarchy' },
    { id: 'calendars', label: 'Calendars & Schedules' },
    { id: 'computed-attributes', label: 'Computed Attributes Rules' },
    { id: 'audit-logs', label: 'Audit Logs & Event History' },
    { id: 'server-statistics', label: 'Server Telemetry & Stats' },
    { id: 'saved-commands', label: 'Saved Commands Templates' },
    { id: 'notification-config', label: 'Notification Configuration Rules' },
    { id: 'maintenance-rules', label: 'Maintenance Rules & Schedules' },
    { id: 'fuel', label: 'Fuel Logs & Expense Ledger' },
    { id: 'maintenance', label: 'Service & Maintenance Records' },
    { id: 'keuring', label: 'Keuring / Inspection Records' },
    { id: 'reports', label: 'Fleet Analytics Reports' },
  ];

  const formats = [
    { id: 'excel', label: 'Excel Workbook (.xlsx)', icon: FileSpreadsheet, color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' },
    { id: 'csv', label: 'Comma Separated (.csv)', icon: FileCode, color: 'text-sky-500 bg-sky-50 dark:bg-sky-950/30' },
  ];

  const handleExport = async (e) => {
    e.preventDefault();
    setIsExporting(true);
    setErrorMsg(null);

    try {
      const res = await downloadExportApi({
        module: targetModule,
        format: exportFormat
      });

      const modLabel = modules.find(m => m.id === targetModule)?.label || targetModule;
      if (onExportSuccess) {
        onExportSuccess(`Exported ${res.count || ''} records for ${modLabel} in ${exportFormat.toUpperCase()} format!`);
      }
      onClose();
    } catch (err) {
      console.warn('[Export Error]:', err.message);
      setErrorMsg(err.message || 'Export failed. Please verify data availability.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Fleet Operations Data"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isExporting}>Cancel</Button>
          <Button variant="primary" loading={isExporting} onClick={handleExport} className="flex items-center gap-2">
            <Download className="w-4 h-4" />
            Download File
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 p-3.5 rounded-xl text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Module Choice */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">Select Data Module to Export</label>
          <select
            value={targetModule}
            onChange={(e) => setTargetModule(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl text-sm font-medium"
          >
            {modules.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
        </div>

        {/* Format Selection Grid */}
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-2">Export File Format</label>
          <div className="grid grid-cols-2 gap-3">
            {formats.map((fmt) => {
              const Icon = fmt.icon;
              const isSelected = exportFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setExportFormat(fmt.id)}
                  className={`p-3.5 rounded-xl border flex items-center gap-3 text-left transition-all ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 ring-2 ring-sky-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 dark:border-slate-800'
                  }`}
                >
                  <div className={`p-2 rounded-lg ${fmt.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">{fmt.label}</span>
                    <span className="text-[10px] text-slate-400">Spreadsheet compatible data</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
