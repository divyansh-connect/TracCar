import * as XLSX from 'xlsx';

/**
 * Sensitive fields that must NEVER be exported in public downloads
 */
const SENSITIVE_KEYS = ['password', 'secret', 'token', 'authkey', 'privatekey'];

/**
 * Date formatting helper
 */
export const formatDate = (val) => {
  if (!val) return 'Not available';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toISOString().replace('T', ' ').slice(0, 19);
  } catch (e) {
    return String(val);
  }
};

/**
 * Boolean formatting helper
 */
export const formatBoolean = (val) => {
  if (val === true) return 'Yes';
  if (val === false) return 'No';
  return 'No';
};

/**
 * Status formatting helper
 */
export const formatStatus = (val, disabled) => {
  if (disabled) return 'Disabled';
  if (!val) return 'Unknown';
  const s = String(val).toLowerCase();
  if (s === 'online') return 'Online';
  if (s === 'offline') return 'Offline';
  if (s === 'active') return 'Active';
  if (s === 'inactive') return 'Inactive';
  return String(val).charAt(0).toUpperCase() + String(val).slice(1);
};

/**
 * Infer module type from row attributes if moduleName is omitted or generic
 */
export const inferModuleFromData = (dataArray) => {
  if (!Array.isArray(dataArray) || dataArray.length === 0) return 'default';
  const sample = dataArray[0] || {};
  
  if ('plate' in sample || 'traccarDeviceId' in sample || 'trackerImei' in sample) return 'vehicles';
  if ('licenseNumber' in sample || 'experience' in sample || 'assignedVehicleId' in sample) return 'drivers';
  if ('email' in sample && ('administrator' in sample || 'userLimit' in sample || 'readonly' in sample)) return 'users';
  if ('startTime' in sample || 'endTime' in sample || 'startAddress' in sample) return 'trips';
  if ('severity' in sample || 'eventTime' in sample || 'read' in sample) return 'alerts';
  if ('area' in sample) return 'geofences';
  if ('parentId' in sample) return 'groups';
  if ('attribute' in sample && 'expression' in sample) return 'computed-attributes';
  if ('liters' in sample || 'pricePerLiter' in sample) return 'fuel';
  if ('serviceType' in sample || 'provider' in sample || 'garage' in sample) return 'maintenance-logs';
  if ('certificateType' in sample || 'issueDate' in sample) return 'keuring';
  
  return 'default';
};

/**
 * Module-specific business column mappers
 */
