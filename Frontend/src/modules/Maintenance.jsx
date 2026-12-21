import React, { useState } from 'react';
import { Wrench, ClipboardList } from 'lucide-react';
import MaintenanceServiceLogs from './MaintenanceServiceLogs';
import MaintenanceRules from './MaintenanceRules';

export default function Maintenance() {
  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'rules'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border dark:border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'logs'
              ? 'bg-sky-500 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Service &amp; Repair Logs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            activeTab === 'rules'
              ? 'bg-sky-500 text-white shadow'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Wrench className="w-4 h-4" />
          Maintenance Rules (Traccar)
        </button>
      </div>

      {activeTab === 'logs' ? <MaintenanceServiceLogs /> : <MaintenanceRules />}
    </div>
  );
}
