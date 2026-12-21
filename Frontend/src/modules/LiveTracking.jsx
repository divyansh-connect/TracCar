import React, { useState, useEffect, useRef } from 'react';
import {
  Compass,
  Navigation,
  Activity,
  Layers,
  MapPin,
  Map as MapIcon,
  Search,
  Signal,
  CheckCircle,
  AlertTriangle,
  Play,
  Pause,
  RotateCcw,
  Square,
  FastForward,
  Calendar,
  Clock,
  Gauge,
  Layers3,
  Cpu,
  Radio,
  Sliders,
  Maximize2,
  Loader2,
  AlertCircle
} from 'lucide-react';
import L from 'leaflet';

import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { traccarGetDevices, traccarGetPositions, traccarGetRoutePositions } from '../services/traccarApi';

// Helper function to calculate Haversine distance in km
function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Helper to convert local date & time inputs to UTC ISO string
function formatLocalTimeToUtcIso(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);
  const localDate = new Date(year, month - 1, day, hours, minutes, 0, 0);
  return localDate.toISOString();
}

export default function LiveTracking({ vehicles }) {
  const gpsVehicles = vehicles.filter(v => v.gpsEnabled);
  const [activeTab, setActiveTab] = useState('live'); // 'live' or 'playback'

  // Live Stream States
  const [selectedVehicle, setSelectedVehicle] = useState(gpsVehicles[0] || null);
  const [searchTerm, setSearchTerm] = useState('');
  const [simulatedTime, setSimulatedTime] = useState(new Date());
  const [isPlayingLive, setIsPlayingLive] = useState(true);
  const [mapLayer, setMapLayer] = useState('vector'); // 'vector', 'street', 'satellite'

  // Real Traccar Devices State
  const [traccarDevices, setTraccarDevices] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(false);

  // Selected Device Position State (Live Mode)
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [selectedDevicePosition, setSelectedDevicePosition] = useState(null);
  const [fetchingPosition, setFetchingPosition] = useState(false);
  const [positionStatusText, setPositionStatusText] = useState(null);

  // ---------------- ROUTE PLAYBACK STATES ----------------
  const [selectedPlaybackDeviceId, setSelectedPlaybackDeviceId] = useState('');
  const [playbackDate, setPlaybackDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');

  const [routePositions, setRoutePositions] = useState([]);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState(null);

  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [isPlaybackRunning, setIsPlaybackRunning] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1); // 1x, 2x, 5x, 10x

  // Leaflet Map Refs
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersRef = useRef({});
  const polylineRef = useRef(null);
  const startEndMarkersRef = useRef([]);

  // Load Real Traccar Devices on mount
  useEffect(() => {
    let isMounted = true;
    async function loadDevices() {
      setLoadingDevices(true);
      try {
        const data = await traccarGetDevices();
        if (isMounted) {
          const devs = Array.isArray(data) ? data : [];
          setTraccarDevices(devs);
          if (devs.length > 0 && !selectedPlaybackDeviceId) {
            setSelectedPlaybackDeviceId(String(devs[0].id));
          }
        }
      } catch (err) {
        console.warn('[LiveTracking] Error fetching Traccar devices:', err.message);
        if (isMounted) setTraccarDevices([]);
      } finally {
        if (isMounted) setLoadingDevices(false);
      }
    }
    loadDevices();
    return () => { isMounted = false; };
  }, []);

  // Reset Playback state when switching session or device list changes
  useEffect(() => {
    setRoutePositions([]);
    setPlaybackIndex(0);
    setIsPlaybackRunning(false);
    setRouteError(null);
    if (traccarDevices.length > 0) {
      setSelectedPlaybackDeviceId(prev => {
        const exists = traccarDevices.some(d => String(d.id) === String(prev));
        return exists ? prev : String(traccarDevices[0].id);
      });
    } else {
      setSelectedPlaybackDeviceId('');
    }
  }, [traccarDevices]);

  // Handle Live Device Selection
  const handleSelectDevice = async (device) => {
    setSelectedDevice(device);
    setFetchingPosition(true);
    setPositionStatusText(null);

    try {
      const positions = await traccarGetPositions(device.id);
      const latestPos = Array.isArray(positions) && positions.length > 0 ? positions[positions.length - 1] : null;

      if (latestPos && typeof latestPos.latitude === 'number' && typeof latestPos.longitude === 'number') {
        setSelectedDevicePosition(latestPos);
      } else {
        setSelectedDevicePosition(null);
        setPositionStatusText('Location unavailable');
      }
    } catch (err) {
      console.warn('[LiveTracking] Position fetch error:', err.message);
      setSelectedDevicePosition(null);
      setPositionStatusText('Location unavailable');
    } finally {
      setFetchingPosition(false);
    }
  };

  const onlineDevicesCount = traccarDevices.filter(d => (d.status || '').toLowerCase() === 'online').length;

  const filteredTraccarDevices = traccarDevices.filter(d => {
    const term = searchTerm.toLowerCase();
    const nameStr = (d.name || '').toLowerCase();
    const uniqueIdStr = (d.uniqueId || '').toLowerCase();
    const phoneStr = (d.phone || d.attributes?.phone || '').toLowerCase();
    return nameStr.includes(term) || uniqueIdStr.includes(term) || phoneStr.includes(term);
  });

  // Handle Fetching Real Route History from Traccar GET /api/positions
  const handleLoadRouteHistory = async () => {
    if (!selectedPlaybackDeviceId) {
      setRouteError('Please select a vehicle device.');
      return;
    }
    if (!playbackDate || !startTime || !endTime) {
      setRouteError('Please select date, start time, and end time.');
      return;
    }

    const fromIso = formatLocalTimeToUtcIso(playbackDate, startTime);
    const toIso = formatLocalTimeToUtcIso(playbackDate, endTime);

    if (!fromIso || !toIso || new Date(toIso) <= new Date(fromIso)) {
      setRouteError('End time must be later than start time.');
      return;
    }

    // Reset current playback animation
    setIsPlaybackRunning(false);
    setPlaybackIndex(0);
    setLoadingRoute(true);
    setRouteError(null);
    setRoutePositions([]);

    try {
      const positions = await traccarGetRoutePositions({
        deviceId: selectedPlaybackDeviceId,
        from: fromIso,
        to: toIso
      });

      // Filter valid GPS coordinates
      const validPositions = (Array.isArray(positions) ? positions : []).filter(
        p => p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
      );

      // Sort chronologically by fixTime or deviceTime
      validPositions.sort((a, b) => {
        const timeA = new Date(a.fixTime || a.deviceTime || a.serverTime).getTime();
        const timeB = new Date(b.fixTime || b.deviceTime || b.serverTime).getTime();
        return timeA - timeB;
      });

      if (validPositions.length === 0) {
        setRouteError('No route history found for the selected vehicle and time range.');
        setRoutePositions([]);
      } else {
        setRoutePositions(validPositions);
        setPlaybackIndex(0);
      }
    } catch (err) {
      console.warn('[Route Playback] Fetch error:', err.message);
      setRouteError(err.message || 'Failed to fetch route history from Traccar.');
      setRoutePositions([]);
    } finally {
      setLoadingRoute(false);
    }
  };

  // Calculate Real Trip Metrics from routePositions
  const currentMetrics = React.useMemo(() => {
    if (!routePositions || routePositions.length === 0) {
      return {
        totalDistanceKm: '0.0 km',
        durationText: '0m',
        maxSpeedKm: '0 km/h',
        avgMovingSpeedKm: '0 km/h',
        idleTimeText: '0 mins'
      };
    }

    // 1. Total Distance via Haversine
    let totalKm = 0;
    for (let i = 1; i < routePositions.length; i++) {
      const prev = routePositions[i - 1];
      const curr = routePositions[i];
      totalKm += calculateHaversineKm(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
    }

    // 2. Trip Duration
    const firstTime = new Date(routePositions[0].fixTime || routePositions[0].deviceTime || routePositions[0].serverTime).getTime();
    const lastTime = new Date(routePositions[routePositions.length - 1].fixTime || routePositions[routePositions.length - 1].deviceTime || routePositions[routePositions.length - 1].serverTime).getTime();
    const diffMs = Math.max(0, lastTime - firstTime);
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const durationText = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

    // 3. Speed Conversions (Traccar raw speed is in knots: 1 knot = 1.852 km/h)
    const speedsKmh = routePositions.map(p => {
      const knots = typeof p.speed === 'number' ? p.speed : 0;
      return Math.round(knots * 1.852);
    });

    const maxSpeed = Math.max(0, ...speedsKmh);

    // 4. Avg Moving Speed
    const movingPositions = routePositions.filter((p, idx) => {
      const speedKmh = speedsKmh[idx];
      return p.attributes?.motion === true || speedKmh > 3;
    });

    let avgMovingSpeed = 0;
    if (movingPositions.length > 0) {
      const sumMovingSpeed = movingPositions.reduce((acc, p) => {
        const knots = typeof p.speed === 'number' ? p.speed : 0;
        return acc + Math.round(knots * 1.852);
      }, 0);
      avgMovingSpeed = Math.round(sumMovingSpeed / movingPositions.length);
    }

    // 5. Idle / Stop Time
    let idleMs = 0;
    for (let i = 1; i < routePositions.length; i++) {
      const prev = routePositions[i - 1];
      const curr = routePositions[i];
      const speedKmh = speedsKmh[i];
      const isIdle = curr.attributes?.motion === false || speedKmh <= 3;
      if (isIdle) {
        const prevTime = new Date(prev.fixTime || prev.deviceTime).getTime();
        const currTime = new Date(curr.fixTime || curr.deviceTime).getTime();
        const gap = currTime - prevTime;
        if (gap > 0 && gap < 30 * 60 * 1000) {
          idleMs += gap;
        }
      }
    }
    const idleMins = Math.floor(idleMs / (1000 * 60));

    return {
      totalDistanceKm: `${totalKm.toFixed(1)} km`,
      durationText,
      maxSpeedKm: `${maxSpeed} km/h`,
      avgMovingSpeedKm: `${avgMovingSpeed} km/h`,
      idleTimeText: `${idleMins} mins`
    };
  }, [routePositions]);

  // Current selected position during playback
  const currentPlaybackPosition = routePositions[playbackIndex] || routePositions[0] || null;

  // Tile Configs (Free high-resolution map tiles without API key requirements)
  const tileSources = {
    vector: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      attrib: '&copy; Esri &mdash; Street Map'
    },
    street: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attrib: '&copy; OpenStreetMap contributors'
    },
    satellite: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attrib: 'Tiles &copy; Esri'
    }
  };

  // Initialize Leaflet Map Instance
  useEffect(() => {
    let timerId = null;
    let handleResize = null;

    if (mapContainerRef.current && !mapInstanceRef.current) {
      const initialLat = selectedVehicle?.lat || 4.934;
      const initialLng = selectedVehicle?.lng || -55.271;

      const map = L.map(mapContainerRef.current, {
        center: [initialLat, initialLng],
        zoom: 6,
        zoomControl: false
      });

      const tileLayer = L.tileLayer(tileSources.vector.url, {
        attribution: tileSources.vector.attrib,
        maxZoom: 19
      }).addTo(map);

      tileLayerRef.current = tileLayer;
      mapInstanceRef.current = map;

      handleResize = () => {
        if (mapInstanceRef.current) {
          try { mapInstanceRef.current.invalidateSize(); } catch (e) {}
        }
      };
      window.addEventListener('resize', handleResize);

      timerId = setTimeout(() => {
        if (mapInstanceRef.current) {
          try { mapInstanceRef.current.invalidateSize(); } catch (e) {}
        }
      }, 300);
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      if (handleResize) window.removeEventListener('resize', handleResize);
      if (mapInstanceRef.current) {
        try { mapInstanceRef.current.remove(); } catch (e) {}
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Handle Map Layer Change
  useEffect(() => {
    let layerTimerId = null;
    if (!mapInstanceRef.current) return;
    const source = tileSources[mapLayer] || tileSources.vector;

    if (tileLayerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(tileLayerRef.current); } catch (e) {}
    }

    if (mapInstanceRef.current) {
      tileLayerRef.current = L.tileLayer(source.url, {
        attribution: source.attrib,
        maxZoom: 19
      }).addTo(mapInstanceRef.current);

      layerTimerId = setTimeout(() => {
        if (mapInstanceRef.current) {
          try { mapInstanceRef.current.invalidateSize(); } catch (e) {}
        }
      }, 150);
    }

    return () => {
      if (layerTimerId) clearTimeout(layerTimerId);
    };
  }, [mapLayer]);

  // Render Selected Traccar Device Marker on Map (Live Mode)
  useEffect(() => {
    if (!mapInstanceRef.current || activeTab !== 'live') return;
    const map = mapInstanceRef.current;

    if (polylineRef.current) {
      map.removeLayer(polylineRef.current);
      polylineRef.current = null;
    }
    startEndMarkersRef.current.forEach(m => map.removeLayer(m));
    startEndMarkersRef.current = [];

    Object.values(markersRef.current).forEach(m => map.removeLayer(m));
    markersRef.current = {};

    if (!selectedDevice || !selectedDevicePosition) return;

    const lat = selectedDevicePosition.latitude;
    const lng = selectedDevicePosition.longitude;

    if (typeof lat !== 'number' || typeof lng !== 'number') return;

    const devName = selectedDevice.name || `Tracker ${selectedDevice.id}`;
    const devStatus = (selectedDevice.status || 'unknown').toLowerCase();
    const rawSpeed = (selectedDevicePosition.speed || 0) * 1.852;
    const speedText = `${Math.round(rawSpeed)} km/h`;
    const addressText = selectedDevicePosition.address || selectedDevicePosition.attributes?.address || '';
    const fixTimeRaw = selectedDevicePosition.fixTime || selectedDevicePosition.serverTime || '';
    const fixTimeText = fixTimeRaw ? new Date(fixTimeRaw).toLocaleString() : '';

    const markerHtml = `
      <div class="relative flex items-center justify-center">
        <div class="absolute w-10 h-10 rounded-full bg-sky-500/40 animate-ping"></div>
        <div style="
          width: 34px; height: 34px; border-radius: 50%;
          background: ${devStatus === 'online' ? '#10b981' : (devStatus === 'offline' ? '#ef4444' : '#f59e0b')};
          border: 2.5px solid white; box-shadow: 0 4px 14px rgba(0,0,0,0.5);
          display: flex; align-items: center; justify-content: center;
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(${selectedDevicePosition.course || 0}deg)">
            <polygon points="12 2 19 21 12 17 5 21 12 2"></polygon>
          </svg>
        </div>
        <div style="
          position: absolute; top: -24px; white-space: nowrap;
          background: rgba(15, 23, 42, 0.95); color: white; padding: 2px 8px;
          border-radius: 6px; font-size: 11px; font-weight: bold; border: 1px solid #334155;
          box-shadow: 0 2px 6px rgba(0,0,0,0.4); pointer-events: none;
        ">
          ${devName}
        </div>
      </div>
    `;

    const customIcon = L.divIcon({
      className: 'leaflet-selected-device-icon',
      html: markerHtml,
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });

    const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);

    const popupContent = `
      <div class="p-2 min-w-[200px] font-sans">
        <div class="font-bold text-slate-900 text-sm mb-0.5">${devName}</div>
        <div class="text-xs text-slate-500 font-mono mb-2">ID: ${selectedDevice.uniqueId || selectedDevice.id}</div>
        <div class="space-y-1 text-[11px] bg-slate-100 p-2 rounded-lg">
          <div><span class="text-slate-400">Speed:</span> <b class="text-sky-600">${speedText}</b></div>
          <div><span class="text-slate-400">Status:</span> <b class="text-emerald-600 capitalize">${devStatus}</b></div>
          ${addressText ? `<div><span class="text-slate-400">Address:</span> <b>${addressText}</b></div>` : ''}
          ${fixTimeText ? `<div><span class="text-slate-400">Fix Time:</span> <b class="font-mono text-[10px]">${fixTimeText}</b></div>` : ''}
        </div>
      </div>
    `;

    marker.bindPopup(popupContent);
    marker.openPopup();

    markersRef.current[selectedDevice.id] = marker;
    map.flyTo([lat, lng], 13, { duration: 1.2 });
  }, [selectedDevice, selectedDevicePosition, activeTab]);

  // Render Route Playback Polyline & Start/End Markers on Map
  useEffect(() => {
    if (!mapInstanceRef.current || activeTab !== 'playback') return;
    const map = mapInstanceRef.current;

    Object.values(markersRef.current).forEach(m => map.removeLayer(m));
    markersRef.current = {};

    if (polylineRef.current) {
      map.removeLayer(polylineRef.current);
      polylineRef.current = null;
    }
    startEndMarkersRef.current.forEach(m => map.removeLayer(m));
    startEndMarkersRef.current = [];

    if (!routePositions || routePositions.length === 0) return;

    const latLngs = routePositions.map(p => [p.latitude, p.longitude]);
    const polyline = L.polyline(latLngs, {
      color: '#0ea5e9',
      weight: 5,
      opacity: 0.85,
      dashArray: '8, 8',
      lineCap: 'round'
    }).addTo(map);

    polylineRef.current = polyline;
    map.fitBounds(polyline.getBounds(), { padding: [50, 50] });

    // Start Pin (Green)
    const startPt = routePositions[0];
    const startIcon = L.divIcon({
      className: 'start-marker',
      html: `
        <div class="flex items-center gap-1.5 bg-emerald-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-full shadow-lg border border-white">
          <div class="w-2 h-2 rounded-full bg-white animate-pulse"></div>
          START
        </div>
      `,
      iconSize: [80, 24],
      iconAnchor: [40, 12]
    });
    const startMarker = L.marker([startPt.latitude, startPt.longitude], { icon: startIcon }).addTo(map);

    // End Pin (Red)
    const endPt = routePositions[routePositions.length - 1];
    const endIcon = L.divIcon({
      className: 'end-marker',
      html: `
        <div class="flex items-center gap-1.5 bg-rose-600 text-white font-bold text-[10px] px-2.5 py-1 rounded-full shadow-lg border border-white">
          <div class="w-2 h-2 rounded-full bg-white"></div>
          END
        </div>
      `,
      iconSize: [70, 24],
      iconAnchor: [35, 12]
    });
    const endMarker = L.marker([endPt.latitude, endPt.longitude], { icon: endIcon }).addTo(map);

    startEndMarkersRef.current = [startMarker, endMarker];
  }, [activeTab, routePositions]);

  // Update Animated Marker during Route Playback
  useEffect(() => {
    if (!mapInstanceRef.current || activeTab !== 'playback' || !currentPlaybackPosition) return;
    const map = mapInstanceRef.current;

    const lat = currentPlaybackPosition.latitude;
    const lng = currentPlaybackPosition.longitude;
    const speedKmh = Math.round((currentPlaybackPosition.speed || 0) * 1.852);
    const fixTimeRaw = currentPlaybackPosition.fixTime || currentPlaybackPosition.deviceTime || '';
    const formattedTime = fixTimeRaw ? new Date(fixTimeRaw).toLocaleTimeString() : '';

    const playbackIconHtml = `
      <div class="relative flex items-center justify-center">
        <div class="absolute w-12 h-12 rounded-full bg-sky-500/30 animate-ping"></div>
        <div style="
          width: 36px; height: 36px; border-radius: 50%;
          background: #0ea5e9; border: 3px solid white; box-shadow: 0 4px 14px rgba(0,0,0,0.5);
          display: flex; align-items: center; justify-content: center;
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(${currentPlaybackPosition.course || 0}deg)">
            <polygon points="12 2 19 21 12 17 5 21 12 2"></polygon>
          </svg>
        </div>
        <div style="
          position: absolute; top: -24px; white-space: nowrap;
          background: rgba(15, 23, 42, 0.95); color: #38b0f8; padding: 2px 8px;
          border-radius: 6px; font-size: 11px; font-weight: bold; border: 1px solid #0285c7;
          box-shadow: 0 2px 8px rgba(0,0,0,0.4); pointer-events: none;
        ">
          ${speedKmh} km/h &bull; ${formattedTime}
        </div>
      </div>
    `;

    const playbackIcon = L.divIcon({
      className: 'playback-active-marker',
      html: playbackIconHtml,
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    if (markersRef.current['playback_active']) {
      markersRef.current['playback_active'].setLatLng([lat, lng]);
      markersRef.current['playback_active'].setIcon(playbackIcon);
    } else {
      const m = L.marker([lat, lng], { icon: playbackIcon }).addTo(map);
      markersRef.current['playback_active'] = m;
    }

    map.panTo([lat, lng], { animate: true, duration: 0.3 });
  }, [playbackIndex, activeTab, currentPlaybackPosition]);

  // History Playback Animation Loop
  useEffect(() => {
    if (activeTab !== 'playback' || !isPlaybackRunning || !routePositions || routePositions.length === 0) return;

    const intervalTime = Math.max(100, 1000 / playbackSpeed);
    const interval = setInterval(() => {
      setPlaybackIndex(prev => {
        if (prev >= routePositions.length - 1) {
          setIsPlaybackRunning(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalTime);

    return () => clearInterval(interval);
  }, [isPlaybackRunning, playbackSpeed, activeTab, routePositions]);

  const handleFitAllVehicles = () => {
    if (!mapInstanceRef.current) return;
    if (activeTab === 'playback' && polylineRef.current) {
      mapInstanceRef.current.fitBounds(polylineRef.current.getBounds(), { padding: [50, 50] });
    } else if (Object.keys(markersRef.current).length > 0) {
      const group = L.featureGroup(Object.values(markersRef.current));
      if (group.getBounds().isValid()) {
        mapInstanceRef.current.fitBounds(group.getBounds(), { padding: [50, 50] });
      }
    }
  };

  return (
    <div className="space-y-4 text-sm">

      {/* Top Header Mode Switcher */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Live Tracking & Map</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Real-time GPS tracking stream and historical route playback timeline.</p>
        </div>

        {/* Mode Selector Pill */}
        <div className="p-1 bg-slate-100 dark:bg-slate-900 border dark:border-slate-800 rounded-2xl flex gap-1 font-bold text-xs">
          <button
            onClick={() => setActiveTab('live')}
            className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 ${
              activeTab === 'live'
                ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            Live Telematics
          </button>
          <button
            onClick={() => setActiveTab('playback')}
            className={`px-4 py-2 rounded-xl transition-all flex items-center gap-2 ${
              activeTab === 'playback'
                ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            Route Playback
          </button>
        </div>
      </div>

      {/* Main Map Container Shell */}
      <div className="h-[calc(100vh-14rem)] flex flex-col lg:flex-row gap-6">

        {/* Sidebar Controls Panel (Left) */}
        <div className="w-full lg:w-80 shrink-0 flex flex-col bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-4 overflow-hidden shadow-sm">

          {activeTab === 'live' ? (
            /* Live Stream Sidebar */
            <>
              <div className="space-y-3.5 mb-4">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-sm">Active GPS Trackers</h3>
                  <Badge variant="info">{onlineDevicesCount} ONLINE</Badge>
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search active trackers..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800/50 border dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {filteredTraccarDevices.map((device) => {
                  const isSelected = selectedDevice && selectedDevice.id === device.id;
                  const name = device.name || `Tracker ${device.id}`;
                  const rawStatus = (device.status || 'unknown').toLowerCase();
                  const model = device.model || device.attributes?.model || '';
                  const uniqueId = device.uniqueId || '';
                  const phone = device.phone || device.attributes?.phone || '';

                  return (
                    <button
                      key={device.id}
                      onClick={() => handleSelectDevice(device)}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                        isSelected
                          ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/20 shadow-sm'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 dark:border-slate-800'
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <span className="font-bold truncate text-slate-800 dark:text-slate-200 block text-xs">{name}</span>
                        {uniqueId ? <span className="text-[10px] text-slate-400 font-mono font-semibold block">ID: {uniqueId}</span> : null}
                        {phone ? <span className="text-[10px] text-slate-400 block">Tel: {phone}</span> : null}
                        {model ? <span className="text-[10px] text-sky-400 block">Model: {model}</span> : null}
                        {isSelected && positionStatusText ? (
                          <span className="text-[10px] text-amber-500 font-semibold block mt-1">{positionStatusText}</span>
                        ) : null}
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize ${
                          rawStatus === 'online' ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500' :
                          rawStatus === 'offline' ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-500' :
                          'bg-amber-50 dark:bg-amber-950/30 text-amber-500'
                        }`}>
                          {rawStatus}
                        </span>
                        {isSelected && fetchingPosition && (
                          <div className="w-3.5 h-3.5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mt-1" />
                        )}
                      </div>
                    </button>
                  );
                })}

                {filteredTraccarDevices.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-400">
                    {loadingDevices ? 'Loading devices from Traccar...' : 'No active trackers found'}
                  </div>
                )}
              </div>

              <div className="border-t dark:border-slate-800 pt-3 mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className={`w-2 h-2 rounded-full ${isPlayingLive ? 'bg-emerald-500 animate-ping' : 'bg-slate-500'}`} />
                  Telematics Socket Feed
                </span>
                <button
                  onClick={() => setIsPlayingLive(!isPlayingLive)}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500"
                >
                  {isPlayingLive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
              </div>
            </>
          ) : (
            /* Route Playback Filter Sidebar */
            <div className="space-y-4 flex-1 flex flex-col justify-between overflow-y-auto pr-1">
              <div className="space-y-3.5">
                <h3 className="font-bold text-sm flex items-center gap-2 border-b dark:border-slate-800 pb-2">
                  <Sliders className="w-4 h-4 text-sky-500" />
                  Route History Query
                </h3>

                {routeError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{routeError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Select Vehicle</label>
                  <select
                    value={selectedPlaybackDeviceId}
                    onChange={(e) => {
                      setSelectedPlaybackDeviceId(e.target.value);
                      setRoutePositions([]);
                      setPlaybackIndex(0);
                      setIsPlaybackRunning(false);
                      setRouteError(null);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl text-xs font-medium"
                  >
                    {traccarDevices.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name || `Tracker ${d.id}`} {d.uniqueId ? `(${d.uniqueId})` : ''}
                      </option>
                    ))}
                    {traccarDevices.length === 0 && (
                      <option value="">No devices available</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Playback Date</label>
                  <input
                    type="date"
                    value={playbackDate}
                    onChange={(e) => setPlaybackDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-400 mb-1">End Time</label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <Button
                  onClick={handleLoadRouteHistory}
                  disabled={loadingRoute || traccarDevices.length === 0}
                  className="w-full flex items-center justify-center gap-2 mt-2"
                >
                  {loadingRoute ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Fetching Traccar History...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      Load Route History
                    </>
                  )}
                </Button>
              </div>

              {/* Trip Summary Panel */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80 rounded-xl space-y-2.5 text-xs mt-3">
                <span className="font-bold text-slate-800 dark:text-slate-200 block border-b dark:border-slate-800 pb-1.5">
                  Trip Summary Metrics
                </span>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Distance:</span>
                  <span className="font-bold text-sky-500">{currentMetrics.totalDistanceKm}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Trip Duration:</span>
                  <span className="font-bold">{currentMetrics.durationText}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Max Speed:</span>
                  <span className="font-bold text-rose-500">{currentMetrics.maxSpeedKm}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Avg Moving Speed:</span>
                  <span className="font-bold">{currentMetrics.avgMovingSpeedKm}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Idle / Stop Time:</span>
                  <span className="font-bold text-amber-500">{currentMetrics.idleTimeText}</span>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Map Canvas Window (Right) */}
        <div className="flex-1 flex flex-col bg-slate-900 border dark:border-slate-800 rounded-2xl overflow-hidden relative shadow-sm">

          {/* Layer switcher & Controls */}
          <div className="absolute top-4 right-4 z-[1000] flex gap-2">
            <button
              onClick={handleFitAllVehicles}
              className="bg-white/90 dark:bg-slate-950/90 border dark:border-slate-800 p-2 rounded-xl shadow-lg backdrop-blur-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-300 transition-colors"
              title="Fit map view"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <div className="bg-white/95 dark:bg-slate-950/95 border dark:border-slate-800 rounded-xl shadow-lg backdrop-blur-md p-1.5 flex gap-1 text-[10px] font-bold text-slate-500">
              {['vector', 'street', 'satellite'].map(layer => (
                <button
                  key={layer}
                  onClick={() => setMapLayer(layer)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                    mapLayer === layer ? 'bg-sky-500 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-850'
                  }`}
                >
                  {layer}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Leaflet Map Container */}
          <div ref={mapContainerRef} className="flex-1 w-full h-full z-0" />

          {/* Interactive Playback Timeline Control Bar (Bottom Overlay) */}
          {activeTab === 'playback' && routePositions.length > 0 && (
            <div className="p-4 bg-white/95 dark:bg-slate-950/95 border-t dark:border-slate-800 backdrop-blur-md space-y-3 z-[1000]">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      if (playbackIndex >= routePositions.length - 1) {
                        setPlaybackIndex(0);
                        setIsPlaybackRunning(true);
                      } else {
                        setIsPlaybackRunning(!isPlaybackRunning);
                      }
                    }}
                    className="p-2 bg-sky-500 hover:bg-sky-600 text-white rounded-xl font-bold shadow-md transition-all active:scale-95 flex items-center gap-1"
                  >
                    {isPlaybackRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{isPlaybackRunning ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsPlaybackRunning(false);
                      setPlaybackIndex(0);
                    }}
                    className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-500 rounded-xl transition-all"
                    title="Stop / Reset to start"
                  >
                    <Square className="w-4 h-4" />
                  </button>

                  {/* Speed Multiplier Pill */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl font-bold text-[10px]">
                    {[1, 2, 5, 10].map(speed => (
                      <button
                        key={speed}
                        onClick={() => setPlaybackSpeed(speed)}
                        className={`px-2 py-1 rounded-lg transition-all ${
                          playbackSpeed === speed ? 'bg-sky-500 text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Waypoint time indicator */}
                <div className="text-right font-mono text-xs">
                  <span className="text-slate-400">Fix Time: </span>
                  <span className="font-bold text-sky-500">
                    {currentPlaybackPosition?.fixTime
                      ? new Date(currentPlaybackPosition.fixTime).toLocaleString()
                      : (currentPlaybackPosition?.deviceTime ? new Date(currentPlaybackPosition.deviceTime).toLocaleString() : 'N/A')}
                  </span>
                </div>
              </div>

              {/* Timeline Scrubbing Slider */}
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-slate-400 font-mono">
                  {routePositions[0]?.fixTime ? new Date(routePositions[0].fixTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : startTime}
                </span>
                <input
                  type="range"
                  min="0"
                  max={routePositions.length - 1}
                  value={playbackIndex}
                  onChange={(e) => setPlaybackIndex(parseInt(e.target.value))}
                  className="flex-1 accent-sky-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-800 rounded-lg"
                />
                <span className="text-[10px] text-slate-400 font-mono">
                  {routePositions[routePositions.length - 1]?.fixTime ? new Date(routePositions[routePositions.length - 1].fixTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : endTime}
                </span>
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
}
