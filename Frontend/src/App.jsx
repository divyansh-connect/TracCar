import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import Login from './components/Login';
import Layout from './components/Layout';
import ToastContainer from './components/ui/Toast';
import ExportModal from './components/ExportModal';

import ProtectedRoute from './components/guards/ProtectedRoute';
import AdminRoute from './components/guards/AdminRoute';
import ReportsRoute from './components/guards/ReportsRoute';

// Modules imports
import Dashboard from './modules/Dashboard';
import Vehicles from './modules/Vehicles';
import Drivers from './modules/Drivers';
import FuelManagement from './modules/FuelManagement';
import Maintenance from './modules/Maintenance';
import Insurance from './modules/Insurance';
import Keuring from './modules/Keuring';
import Planner from './modules/Planner';
import Reminders from './modules/Reminders';
import LiveTracking from './modules/LiveTracking';
import Reports from './modules/Reports';
import Clients from './modules/Clients';
import Documents from './modules/Documents';
import Notifications from './modules/Notifications';
import SettingsModule from './modules/Settings';
import Trips from './modules/Trips';
import Geofences from './modules/Geofences';

// Advanced Traccar Modules imports
import Groups from './modules/Groups';
import Calendars from './modules/Calendars';
import ComputedAttributes from './modules/ComputedAttributes';
import AuditLogs from './modules/AuditLogs';
import ServerStatistics from './modules/ServerStatistics';
import SavedCommands from './modules/SavedCommands';
import NotificationConfig from './modules/NotificationConfig';
import AdvancedPermissions from './modules/AdvancedPermissions';
import MaintenanceRules from './modules/MaintenanceRules';
import AdvancedDeviceSettings from './modules/AdvancedDeviceSettings';

// API services
import {
  getAccessToken,
  getMeApi,
  logoutApi,
  getClientsApi,
  createClientApi,
  updateClientApi,
  deleteClientApi,
  getVehiclesApi,
  createVehicleApi,
  updateVehicleApi,
  deleteVehicleApi,
  getDriversApi,
  createDriverApi,
  updateDriverApi,
  deleteDriverApi,
  assignDriverApi,
  getFuelLogsApi,
  createFuelLogApi,
  updateFuelLogApi,
  deleteFuelLogApi,
  getMaintenanceLogsApi,
  createMaintenanceLogApi,
  updateMaintenanceLogApi,
  updateMaintenanceStatusApi,
  deleteMaintenanceLogApi,
  renewInsuranceApi,
  updateInsuranceDateApi,
  getKeuringRecordsApi,
  createKeuringRecordApi,
  updateKeuringRecordApi,
  deleteKeuringRecordApi,
  getDocumentsApi,
  uploadDocumentApi,
  deleteDocumentApi,
  getNotificationsApi,
  markNotificationReadApi,
  markAllNotificationsReadApi,
  deleteNotificationApi,
  updateProfileApi,
  switchUserApi
} from './api';