export const mapDataForExport = (moduleName, rawData = []) => {
  if (!Array.isArray(rawData) || rawData.length === 0) return [];

  const modKey = (moduleName || inferModuleFromData(rawData)).toLowerCase();

  switch (modKey) {
    case 'vehicles':
      return rawData.map(v => ({
        'Vehicle Name': v.name || v.plate || `Vehicle #${v.id}`,
        'GPS Device ID': String(v.uniqueId || v.traccarDeviceId || v.id || 'N/A'),
        'Vehicle Type': v.type || v.category || v.make || 'Truck',
        'GPS Device Model': v.model || 'Traccar Tracker',
        'Contact Number': v.phone || v.contact || 'N/A',
        'Current Status': formatStatus(v.status, v.disabled),
        'Last Location Update': formatDate(v.lastUpdate || v.serverTime || v.timestamp),
        'Device Expiry Date': (v.expirationTime || v.attributes?.expirationTime) ? formatDate(v.expirationTime || v.attributes?.expirationTime) : 'No Expiry',
        'Device Disabled?': formatBoolean(v.disabled),
        'Assigned Driver': v.driverName || v.attributes?.driverName || 'Unassigned'
      }));

    case 'drivers':
      return rawData.map(d => ({
        'Driver Name': d.name || 'N/A',
        'Driver Identifier': String(d.uniqueId || d.identifier || d.id || 'N/A'),
        'Contact Phone': d.phone || d.mobile || 'N/A',
        'Email Address': d.email || 'N/A',
        'License Number': String(d.attributes?.licenseNumber || d.license || d.uniqueId || 'N/A'),
        'Assigned Vehicle': d.assignedVehicle || d.vehicleName || 'Unassigned',
        'Status': d.disabled ? 'Inactive' : 'Active'
      }));

    case 'users':
    case 'clients':
      return rawData.map(u => ({
        'Client / User Name': u.name || u.email || `User #${u.id}`,
        'Email Address': u.email || 'N/A',
        'Phone Number': u.phone || 'N/A',
        'Role': u.administrator ? 'Administrator' : 'Client User',
        'Account Status': u.disabled ? 'Disabled' : u.readonly ? 'Read-Only' : 'Active',
        'Device Limit': u.deviceLimit === -1 ? 'Unlimited' : (u.deviceLimit ?? 0),
        'User Limit': u.userLimit === -1 ? 'Unlimited' : (u.userLimit ?? 0),
        'Expiration Date': u.expirationTime ? formatDate(u.expirationTime) : 'Never'
      }));

    case 'trips':
      return rawData.map(t => {
        const distanceKm = typeof t.distance === 'number' ? (t.distance / 1000).toFixed(2) : (t.distance || '0.00');
        const durationHrs = typeof t.duration === 'number' ? (t.duration / 3600000).toFixed(2) + ' hrs' : (t.duration || 'N/A');
        const avgSpeed = typeof t.averageSpeed === 'number' ? (t.averageSpeed * 1.852).toFixed(1) + ' km/h' : (t.averageSpeed || 'N/A');
        const maxSpeed = typeof t.maxSpeed === 'number' ? (t.maxSpeed * 1.852).toFixed(1) + ' km/h' : (t.maxSpeed || 'N/A');
        return {
          'Vehicle Name': t.deviceName || t.vehicleName || (t.deviceId ? `Device #${t.deviceId}` : 'Vehicle'),
          'Start Time': formatDate(t.startTime || t.start),
          'Start Address': t.startAddress || t.startPosition || 'Registered Location',
          'End Time': formatDate(t.endTime || t.end),
          'End Address': t.endAddress || t.endPosition || 'Registered Location',
          'Distance (km)': `${distanceKm} km`,
          'Duration': durationHrs,
          'Average Speed': avgSpeed,
          'Max Speed': maxSpeed,
          'Fuel Spent (L)': t.spentFuel ? `${t.spentFuel} L` : 'N/A'
        };
      });

    case 'alerts':
    case 'notifications':
      return rawData.map(n => ({
        'Alert Title': n.title || n.type || 'Alert',
        'Vehicle / Device': n.vehicleName || n.deviceName || (n.deviceId ? `Device #${n.deviceId}` : 'System'),
        'Alert Type': n.type || 'Info',
        'Severity': n.severity ? String(n.severity).toUpperCase() : 'INFO',
        'Message / Description': n.message || n.attributes?.message || 'System Notification',
        'Event Timestamp': formatDate(n.timestamp || n.serverTime || n.eventTime),
        'Read Status': n.read ? 'Read' : 'Unread'
      }));

    case 'reports':
      return rawData.map(r => ({
        'Vehicle Name': r.deviceName || r.name || (r.deviceId ? `Device #${r.deviceId}` : 'Vehicle'),
        'Distance Traveled (km)': typeof r.distance === 'number' ? `${(r.distance / 1000).toFixed(2)} km` : (r.distance || '0 km'),
        'Average Speed': typeof r.averageSpeed === 'number' ? `${(r.averageSpeed * 1.852).toFixed(1)} km/h` : 'N/A',
        'Max Speed': typeof r.maxSpeed === 'number' ? `${(r.maxSpeed * 1.852).toFixed(1)} km/h` : 'N/A',
        'Engine Hours': typeof r.engineHours === 'number' ? `${(r.engineHours / 3600000).toFixed(1)} hrs` : 'N/A',
        'Fuel Spent (L)': r.spentFuel ? `${r.spentFuel} L` : 'N/A'
      }));

    case 'geofences':
      return rawData.map(g => ({
        'Zone Name': g.name || 'Geofence Zone',
        'Description': g.description || 'N/A',
        'Area / Geometry': g.area ? (g.area.startsWith('POLYGON') ? 'Polygon Zone' : g.area.startsWith('CIRCLE') ? 'Circular Zone' : 'Custom Boundary') : 'Defined Area',
        'Status': 'Active'
      }));

    case 'groups':
      return rawData.map(g => ({
        'Group Name': g.name || 'Fleet Group',
        'Group ID': String(g.id || 'N/A'),
        'Parent Group': g.parentId ? `Group #${g.parentId}` : 'Root Group'
      }));

    case 'calendars':
      return rawData.map(c => ({
        'Calendar Name': c.name || 'Schedule Calendar',
        'Calendar ID': String(c.id || 'N/A'),
        'Schedule Data': c.data ? 'Active Schedule' : 'Standard'
      }));

    case 'computed-attributes':
    case 'attributes':
      return rawData.map(ca => ({
        'Attribute Description': ca.description || ca.attribute || 'Computed Attribute',
        'Target Key': ca.attribute || 'N/A',
        'Expression Logic': ca.expression || 'N/A',
        'Data Type': ca.type || 'String'
      }));

    case 'audit-logs':
    case 'events':
      return rawData.map(e => ({
        'Event Type': e.type || 'System Event',
        'Subject / Device': e.deviceId ? `Device #${e.deviceId}` : 'System',
        'Timestamp': formatDate(e.serverTime || e.eventTime || e.timestamp),
        'Event Details': e.attributes?.message || e.attributes?.description || `Event ${e.type}`
      }));

    case 'server-statistics':
    case 'statistics':
      return rawData.map(s => ({
        'Capture Timestamp': formatDate(s.captureTime || s.time),
        'Active Users': s.activeUsers ?? 0,
        'Active Devices': s.activeDevices ?? 0,
        'Messages Received': s.messagesReceived ?? 0,
        'Requests Handled': s.requests ?? 0
      }));

    case 'saved-commands':
    case 'commands':
      return rawData.map(cmd => ({
        'Command Title': cmd.description || cmd.type || 'Saved Command',
        'Command Type': cmd.type || 'Custom Command',
        'Text Channel': formatBoolean(cmd.textChannel)
      }));

    case 'notification-config':
      return rawData.map(nc => ({
        'Notification Type': nc.type || 'System Alert',
        'Delivery Channels': nc.notificators || 'Web Notification',
        'Always Alert?': formatBoolean(nc.always)
      }));

    case 'maintenance-rules':
      return rawData.map(mr => ({
        'Rule Name': mr.name || 'Maintenance Rule',
        'Maintenance Type': mr.type || 'Scheduled Service',
        'Start / Threshold (km)': mr.start ? `${mr.start} km` : 'N/A',
        'Status': 'Active'
      }));

    case 'fuel':
      return rawData.map(f => ({
        'Vehicle Name': f.vehicleName || (f.vehicleId ? `Vehicle #${f.vehicleId}` : 'Vehicle'),
        'Date': formatDate(f.date),
        'Liters Filled': f.liters ? `${f.liters} L` : 'N/A',
        'Total Cost': f.cost ? `$${f.cost}` : 'N/A',
        'Price / Liter': f.pricePerLiter ? `$${f.pricePerLiter}` : 'N/A',
        'Odometer (km)': f.odometer ? `${f.odometer} km` : 'N/A',
        'Location / Station': f.location || f.station || 'N/A'
      }));

    case 'maintenance-logs':
      return rawData.map(m => ({
        'Vehicle Name': m.vehicleName || (m.vehicleId ? `Vehicle #${m.vehicleId}` : 'Vehicle'),
        'Service Description': m.title || m.serviceType || m.description || 'Maintenance',
        'Service Date': formatDate(m.date || m.serviceDate),
        'Cost': m.cost ? `$${m.cost}` : 'N/A',
        'Provider / Garage': m.provider || m.garage || 'N/A',
        'Status': m.status || 'Completed'
      }));

    case 'keuring':
      return rawData.map(k => ({
        'Vehicle Name': k.vehicleName || (k.vehicleId ? `Vehicle #${k.vehicleId}` : 'Vehicle'),
        'Certificate Type': k.type || 'Inspection Certificate',
        'Issue Date': formatDate(k.issueDate || k.date),
        'Expiration Date': formatDate(k.expirationDate || k.dueDate),
        'Status': k.status || 'Valid'
      }));

    default:
      return rawData.map(item => {
        const row = {};
        Object.keys(item).forEach(key => {
          if (!SENSITIVE_KEYS.includes(key.toLowerCase()) && !['attributes', 'groupid', 'calendarid', 'positionid'].includes(key.toLowerCase())) {
            let val = item[key];
            if (typeof val === 'object' && val !== null) {
              val = 'N/A';
            }
            const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
            row[label] = sanitizeCellValue(val);
          }
        });
        return row;
      });
  }
};

