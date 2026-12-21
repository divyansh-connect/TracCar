import {
  traccarGetDevices,
  traccarGetDrivers,
  traccarGetMaintenanceRules,
  traccarGetEvents,
  traccarGetPositions
} from '../services/traccarApi';

export const getDashboardStatsApi = async () => {
  try {
    const [devices, drivers, maintenanceRules, events] = await Promise.all([
      traccarGetDevices().catch(() => []),
      traccarGetDrivers().catch(() => []),
      traccarGetMaintenanceRules().catch(() => []),
      traccarGetEvents({ from: new Date(Date.now() - 24 * 3600 * 1000).toISOString(), to: new Date().toISOString() }).catch(() => [])
    ]);

    const devs = Array.isArray(devices) ? devices : [];
    const drvs = Array.isArray(drivers) ? drivers : [];
    const rules = Array.isArray(maintenanceRules) ? maintenanceRules : [];
    const evts = Array.isArray(events) ? events : [];

    const now = Date.now();
    const activeCount = devs.filter(d => {
      if (d.status === 'online') return true;
      if (d.lastUpdate) {
        const diffMinutes = (now - new Date(d.lastUpdate).getTime()) / (1000 * 60);
        return diffMinutes <= 15;
      }
      return false;
    }).length;

    const maintenanceCount = devs.filter(d => d.status === 'maintenance').length;
    const inactiveCount = Math.max(0, devs.length - activeCount - maintenanceCount);

    return {
      success: true,
      data: {
        totalVehicles: devs.length,
        activeFleet: activeCount,
        maintenanceVehicles: maintenanceCount,
        inactiveFleet: inactiveCount,
        totalDrivers: drvs.length,
        upcomingMaintenanceCount: rules.length,
        devices: devs,
        drivers: drvs,
        events: evts,
        timestamp: new Date().toISOString()
      }
    };
  } catch (err) {
    console.warn('[Dashboard API Error]:', err.message);
    throw err;
  }
};