// Helper to determine authorized client organizations for the currently authenticated user
export const getAuthorizedClients = (allClients, currentUser) => {
  if (!currentUser) return [];

  const isUnrestrictedAdmin = Boolean(
    currentUser.administrator === true &&
    !currentUser.userLimit &&
    currentUser.role !== 'Client' &&
    currentUser.role !== 'ORGANIZATION_USER'
  );

  if (isUnrestrictedAdmin && Array.isArray(allClients) && allClients.length > 0) {
    return allClients.map(c => ({
      ...c,
      id: c.id,
      name: c.name || c.email || `Organization #${c.id}`,
      code: c.code || (c.name ? c.name.substring(0, 4).toUpperCase() : `ORG${c.id}`)
    }));
  }

  const authorizedIds = new Set();
  if (currentUser.id) authorizedIds.add(Number(currentUser.id));
  if (currentUser.clientId) authorizedIds.add(Number(currentUser.clientId));
  if (currentUser.attributes?.clientId) authorizedIds.add(Number(currentUser.attributes.clientId));
  if (Array.isArray(currentUser.attributes?.authorizedClients)) {
    currentUser.attributes.authorizedClients.forEach(id => authorizedIds.add(Number(id)));
  }

  let matched = [];
  if (Array.isArray(allClients) && allClients.length > 0) {
    matched = allClients.filter(c => authorizedIds.has(Number(c.id)));
  }

  if (matched.length === 0) {
    matched = [{
      id: currentUser.clientId ? Number(currentUser.clientId) : (currentUser.id || 1),
      name: currentUser.name || currentUser.email || 'Assigned Organization',
      code: currentUser.code || (currentUser.name ? currentUser.name.substring(0, 4).toUpperCase() : 'ORG'),
      email: currentUser.email || '',
      status: 'active'
    }];
  }

  return matched;
};

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const getInitialUser = () => {
    try {
      const cached = localStorage.getItem('traccar_safe_user');
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return null;
  };

  const initialUser = getInitialUser();
  const [user, setUser] = useState(initialUser);
  const [isLoggedIn, setIsLoggedIn] = useState(Boolean(initialUser));
  const [isCheckingAuth, setIsCheckingAuth] = useState(!initialUser);
  const [darkMode, setDarkMode] = useState(true);

  // Subrouting detail page states
  const [activeDetailVehicleId, setActiveDetailVehicleId] = useState(null);
  const [activeDetailDriverId, setActiveDetailDriverId] = useState(null);

  // Multi-Tenant Client State - resolve initial client ID from authenticated user
  const getInitialClientId = (currentUser) => {
    if (!currentUser) return '1';
    return (currentUser.clientId || currentUser.attributes?.clientId || currentUser.id || '1').toString();
  };
  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState(() => getInitialClientId(initialUser));

  // Global Unified Stores (Real API backend data only)
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [fuelLogs, setFuelLogs] = useState([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState([]);
  const [keuringRecords, setKeuringRecords] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [userProfile, setUserProfile] = useState(initialUser || {});

  // Export Modal State
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportDefaultModule, setExportDefaultModule] = useState('vehicles');

  // Toast Notification State
  const [toasts, setToasts] = useState([]);
  
  const addToast = (message, type = 'success') => {
    setToasts(prev => [...prev, { id: Date.now() + Math.random(), message, type }]);
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Sync dark theme with HTML root tag
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Check stored auth session on mount
  useEffect(() => {
    async function checkSession() {
      if (!initialUser) setIsCheckingAuth(true);
      try {
        const res = await getMeApi();
        if (res?.data) {
          setUser(res.data);
          setUserProfile(prev => ({ ...prev, ...res.data }));
          setIsLoggedIn(true);
        } else {
          setIsLoggedIn(false);
          setUser(null);
        }
      } catch (err) {
        console.warn('Traccar session verification check:', err.message);
        if (!initialUser) {
          setIsLoggedIn(false);
          setUser(null);
        }
      } finally {
        setIsCheckingAuth(false);
      }
    }
    checkSession();
  }, []);

  // Handle unauthorized global 401 events
  const isLoggedInRef = React.useRef(isLoggedIn);
  useEffect(() => {
    isLoggedInRef.current = isLoggedIn;
  }, [isLoggedIn]);

  useEffect(() => {
    const handleUnauthorized = () => {
      const wasLoggedIn = isLoggedInRef.current;
      const onLoginPage = location.pathname === '/login';
      setIsLoggedIn(false);
      setUser(null);
      if (wasLoggedIn && !onLoginPage) {
        addToast('Session expired or unauthorized. Please sign in again.', 'error');
      }
      if (!onLoginPage) {
        navigate('/login', { replace: true });
      }
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [navigate, location.pathname]);

  // Modular API fetcher functions
  const fetchClients = async () => {
    try {
      const res = await getClientsApi();
      if (res?.data) setClients(res.data);
    } catch (err) {
      console.warn('Clients fetch warning:', err.message);
    }
  };

  const fetchVehicles = async () => {
    try {
      const res = await getVehiclesApi();
      if (res?.data) {
        const mapped = res.data.map(device => ({
          id: device.id,
          name: device.name || `Device #${device.id}`,
          plate: device.uniqueId || `PLATE-${device.id}`,
          vin: device.uniqueId || '',
          make: device.model || 'Traccar Tracker',
          model: device.model || 'GPS Device',
          type: device.category || 'truck',
          status: device.status || 'unknown',
          gpsEnabled: true,
          speed: 0,
          fuelLevel: 100,
          battery: 12.6,
          address: device.contact || 'Registered Location',
          driverId: '',
          traccarDeviceId: String(device.id),
          trackerImei: device.uniqueId || '',
          phone: device.phone || '',
          photo: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=600'
        }));
        setVehicles(mapped);
      }
    } catch (err) {
      console.warn('Vehicles fetch warning:', err.message);
    }
  };

  const fetchDrivers = async () => {
    try {
      const res = await getDriversApi();
      if (res?.data) setDrivers(res.data);
    } catch (err) {
      console.warn('Drivers fetch warning:', err.message);
    }
  };

  const fetchFuelLogs = async () => {
    try {
      const res = await getFuelLogsApi();
      if (res?.data) setFuelLogs(res.data);
    } catch (err) {}
  };

  const fetchMaintenanceLogs = async () => {
    try {
      const res = await getMaintenanceLogsApi();
      if (res?.data) setMaintenanceLogs(res.data);
    } catch (err) {}
  };

  const fetchKeuringRecords = async () => {
    try {
      const res = await getKeuringRecordsApi();
      if (res?.data) setKeuringRecords(res.data);
    } catch (err) {}
  };

  const fetchDocuments = async () => {
    try {
      const res = await getDocumentsApi();
      if (res?.data) setDocuments(res.data);
    } catch (err) {}
  };

  const fetchNotifications = async () => {
    try {
      const res = await getNotificationsApi();
      if (res?.data) setNotifications(res.data);
    } catch (err) {}
  };

  const fetchAllData = async () => {
    await Promise.allSettled([
      fetchClients(),
      fetchVehicles(),
      fetchDrivers(),
      fetchFuelLogs(),
      fetchMaintenanceLogs(),
      fetchKeuringRecords(),
      fetchDocuments(),
      fetchNotifications()
    ]);
  };

  useEffect(() => {
    if (isLoggedIn) {
      fetchAllData();
    }
  }, [isLoggedIn]);

  const handleOpenExport = (moduleName = 'vehicles') => {
    setExportDefaultModule(moduleName);
    setExportModalOpen(true);
  };

  // Session Handlers
  const handleLogin = (userInfo) => {
    setUser({
      ...userInfo,
      avatar: userProfile.avatar || userInfo.avatar
    });
    const targetClientId = (userInfo.clientId || userInfo.attributes?.clientId || userInfo.id || '1').toString();
    setSelectedClientId(targetClientId);
    setIsLoggedIn(true);
    addToast(`Welcome back, ${userInfo.name}!`, 'success');
    navigate('/dashboard', { replace: true });
  };

  const handleLogout = async () => {
    try {
      await logoutApi();
      addToast('Logged out successfully', 'info');
    } catch (err) {
      console.warn('[Logout] Traccar logout API warning:', err.message);
      addToast('Application session ended', 'info');
    } finally {
      // 1. Reset user authentication & session status
      setIsLoggedIn(false);
      setUser(null);
      setUserProfile({});

      // 2. Reset navigation & route/tab state
      setActiveDetailVehicleId(null);
      setActiveDetailDriverId(null);

      // 3. Clear all user/session-scoped React state
      setClients([]);
      setSelectedClientId('1');
      setVehicles([]);
      setDrivers([]);
      setFuelLogs([]);
      setMaintenanceLogs([]);
      setKeuringRecords([]);
      setDocuments([]);
      setNotifications([]);

      // 4. Clear storage tokens/cache
      try {
        localStorage.removeItem('traccar_safe_user');
        localStorage.removeItem('ff_access_token');
        localStorage.removeItem('ff_refresh_token');
      } catch (e) {}

      navigate('/login', { replace: true });
    }
  };

  // Switch Traccar User Session (Login as User flow)
  const handleSwitchUser = async (userId) => {
    try {
      const res = await switchUserApi(userId);
      const switchedUser = res?.data;
      if (switchedUser) {
        setUser(switchedUser);
        setUserProfile(prev => ({ ...prev, ...switchedUser }));
        const nextClientId = (switchedUser.clientId || switchedUser.attributes?.clientId || switchedUser.id || '1').toString();
        setSelectedClientId(nextClientId);
        setVehicles([]);
        setDrivers([]);
        setFuelLogs([]);
        setMaintenanceLogs([]);
        await fetchAllData();
        addToast(`Switched session to user: ${switchedUser.name || switchedUser.email || '#' + switchedUser.id}`, 'success');

        if (!switchedUser.administrator && (location.pathname === '/clients' || location.pathname === '/users')) {
          navigate('/dashboard', { replace: true });
        }
      } else {
        throw new Error('No user data returned from Traccar session');
      }
    } catch (err) {
      console.warn('[User Switch] Failed:', err.message);
      addToast(`User switch failed: ${err.message}`, 'error');
    }
  };

  // Client CRUD
  const handleAddClient = async (newClient) => {
    try {
      const res = await createClientApi(newClient);
      const created = res?.data;
      if (created) {
        setClients(prev => [created, ...prev]);
        addToast(`Client organization ${created.name} registered`, 'success');
      }
    } catch (err) {
      addToast(`Failed to create client: ${err.message}`, 'error');
    }
  };

  const handleEditClient = async (updatedClient) => {
    try {
      const res = await updateClientApi(updatedClient.id, updatedClient);
      const updated = res?.data || updatedClient;
      setClients(prev => prev.map(c => c.id === updated.id ? updated : c));
      addToast(`Client ${updated.name} profile updated`, 'success');
    } catch (err) {
      addToast(`Failed to update client: ${err.message}`, 'error');
    }
  };

  const handleDeleteClient = async (clientId) => {
    try {
      await deleteClientApi(clientId);
      setClients(prev => prev.filter(c => c.id !== clientId));
      addToast('Client organization deregistered', 'error');
    } catch (err) {
      addToast(`Failed to delete client: ${err.message}`, 'error');
    }
  };

  // Vehicles CRUD
  const handleAddVehicle = async (newVehicle) => {
    const payload = { ...newVehicle, clientId: parseInt(selectedClientId) };
    try {
      const res = await createVehicleApi(payload);
      const created = res?.data;
      if (created) {
        setVehicles(prev => [created, ...prev]);
        addToast(`${created.name} added to fleet directory`, 'success');
      }
    } catch (err) {
      addToast(`Failed to add vehicle: ${err.message}`, 'error');
    }
  };

  const handleEditVehicle = async (updatedVehicle) => {
    try {
      const res = await updateVehicleApi(updatedVehicle.id, updatedVehicle);
      const updated = res?.data || updatedVehicle;
      setVehicles(prev => prev.map(v => v.id === updated.id ? updated : v));
      addToast(`Vehicle specs for ${updated.name} updated`, 'success');
    } catch (err) {
      addToast(`Failed to update vehicle: ${err.message}`, 'error');
    }
  };

  const handleDeleteVehicle = async (vehicleId) => {
    try {
      await deleteVehicleApi(vehicleId);
      const v = vehicles.find(veh => veh.id === vehicleId);
      setVehicles(prev => prev.filter(v => v.id !== vehicleId));
      if (activeDetailVehicleId === vehicleId) setActiveDetailVehicleId(null);
      addToast(`${v ? v.name : 'Vehicle'} removed from fleet`, 'error');
    } catch (err) {
      addToast(`Failed to delete vehicle: ${err.message}`, 'error');
    }
  };

  // Drivers CRUD
  const handleAddDriver = async (newDriver) => {
    const payload = { ...newDriver, clientId: parseInt(selectedClientId) };
    try {
      const res = await createDriverApi(payload);
      const created = res?.data;
      if (created) {
        setDrivers(prev => [created, ...prev]);
        addToast(`Driver profile created for ${created.name}`, 'success');
      }
    } catch (err) {
      addToast(`Failed to add driver: ${err.message}`, 'error');
    }
  };

  const handleEditDriver = async (updatedDriver) => {
    try {
      const res = await updateDriverApi(updatedDriver.id, updatedDriver);
      const updated = res?.data || updatedDriver;
      setDrivers(prev => prev.map(d => d.id === updated.id ? updated : d));
      addToast(`Driver profile updated`, 'success');
    } catch (err) {
      addToast(`Failed to update driver: ${err.message}`, 'error');
    }
  };

  const handleDeleteDriver = async (driverId) => {
    try {
      await deleteDriverApi(driverId);
      setDrivers(prev => prev.filter(d => d.id !== driverId));
      if (activeDetailDriverId === driverId) setActiveDetailDriverId(null);
      addToast('Driver profile removed', 'error');
    } catch (err) {
      addToast(`Failed to delete driver: ${err.message}`, 'error');
    }
  };

  const handleAssignDriver = async (driverId, vehicleId) => {
    try {
      await assignDriverApi(driverId, vehicleId);
      fetchDrivers(selectedClientId);
      fetchVehicles(selectedClientId);
      addToast('Driver vehicle allocation updated', 'success');
    } catch (err) {
      addToast(`Failed to assign driver: ${err.message}`, 'error');
    }
  };

  // Fuel Logs CRUD
  const handleAddFuelLog = async (newLog) => {
    const payload = { ...newLog, clientId: parseInt(selectedClientId) };
    try {
      const res = await createFuelLogApi(payload);
      const created = res?.data;
      if (created) {
        setFuelLogs(prev => [created, ...prev]);
        addToast('Refueling ticket logged', 'success');
      }
    } catch (err) {
      addToast(`Failed to add fuel log: ${err.message}`, 'error');
    }
  };

  const handleEditFuelLog = async (updatedLog) => {
    try {
      const res = await updateFuelLogApi(updatedLog.id, updatedLog);
      const updated = res?.data || updatedLog;
      setFuelLogs(prev => prev.map(l => l.id === updated.id ? updated : l));
      addToast('Fuel entry updated', 'success');
    } catch (err) {
      addToast(`Failed to update fuel log: ${err.message}`, 'error');
    }
  };

  const handleDeleteFuelLog = async (logId) => {
    try {
      await deleteFuelLogApi(logId);
      setFuelLogs(prev => prev.filter(l => l.id !== logId));
      addToast('Fuel entry deleted', 'error');
    } catch (err) {
      addToast(`Failed to delete fuel log: ${err.message}`, 'error');
    }
  };

  // Maintenance CRUD
  const handleAddMaintenanceLog = async (newLog) => {
    const payload = { ...newLog, clientId: parseInt(selectedClientId) };
    try {
      const res = await createMaintenanceLogApi(payload);
      const created = res?.data;
      if (created) {
        setMaintenanceLogs(prev => [created, ...prev]);
        addToast(`Scheduled ${created.serviceType}`, 'success');
      }
    } catch (err) {
      addToast(`Failed to add maintenance log: ${err.message}`, 'error');
    }
  };

  const handleEditMaintenanceLog = async (updatedLog) => {
    try {
      const res = await updateMaintenanceLogApi(updatedLog.id, updatedLog);
      const updated = res?.data || updatedLog;
      setMaintenanceLogs(prev => prev.map(l => l.id === updated.id ? updated : l));
      addToast('Maintenance log updated', 'success');
    } catch (err) {
      addToast(`Failed to update maintenance log: ${err.message}`, 'error');
    }
  };

  const handleDeleteMaintenanceLog = async (logId) => {
    try {
      await deleteMaintenanceLogApi(logId);
      setMaintenanceLogs(prev => prev.filter(l => l.id !== logId));
      addToast('Maintenance entry removed', 'error');
    } catch (err) {
      addToast(`Failed to delete maintenance log: ${err.message}`, 'error');
    }
  };

  const handleUpdateMaintenanceStatus = async (logId, newStatus) => {
    try {
      await updateMaintenanceStatusApi(logId, newStatus);
      setMaintenanceLogs(prev => prev.map(l => l.id === logId ? { ...l, status: newStatus } : l));
      addToast(`Service status updated to ${newStatus.replace('_', ' ')}`, 'info');
    } catch (err) {
      addToast(`Failed to update maintenance status: ${err.message}`, 'error');
    }
  };

  // Insurance Actions
  const handleRenewInsurance = async (vehicleId) => {
    try {
      const res = await renewInsuranceApi(vehicleId);
      if (res?.data?.newInsuranceExpiry) {
        setVehicles(prev => prev.map(v => v.id === vehicleId ? { ...v, insuranceExpiry: res.data.newInsuranceExpiry } : v));
        addToast('Insurance policy renewed for 1 year', 'success');
      }
    } catch (err) {
      addToast(`Failed to renew insurance: ${err.message}`, 'error');
    }
  };

  const handleUpdateInsurance = async (vehicleId, newExpiryDate) => {
    try {
      await updateInsuranceDateApi(vehicleId, newExpiryDate);
      setVehicles(prev => prev.map(v => v.id === vehicleId ? { ...v, insuranceExpiry: newExpiryDate } : v));
      addToast('Insurance policy date updated', 'success');
    } catch (err) {
      addToast(`Failed to update insurance date: ${err.message}`, 'error');
    }
  };

  // Keuring CRUD
  const handleAddKeuring = async (newRec) => {
    const payload = { ...newRec, clientId: parseInt(selectedClientId) };
    try {
      const res = await createKeuringRecordApi(payload);
      const created = res?.data;
      if (created) {
        setKeuringRecords(prev => [created, ...prev]);
        addToast('Keuring inspection certificate registered', 'success');
      }
    } catch (err) {
      addToast(`Failed to add keuring record: ${err.message}`, 'error');
    }
  };

  const handleEditKeuring = async (updatedRec) => {
    try {
      const res = await updateKeuringRecordApi(updatedRec.id, updatedRec);
      const updated = res?.data || updatedRec;
      setKeuringRecords(prev => prev.map(k => k.id === updated.id ? updated : k));
      addToast('Keuring certificate updated', 'success');
    } catch (err) {
      addToast(`Failed to update keuring record: ${err.message}`, 'error');
    }
  };

  const handleDeleteKeuring = async (recId) => {
    try {
      await deleteKeuringRecordApi(recId);
      setKeuringRecords(prev => prev.filter(k => k.id !== recId));
      addToast('Keuring certificate removed', 'error');
    } catch (err) {
      addToast(`Failed to delete keuring record: ${err.message}`, 'error');
    }
  };

  // Documents CRUD
  const handleAddDocument = async (newDoc) => {
    const payload = { ...newDoc, clientId: parseInt(selectedClientId) };
    try {
      const res = await uploadDocumentApi(payload);
      const created = res?.data;
      if (created) {
        setDocuments(prev => [created, ...prev]);
        addToast('Compliance document uploaded', 'success');
      }
    } catch (err) {
      addToast(`Failed to upload document: ${err.message}`, 'error');
    }
  };

  const handleDeleteDocument = async (docId) => {
    try {
      await deleteDocumentApi(docId);
      setDocuments(prev => prev.filter(d => d.id !== docId));
      addToast('Document removed', 'info');
    } catch (err) {
      addToast(`Failed to delete document: ${err.message}`, 'error');
    }
  };

  // Notifications
  const handleMarkNotificationRead = async (notifId) => {
    try {
      await markNotificationReadApi(notifId);
      setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, read: true } : n));
    } catch (err) {
      addToast(`Failed to mark notification read: ${err.message}`, 'error');
    }
  };

  const handleDeleteNotification = async (notifId) => {
    try {
      await deleteNotificationApi(notifId);
      setNotifications(prev => prev.filter(n => n.id !== notifId));
    } catch (err) {
      addToast(`Failed to delete notification: ${err.message}`, 'error');
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await markAllNotificationsReadApi();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      addToast('All alerts marked read', 'success');
    } catch (err) {
      addToast(`Failed to mark notifications read: ${err.message}`, 'error');
    }
  };

  const handleUpdateProfile = async (updatedProfile) => {
    try {
      const res = await updateProfileApi(updatedProfile);
      const updated = res?.data || updatedProfile;
      setUserProfile(updated);
      setUser(prev => ({
        ...prev,
        name: updated.name,
        email: updated.email,
        avatar: updated.avatar
      }));
      addToast('Settings configurations saved', 'success');
    } catch (err) {
      addToast(`Failed to update profile: ${err.message}`, 'error');
    }
  };

  // Compute authorized clients based on authenticated user identity & permissions
  const authorizedClients = React.useMemo(() => {
    return getAuthorizedClients(clients, user);
  }, [clients, user]);

  // Keep selectedClientId in sync with authenticated user's actual organization
  useEffect(() => {
    if (!user) return;
    const preferredId = (user.clientId || user.attributes?.clientId || user.id || '1').toString();

    if (authorizedClients && authorizedClients.length > 0) {
      const isCurrentValid = authorizedClients.some(c => c.id.toString() === selectedClientId.toString());
      if (!isCurrentValid) {
        const target = authorizedClients.find(c => c.id.toString() === preferredId) || authorizedClients[0];
        if (target) {
          setSelectedClientId(target.id.toString());
        }
      }
    } else {
      setSelectedClientId(preferredId);
    }
  }, [user, authorizedClients, selectedClientId]);

  // Filter datasets based on active tenant selectedClientId
  const isSelectedClient = (itemClientId) => {
    if (selectedClientId === 'all') return true;
    const targetId = parseInt(selectedClientId);
    if (!itemClientId) {
      if (authorizedClients.length <= 1 || (user && (user.id === targetId || user.clientId === targetId))) {
        return true;
      }
      return false;
    }
    return parseInt(itemClientId) === targetId;
  };

  const filteredVehicles = vehicles.filter(v => isSelectedClient(v.clientId));
  const filteredDrivers = drivers.filter(d => isSelectedClient(d.clientId));
  const filteredFuelLogs = fuelLogs.filter(f => isSelectedClient(f.clientId));
  const filteredMaintenanceLogs = maintenanceLogs.filter(m => isSelectedClient(m.clientId));
  const filteredKeuringRecords = keuringRecords.filter(k => isSelectedClient(k.clientId));
  const filteredDocuments = documents.filter(doc => isSelectedClient(doc.clientId));
  const filteredNotifications = notifications.filter(n => isSelectedClient(n.clientId));

  return (
    <>
      <Routes>
        {/* Public Login Route */}
        <Route
          path="/login"
          element={
            isLoggedIn ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Login onLogin={handleLogin} />
            )
          }
        />

        {/* Root Redirect */}
        <Route
          path="/"
          element={
            <Navigate to={isLoggedIn ? "/dashboard" : "/login"} replace />
          }
        />

        {/* Protected App Layout Wrapper */}
        <Route
          element={
            <ProtectedRoute isLoggedIn={isLoggedIn} isCheckingAuth={isCheckingAuth}>
              <Layout
                darkMode={darkMode}
                setDarkMode={setDarkMode}
                user={user}
                onLogout={handleLogout}
                notifications={filteredNotifications}
                onMarkNotificationRead={handleMarkNotificationRead}
                clients={authorizedClients}
                selectedClientId={selectedClientId}
                setSelectedClientId={setSelectedClientId}
                onOpenExport={handleOpenExport}
              />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={
            <Dashboard
              vehicles={filteredVehicles}
              drivers={filteredDrivers}
              fuelLogs={filteredFuelLogs}
              maintenanceLogs={filteredMaintenanceLogs}
              keuringRecords={filteredKeuringRecords}
              notifications={filteredNotifications}
              selectedClientId={selectedClientId}
              clients={authorizedClients}
            />
          } />

          <Route path="/vehicles" element={
            <Vehicles
              key={`vehicles-${user?.id}`}
              vehicles={filteredVehicles}
              drivers={filteredDrivers}
              fuelLogs={filteredFuelLogs}
              maintenanceLogs={filteredMaintenanceLogs}
              keuringRecords={filteredKeuringRecords}
              documents={filteredDocuments}
              onAddVehicle={handleAddVehicle}
              onEditVehicle={handleEditVehicle}
              onDeleteVehicle={handleDeleteVehicle}
              activeDetailId={activeDetailVehicleId}
              setActiveDetailId={setActiveDetailVehicleId}
              onOpenExport={handleOpenExport}
            />
          } />

          <Route path="/drivers" element={
            <Drivers
              key={`drivers-${user?.id}`}
              drivers={filteredDrivers}
              vehicles={filteredVehicles}
              onAddDriver={handleAddDriver}
              onEditDriver={handleEditDriver}
              onDeleteDriver={handleDeleteDriver}
              onAssignDriver={handleAssignDriver}
              activeDetailId={activeDetailDriverId}
              setActiveDetailId={setActiveDetailDriverId}
            />
          } />

          <Route path="/live-tracking" element={
            <LiveTracking key={`livetracking-${user?.id}`} vehicles={filteredVehicles} />
          } />

          <Route path="/maintenance" element={<Maintenance key={`maintenance-${user?.id}`} />} />

          <Route path="/fuel" element={<FuelManagement key={`fuel-${user?.id}`} user={user} />} />

          <Route path="/insurance" element={
            <Insurance
              key={`insurance-${user?.id}`}
              vehicles={filteredVehicles.length > 0 ? filteredVehicles : vehicles}
            />
          } />

          <Route path="/keuring" element={
            <Keuring
              key={`keuring-${user?.id}`}
              vehicles={filteredVehicles.length > 0 ? filteredVehicles : vehicles}
            />
          } />

          <Route path="/planner" element={<Planner key={`planner-${user?.id}`} />} />

          <Route path="/reminders" element={<Reminders key={`reminders-${user?.id}`} />} />

          <Route path="/documents" element={
            <Documents
              documents={filteredDocuments}
              vehicles={filteredVehicles}
              onAddDocument={handleAddDocument}
              onDeleteDocument={handleDeleteDocument}
              onOpenExport={handleOpenExport}
            />
          } />

          <Route path="/reports" element={
            <ReportsRoute user={user}>
              <Reports
                vehicles={filteredVehicles}
                fuelLogs={filteredFuelLogs}
                maintenanceLogs={filteredMaintenanceLogs}
                keuringRecords={filteredKeuringRecords}
                clients={clients}
                selectedClientId={selectedClientId}
                onOpenExport={handleOpenExport}
              />
            </ReportsRoute>
          } />

          <Route path="/clients" element={
            <AdminRoute user={user}>
              <Clients
                key={`clients-${user?.id}`}
                clients={clients}
                vehicles={vehicles}
                drivers={drivers}
                currentUser={user}
                onUsersChanged={fetchClients}
                onDeleteClient={handleDeleteClient}
                onSelectClient={(id) => {
                  setSelectedClientId(id.toString());
                  navigate('/vehicles');
                }}
                onSwitchUser={handleSwitchUser}
              />
            </AdminRoute>
          } />

          <Route path="/users" element={
            <AdminRoute user={user}>
              <Clients
                key={`users-${user?.id}`}
                clients={clients}
                vehicles={vehicles}
                drivers={drivers}
                currentUser={user}
                onUsersChanged={fetchClients}
                onDeleteClient={handleDeleteClient}
                onSelectClient={(id) => {
                  setSelectedClientId(id.toString());
                  navigate('/vehicles');
                }}
                onSwitchUser={handleSwitchUser}
              />
            </AdminRoute>
          } />

          <Route path="/trips" element={
            <Trips
              vehicles={filteredVehicles}
              onOpenExport={handleOpenExport}
            />
          } />

          <Route path="/geofences" element={
            <Geofences
              vehicles={filteredVehicles}
            />
          } />

          <Route path="/alerts" element={
            <Notifications
              notifications={filteredNotifications}
              onMarkNotificationRead={handleMarkNotificationRead}
              onDeleteNotification={handleDeleteNotification}
              onMarkAllRead={handleMarkAllNotificationsRead}
            />
          } />

          <Route path="/notifications" element={
            <Notifications
              notifications={filteredNotifications}
              onMarkNotificationRead={handleMarkNotificationRead}
              onDeleteNotification={handleDeleteNotification}
              onMarkAllRead={handleMarkAllNotificationsRead}
            />
          } />

          <Route path="/settings" element={
            <SettingsModule
              userProfile={userProfile}
              onUpdateProfile={handleUpdateProfile}
              darkMode={darkMode}
              setDarkMode={setDarkMode}
            />
          } />

          {/* 10 Advanced Traccar Routes */}
          <Route path="/groups" element={<Groups />} />
          <Route path="/calendars" element={<Calendars />} />
          <Route path="/computed-attributes" element={<ComputedAttributes />} />
          <Route path="/audit-logs" element={<AuditLogs />} />
          <Route path="/server-statistics" element={<ServerStatistics />} />
          <Route path="/saved-commands" element={<SavedCommands />} />
          <Route path="/notification-config" element={<NotificationConfig />} />
          <Route path="/advanced-permissions" element={<AdvancedPermissions />} />
          <Route path="/maintenance-rules" element={<MaintenanceRules key={`maintenance-rules-${user?.id}`} />} />
          <Route path="/advanced-device-settings" element={<AdvancedDeviceSettings />} />

          {/* Catch-all route */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>

      <ToastContainer toasts={toasts} onCloseToast={removeToast} />

      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        defaultModule={exportDefaultModule}
        onExportSuccess={(msg) => addToast(msg, 'success')}
      />
    </>
  );
}