/**
 * Sanitize cell values
 */
export const sanitizeCellValue = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (['=', '+', '-', '@'].some(char => trimmed.startsWith(char)) && isNaN(Number(trimmed))) {
      return `'${trimmed}`;
    }
    return trimmed;
  }
  return String(val);
};

/**
 * Sanitize an array of row objects for export
 */
export const sanitizeExportData = (dataArray) => {
  if (!Array.isArray(dataArray)) return [];
  return dataArray.map(item => {
    const cleanRow = {};
    Object.keys(item).forEach(key => {
      if (!SENSITIVE_KEYS.includes(key.toLowerCase())) {
        let val = item[key];
        if (typeof val === 'object' && val !== null) {
          val = 'N/A';
        }
        cleanRow[key] = sanitizeCellValue(val);
      }
    });
    return cleanRow;
  });
};

/**
 * Auto-fit column widths, freeze header, and enable autofilters for XLSX sheet
 */
export const enhanceWorksheet = (worksheet, dataArray) => {
  if (!dataArray || dataArray.length === 0) return;

  const headers = Object.keys(dataArray[0]);
  const colWidths = headers.map(key => {
    let maxLen = key.toString().length;
    dataArray.forEach(row => {
      const val = row[key];
      if (val !== null && val !== undefined) {
        const len = val.toString().length;
        if (len > maxLen) maxLen = len;
      }
    });
    return { wch: Math.min(Math.max(maxLen + 4, 14), 50) };
  });

  worksheet['!cols'] = colWidths;
  worksheet['!rows'] = [{ hpt: 24 }];
  worksheet['!views'] = [{ state: 'frozen', ySplit: 1 }];

  if (worksheet['!ref']) {
    worksheet['!autofilter'] = { ref: worksheet['!ref'] };
  }
};

/**
 * Export data array to an Excel (.xlsx) file download
 */
export const exportToExcel = (dataArray, filename = 'Report.xlsx', sheetName = 'Sheet1', moduleName = null) => {
  if (!Array.isArray(dataArray) || dataArray.length === 0) {
    throw new Error('No data records available to export.');
  }

  const mapped = mapDataForExport(moduleName, dataArray);
  const cleanData = sanitizeExportData(mapped);

  const worksheet = XLSX.utils.json_to_sheet(cleanData);
  enhanceWorksheet(worksheet, cleanData);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const safeFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, safeFilename);
};

/**
 * Export data array to a CSV (.csv) file download
 */
export const exportToCSV = (dataArray, filename = 'Report.csv', moduleName = null) => {
  if (!Array.isArray(dataArray) || dataArray.length === 0) {
    throw new Error('No data records available to export.');
  }

  const mapped = mapDataForExport(moduleName, dataArray);
  const cleanData = sanitizeExportData(mapped);

  const worksheet = XLSX.utils.json_to_sheet(cleanData);
  const csvOutput = XLSX.utils.sheet_to_csv(worksheet);

  const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const safeFilename = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.setAttribute('download', safeFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
