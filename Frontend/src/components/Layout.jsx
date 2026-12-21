import React, { useState } from 'react';
import { useLocation, useNavigate, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Truck,
  Users,
  Fuel,
  Wrench,
  Shield,
  Map,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Search,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  BarChart3,
  Building2,
  FileText,
  Play,
  Download,
  History,
  Hexagon,
  UserCheck,
  FolderTree,
  Calendar,
  Cpu,
  FileSpreadsheet,
  Server,
  Terminal,
  BellRing,
  KeyRound,
  Settings2
} from 'lucide-react';

export default function Layout({
  children,
  darkMode,
  setDarkMode,
  user,
  onLogout,
  notifications = [],
  onMarkNotificationRead,
  clients = [],
  selectedClientId,
  setSelectedClientId,
  onOpenExport
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);

  // Grouped Navigation Structure with Existing Main Menus & Advanced Traccar
  const menuGroups = [
    {
      group: 'Fleet & Tracking',
      items: [
        { id: 'dashboard', path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'live-tracking', path: '/live-tracking', label: 'Live Tracking', icon: Map },
        { id: 'vehicles', path: '/vehicles', label: 'Vehicles', icon: Truck },
        { id: 'drivers', path: '/drivers', label: 'Drivers', icon: Users },
        { id: 'users', path: '/users', label: 'Users', icon: UserCheck },
        { id: 'trips', path: '/trips', label: 'Trips & History', icon: History },
        { id: 'geofences', path: '/geofences', label: 'Geofences', icon: Hexagon },
        { id: 'fuel', path: '/fuel', label: 'Fuel Tracking', icon: Fuel },
        { id: 'maintenance', path: '/maintenance', label: 'Maintenance', icon: Wrench },
        { id: 'planner', path: '/planner', label: 'Planner & Routes', icon: Calendar },
      ]
    },
    {
      group: 'Management & Tools',
      items: [
        { id: 'insurance', path: '/insurance', label: 'Insurance Policies', icon: Shield },
        { id: 'keuring', path: '/keuring', label: 'Keuring / Inspection', icon: FileCheck },
        { id: 'reminders', path: '/reminders', label: 'Reminders', icon: BellRing },
        { id: 'alerts', path: '/alerts', label: 'Alerts', icon: Bell, badgeCount: notifications.filter(n => !n.read).length },
        { id: 'reports', path: '/reports', label: 'Reports', icon: BarChart3 },
        { id: 'settings', path: '/settings', label: 'Settings', icon: Settings },
      ]
    },
    {
      group: 'Advanced Traccar',
      items: [
        { id: 'groups', path: '/groups', label: 'Groups', icon: FolderTree },
        { id: 'calendars', path: '/calendars', label: 'Calendars', icon: Calendar },
        { id: 'computed-attributes', path: '/computed-attributes', label: 'Computed Attributes', icon: Cpu },
        { id: 'audit-logs', path: '/audit-logs', label: 'Audit Logs', icon: FileSpreadsheet },
        { id: 'server-statistics', path: '/server-statistics', label: 'Server Statistics', icon: Server },
        { id: 'saved-commands', path: '/saved-commands', label: 'Saved Commands', icon: Terminal },
        { id: 'notification-config', path: '/notification-config', label: 'Notification Configuration', icon: BellRing },
        { id: 'advanced-permissions', path: '/advanced-permissions', label: 'Advanced Permissions', icon: KeyRound },
        { id: 'maintenance-rules', path: '/maintenance-rules', label: 'Maintenance Rules', icon: Wrench },
        { id: 'advanced-device-settings', path: '/advanced-device-settings', label: 'Advanced Device Settings', icon: Settings2 },
      ]
    }
  ];

  // Dynamic Menu Filtering based on Traccar Session & Permissions
  const filteredMenuGroups = menuGroups.map(grp => ({
    ...grp,
    items: grp.items.filter(item => {
      // 1. Users management is restricted to Administrators in Traccar
      if (item.id === 'users' && !user?.administrator) {
        return false;
      }
      // 2. Reports menu is hidden if disableReports is true for the current session user
      if (item.id === 'reports' && user?.disableReports) {
        return false;
      }
      return true;
    })
  })).filter(grp => grp.items.length > 0);

  const allItems = filteredMenuGroups.flatMap(g => g.items);
  const activeMenuItem = allItems.find(item => item.path === location.pathname || (item.path === '/dashboard' && location.pathname === '/')) || allItems[0];
  const unreadCount = notifications.filter(n => !n.read).length;

  // Determine navbar display identity based on authenticated user and role
  const getNavDisplayName = () => {
    if (!user) return 'FleetFlow';

    // Administrator role -> Authenticated Administrator Name
    if (user.administrator) {
      return user.name || user.email || 'Admin';
    }

    // Regular Client user -> Assigned Organization / Client Name
    const assignedClient = clients?.find(c =>
      Number(c.id) === Number(user.clientId || user.attributes?.clientId || user.id)
    ) || (clients && clients.length > 0 ? clients[0] : null);

    return assignedClient?.name || user.attributes?.clientName || user.attributes?.organization || user.name || user.email || 'Organization';
  };

  const navDisplayName = getNavDisplayName();

  return (
    <div className={`h-screen overflow-hidden flex ${darkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'}`}>
      
      {/* ---------------- MOBILE SIDEBAR DRAWER ---------------- */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="fixed inset-y-0 left-0 w-72 bg-white dark:bg-slate-900 shadow-2xl flex flex-col z-50 animate-fade-in">
            <div className="p-4 border-b dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <img
                  src="/logo.png"
                  alt="N.V. Esec Logo"
                  className="h-8 w-auto object-contain shrink-0"
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                    N.V. Esec
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium truncate">
                    N.V. Elite Security & Protection
                  </span>
                </div>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
              {filteredMenuGroups.map((grp, idx) => (
                <div key={idx} className="space-y-1">
                  <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{grp.group}</span>
                  {grp.items.map(item => {
                    const Icon = item.icon;
                    const isActive = location.pathname === item.path || (item.path === '/dashboard' && location.pathname === '/');
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          navigate(item.path);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all ${
                          isActive
                            ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/25'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </div>
                        {item.badgeCount > 0 && (
                          <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${isActive ? 'bg-white text-sky-500' : 'bg-red-500 text-white'}`}>
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="p-4 border-t dark:border-slate-800 space-y-2 text-xs shrink-0">
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4" />}
                <span>{darkMode ? 'Light Theme' : 'Dark Theme'}</span>
              </button>
              <button
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500 font-medium"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- DESKTOP SIDEBAR ---------------- */}
      <aside
        className={`hidden lg:flex flex-col h-full shrink-0 border-r dark:border-slate-900 bg-white dark:bg-slate-900 transition-all duration-300 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Sidebar Header */}
        <div className="h-16 border-b dark:border-slate-900 flex items-center justify-between px-4 shrink-0">
          <div className={`flex items-center gap-2.5 overflow-hidden ${sidebarCollapsed ? 'mx-auto' : ''}`}>
            <img
              src="/logo.png"
              alt="N.V. Esec Logo"
              className="h-8 w-auto object-contain shrink-0"
            />
            {!sidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                  N.V. Esec
                </span>
                <span className="text-[10px] text-slate-400 font-medium truncate">
                  Elite Security & Protection
                </span>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              onClick={() => setSidebarCollapsed(true)}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Sidebar Navigation (Scrollable Menu) */}
        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
          {filteredMenuGroups.map((grp, idx) => (
            <div key={idx} className="space-y-1">
              {!sidebarCollapsed && (
                <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{grp.group}</span>
              )}
              {grp.items.map(item => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path || (item.path === '/dashboard' && location.pathname === '/');
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.path)}
                    title={sidebarCollapsed ? item.label : ''}
                    className={`w-full flex items-center justify-between rounded-xl font-medium text-xs transition-all ${
                      sidebarCollapsed ? 'p-2.5 justify-center' : 'px-3.5 py-2.5'
                    } ${
                      isActive
                        ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </div>
                    {!sidebarCollapsed && item.badgeCount > 0 && (
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${isActive ? 'bg-white text-sky-500' : 'bg-red-500 text-white'}`}>
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer (Pinned to bottom) */}
        <div className="p-3 border-t dark:border-slate-900 space-y-1 shrink-0">
          {sidebarCollapsed && (
            <button
              onClick={() => setSidebarCollapsed(false)}
              className="w-full flex justify-center p-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
          
          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`w-full flex items-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium text-xs ${
              sidebarCollapsed ? 'p-2.5 justify-center' : 'px-3.5 py-2.5 gap-3'
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-500 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
            {!sidebarCollapsed && <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>
          
          <button
            onClick={onLogout}
            className={`w-full flex items-center rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500 font-medium text-xs ${
              sidebarCollapsed ? 'p-2.5 justify-center' : 'px-3.5 py-2.5 gap-3'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* ---------------- MAIN CONTAINER ---------------- */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Navbar Header */}
        <header className="h-16 border-b dark:border-slate-900 bg-white dark:bg-slate-900 flex items-center justify-between px-4 sm:px-6 shrink-0 z-20">
          
          {/* Left: Mobile trigger, Breadcrumb & CLIENT SELECTOR */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Authenticated User / Client Organization Badge (No dropdown) */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border dark:border-slate-700/80 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200">
              <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
              <span>{navDisplayName}</span>
            </div>

            <div className="hidden sm:flex items-center gap-1 text-xs font-semibold">
              <span className="text-slate-400">N.V. Esec</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="text-slate-800 dark:text-slate-200 capitalize">{activeMenuItem?.label}</span>
            </div>
          </div>

          {/* Right: Notifications, User Badge */}
          <div className="flex items-center gap-3">

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotificationOpen(!notificationOpen)}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-500 relative transition-transform active:scale-95"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
                )}
              </button>

              {/* Notification Overlay Menu */}
              {notificationOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotificationOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-xl shadow-xl z-40 py-2 animate-fade-in">
                    <div className="px-4 py-2 border-b dark:border-slate-800 flex items-center justify-between">
                      <span className="font-semibold text-xs">Recent Alerts</span>
                      <span className="text-[10px] px-2 py-0.5 bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400 font-semibold rounded-full">
                        {unreadCount} unread
                      </span>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">No recent alerts</div>
                      ) : (
                        notifications.map((notif) => (
                          <div
                            key={notif.id}
                            onClick={() => {
                              onMarkNotificationRead(notif.id);
                              setNotificationOpen(false);
                              navigate('/notifications');
                            }}
                            className={`px-4 py-3 border-b dark:border-slate-800/50 last:border-b-0 cursor-pointer flex gap-3 text-xs transition-colors ${
                              notif.read ? 'hover:bg-slate-50 dark:hover:bg-slate-800/35' : 'bg-sky-50/50 dark:bg-sky-950/20 hover:bg-sky-50 dark:hover:bg-sky-950/30'
                            }`}
                          >
                            <div className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                              notif.severity === 'critical' ? 'bg-red-500' : notif.severity === 'warning' ? 'bg-amber-500' : 'bg-sky-500'
                            }`} />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-200 line-clamp-2">{notif.message}</p>
                              <span className="text-[10px] text-slate-400">{new Date(notif.timestamp).toLocaleTimeString()}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Profile Badge */}
            <div className="flex items-center gap-2.5 pl-2 border-l dark:border-slate-800">
              <img
                src={user.avatar || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100"}
                alt="Avatar"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800"
              />
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold">{user.name}</p>
                <p className="text-[10px] text-slate-400">{user.role}</p>
              </div>
            </div>

          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
            {children || <Outlet />}
          </div>
        </main>
      </div>

    </div>
  );
}
