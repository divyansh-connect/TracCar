import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  History,
  Search,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  Play,
  Filter,
  Download,
  Activity,
  ArrowRight,
  TrendingUp,
  Gauge,
  RotateCcw,
  Maximize2,
  X,
  Truck,
  HelpCircle,
  Loader2,
  AlertCircle
} from 'lucide-react';
import L from 'leaflet';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { traccarGetDevices, traccarGetRoutePositions } from '../services/traccarApi';

// Helper function to calculate Haversine distance in km
function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function Trips({ vehicles = [], onOpenExport }) {
  const navigate = useNavigate();

  // Devices & Filter States
  const [traccarDevices, setTraccarDevices] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  
  // Date & Time Filter States
  const [dateRangePreset, setDateRangePreset] = useState('today'); // 'today', 'yesterday', 'week', 'custom'
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('00:00');
  const [endTime, setEndTime] = useState('23:59');

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');

  // Trip Positions & State
  const [positions, setPositions] = useState([]);
  const [loadingPositions, setLoadingPositions] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  // Playback Modal Preview State
  const [playbackModalOpen, setPlaybackModalOpen] = useState(false);
  const [selectedTripForPlayback, setSelectedTripForPlayback] = useState(null);

  // Leaflet Map Refs for Modal Playback
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const polylineRef = useRef(null);
  const playbackMarkerRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackIndex, setPlaybackIndex] = useState(0);

  // Load Traccar Devices on Mount
  useEffect(() => {
    let isMounted = true;
    async function loadDevices() {
      setLoadingDevices(true);
      try {
        const devs = await traccarGetDevices();
        if (isMounted) {
          const validDevs = Array.isArray(devs) ? devs : [];
          setTraccarDevices(validDevs);
          if (validDevs.length > 0) {
            setSelectedDeviceId(String(validDevs[0].id));
          }
        }
      } catch (err) {
        console.warn('[Trips] Error fetching devices:', err.message);
        if (isMounted) setTraccarDevices([]);
      } finally {
        if (isMounted) setLoadingDevices(false);
      }
    }
    loadDevices();
    return () => { isMounted = false; };
  }, []);

  // Update dates based on presets
  const handlePresetChange = (preset) => {
    setDateRangePreset(preset);
    const today = new Date();
    if (preset === 'today') {
      const todayStr = today.toISOString().split('T')[0];
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'yesterday') {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      const yestStr = yest.toISOString().split('T')[0];
      setStartDate(yestStr);
      setEndDate(yestStr);
    } else if (preset === 'week') {
      const lastWeek = new Date(today);
      lastWeek.setDate(lastWeek.getDate() - 7);
      setStartDate(lastWeek.toISOString().split('T')[0]);
      setEndDate(today.toISOString().split('T')[0]);
    }
  };

  // Fetch Route History
  const fetchTripHistory = async () => {
    if (!selectedDeviceId) {
      setFetchError('Please select a vehicle device.');
      return;
    }

    setLoadingPositions(true);
    setFetchError(null);
    setPositions([]);

    try {
      const fromIso = new Date(`${startDate}T${startTime}:00`).toISOString();
      const toIso = new Date(`${endDate}T${endTime}:59`).toISOString();

      const resPositions = await traccarGetRoutePositions({
        deviceId: selectedDeviceId,
        from: fromIso,
        to: toIso
      });

      const validPositions = (Array.isArray(resPositions) ? resPositions : []).filter(
        p => p && typeof p.latitude === 'number' && typeof p.longitude === 'number'
      );

      validPositions.sort((a, b) => {
        const timeA = new Date(a.fixTime || a.deviceTime).getTime();
        const timeB = new Date(b.fixTime || b.deviceTime).getTime();
        return timeA - timeB;
      });

      if (validPositions.length === 0) {
        setFetchError('No trip GPS records found for the selected vehicle and date range.');
      } else {
        setPositions(validPositions);
      }
    } catch (err) {
      console.warn('[Trips] Error loading route positions:', err.message);
      setFetchError(err.message || 'Failed to fetch trip history from Traccar.');
    } finally {
      setLoadingPositions(false);
    }
  };

  // Initial Fetch when device changes
  useEffect(() => {
    if (selectedDeviceId) {
      fetchTripHistory();
    }
  }, [selectedDeviceId]);

  // Process raw position fixes into discrete Trips
  const tripsList = React.useMemo(() => {
    if (!positions || positions.length < 2) return [];

    const trips = [];
    let currentTripPositions = [positions[0]];

    for (let i = 1; i < positions.length; i++) {
      const prev = positions[i - 1];
      const curr = positions[i];

      const prevTime = new Date(prev.fixTime || prev.deviceTime).getTime();
      const currTime = new Date(curr.fixTime || curr.deviceTime).getTime();
      const timeGapMinutes = (currTime - prevTime) / (1000 * 60);

      // If gap is greater than 15 minutes, close current trip and start new trip
      if (timeGapMinutes > 15) {
        if (currentTripPositions.length >= 2) {
          trips.push(currentTripPositions);
        }
        currentTripPositions = [curr];
      } else {
        currentTripPositions.push(curr);
      }
    }

    if (currentTripPositions.length >= 2) {
      trips.push(currentTripPositions);
    }

    return trips.map((pts, index) => {
      const startPt = pts[0];
      const endPt = pts[pts.length - 1];

      let distanceKm = 0;
      let maxSpeedKmh = 0;
      let totalSpeedKmh = 0;

      pts.forEach((p, idx) => {
        const speedKmh = Math.round((p.speed || 0) * 1.852);
        if (speedKmh > maxSpeedKmh) maxSpeedKmh = speedKmh;
        totalSpeedKmh += speedKmh;

        if (idx > 0) {
          const prev = pts[idx - 1];
          distanceKm += calculateHaversineKm(prev.latitude, prev.longitude, p.latitude, p.longitude);
        }
      });

      const avgSpeedKmh = Math.round(totalSpeedKmh / pts.length);
      const startTimeStr = new Date(startPt.fixTime || startPt.deviceTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const endTimeStr = new Date(endPt.fixTime || endPt.deviceTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateStr = new Date(startPt.fixTime || startPt.deviceTime).toLocaleDateString();

      const startTimeMs = new Date(startPt.fixTime || startPt.deviceTime).getTime();
      const endTimeMs = new Date(endPt.fixTime || endPt.deviceTime).getTime();
      const durationMins = Math.max(1, Math.round((endTimeMs - startTimeMs) / (1000 * 60)));

      const startAddress = startPt.address || startPt.attributes?.address || `${startPt.latitude.toFixed(4)}, ${startPt.longitude.toFixed(4)}`;
      const endAddress = endPt.address || endPt.attributes?.address || `${endPt.latitude.toFixed(4)}, ${endPt.longitude.toFixed(4)}`;

      return {
        id: index + 1,
        date: dateStr,
        startTime: startTimeStr,
        endTime: endTimeStr,
        durationMinutes: durationMins,
        distanceKm: distanceKm.toFixed(1),
        maxSpeedKmh,
        avgSpeedKmh,
        startAddress,
        endAddress,
        startLat: startPt.latitude,
        startLng: startPt.longitude,
        endLat: endPt.latitude,
        endLng: endPt.longitude,
        positions: pts
      };
    }).reverse(); // Most recent trip first
  }, [positions]);

  // Overall metrics summary
  const summaryMetrics = React.useMemo(() => {
    const totalTrips = tripsList.length;
    const totalDist = tripsList.reduce((acc, t) => acc + parseFloat(t.distanceKm), 0).toFixed(1);
    const totalMins = tripsList.reduce((acc, t) => acc + t.durationMinutes, 0);
    const maxSpeed = tripsList.length > 0 ? Math.max(...tripsList.map(t => t.maxSpeedKmh)) : 0;

    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const durationText = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

    return {
      totalTrips,
      totalDist: `${totalDist} km`,
      durationText,
      maxSpeed: `${maxSpeed} km/h`
    };
  }, [tripsList]);

  // Selected Device metadata
  const selectedDeviceObj = traccarDevices.find(d => String(d.id) === String(selectedDeviceId));
  const matchedVehicle = vehicles.find(v => String(v.traccarDeviceId) === String(selectedDeviceId) || v.name === selectedDeviceObj?.name);

  // Filtered Trips List
  const filteredTrips = tripsList.filter(t => 
    t.startAddress.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.endAddress.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.date.includes(searchTerm)
  );

  // Handle Playback Modal Open
  const handleOpenPlayback = (trip) => {
    setSelectedTripForPlayback(trip);
    setPlaybackIndex(0);
    setIsPlaying(false);
    setPlaybackModalOpen(true);
  };

  // Initialize Modal Map
  useEffect(() => {
    if (!playbackModalOpen || !mapContainerRef.current || !selectedTripForPlayback) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        zoomControl: true
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;

    // Draw Polyline & Markers
    const pts = selectedTripForPlayback.positions;
    const latLngs = pts.map(p => [p.latitude, p.longitude]);

    if (polylineRef.current) map.removeLayer(polylineRef.current);
    const polyline = L.polyline(latLngs, { color: '#0ea5e9', weight: 4 }).addTo(map);
    polylineRef.current = polyline;
    map.fitBounds(polyline.getBounds(), { padding: [40, 40] });

    // Start Pin
    const startIcon = L.divIcon({
      html: `<div style="background:#10b981; color:white; font-size:10px; font-weight:bold; padding:2px 6px; border-radius:10px; border:2px solid white; box-shadow:0 2px 6px rgba(0,0,0,0.3);">START</div>`,
      iconSize: [50, 20],
      iconAnchor: [25, 10]
    });
    L.marker([pts[0].latitude, pts[0].longitude], { icon: startIcon }).addTo(map);

    // End Pin
    const endIcon = L.divIcon({
      html: `<div style="background:#ef4444; color:white; font-size:10px; font-weight:bold; padding:2px 6px; border-radius:10px; border:2px solid white; box-shadow:0 2px 6px rgba(0,0,0,0.3);">END</div>`,
      iconSize: [40, 20],
      iconAnchor: [20, 10]
    });
    L.marker([pts[pts.length - 1].latitude, pts[pts.length - 1].longitude], { icon: endIcon }).addTo(map);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [playbackModalOpen, selectedTripForPlayback]);

  // Modal Animation Loop
  useEffect(() => {
    if (!isPlaying || !selectedTripForPlayback) return;
    const interval = setInterval(() => {
      setPlaybackIndex(prev => {
        if (prev >= selectedTripForPlayback.positions.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [isPlaying, selectedTripForPlayback]);

  // Update animated marker
  useEffect(() => {
    if (!mapInstanceRef.current || !selectedTripForPlayback) return;
    const pt = selectedTripForPlayback.positions[playbackIndex];
    if (!pt) return;

    const currentSpeed = Math.round((pt.speed || 0) * 1.852);
    const markerHtml = `
      <div style="background:#0ea5e9; color:white; border-radius:50%; width:24px; height:24px; border:2px solid white; box-shadow:0 2px 8px rgba(0,0,0,0.4); display:flex; align-items:center; justify-content:center;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" style="transform: rotate(${pt.course || 0}deg)">
          <polygon points="12 2 19 21 12 17 5 21 12 2"></polygon>
        </svg>
      </div>
    `;
    const icon = L.divIcon({ html: markerHtml, iconSize: [24, 24], iconAnchor: [12, 12] });

    if (playbackMarkerRef.current) {
      playbackMarkerRef.current.setLatLng([pt.latitude, pt.longitude]);
    } else {
      playbackMarkerRef.current = L.marker([pt.latitude, pt.longitude], { icon }).addTo(mapInstanceRef.current);
    }
  }, [playbackIndex, selectedTripForPlayback]);

  return (
    <div className="space-y-6 text-sm">
      
      {/* Title & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Trips & History</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Review detailed trip routes, departure/arrival timestamps, travel distances, and historical playback.</p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenExport && (
            <Button variant="outline" onClick={() => onOpenExport('reports')} className="flex items-center gap-2">
              <Download className="w-4 h-4" />
              Export Trip Logs
            </Button>
          )}
          <Button variant="primary" onClick={() => navigate('/live-tracking')} className="flex items-center gap-2">
            <Play className="w-4 h-4" />
            Live Tracking Console
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs font-semibold block mb-1">Total Trips Logged</span>
            <span className="text-2xl font-bold text-slate-800 dark:text-slate-100">{summaryMetrics.totalTrips}</span>
          </div>
          <div className="p-3 bg-sky-50 dark:bg-sky-950/30 text-sky-500 rounded-xl">
            <History className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs font-semibold block mb-1">Total Distance Traveled</span>
            <span className="text-2xl font-bold text-emerald-500">{summaryMetrics.totalDist}</span>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-xl">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs font-semibold block mb-1">Drive Time Duration</span>
            <span className="text-2xl font-bold text-amber-500">{summaryMetrics.durationText}</span>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-500 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs font-semibold block mb-1">Peak Speed Recorded</span>
            <span className="text-2xl font-bold text-purple-500">{summaryMetrics.maxSpeed}</span>
          </div>
          <div className="p-3 bg-purple-50 dark:bg-purple-950/30 text-purple-500 rounded-xl">
            <Gauge className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-4 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
          
          {/* Vehicle Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 flex items-center gap-1">
              <Truck className="w-3.5 h-3.5" /> Select Vehicle
            </label>
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl text-xs font-medium"
            >
              {traccarDevices.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name || `Tracker ${d.id}`} {d.uniqueId ? `(${d.uniqueId})` : ''}
                </option>
              ))}
              {traccarDevices.length === 0 && <option value="">No vehicles available</option>}
            </select>
          </div>

          {/* Quick Date Presets */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Date Preset
            </label>
            <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs">
              {['today', 'yesterday', 'week'].map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetChange(preset)}
                  className={`flex-1 py-1 rounded-lg capitalize text-[11px] font-bold transition-all ${
                    dateRangePreset === preset ? 'bg-white dark:bg-slate-950 text-sky-500 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Date Pickers */}
          <div className="md:col-span-2 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">Start Date & Time</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); setDateRangePreset('custom'); }}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-xl text-xs"
                />
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-24 px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-xl text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-400 mb-1">End Date & Time</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => { setEndDate(e.target.value); setDateRangePreset('custom'); }}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-xl text-xs"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-24 px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-800 rounded-xl text-xs"
                />
              </div>
            </div>
          </div>

        </div>

        {/* Fetch CTA & Search Bar */}
        <div className="pt-2 border-t dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search start/end locations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800/50 border dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-sky-500"
            />
          </div>

          <Button onClick={fetchTripHistory} loading={loadingPositions} className="w-full sm:w-auto flex items-center gap-2">
            <Filter className="w-3.5 h-3.5" />
            Query Trip History
          </Button>
        </div>
      </div>

      {/* Error Message */}
      {fetchError && (
        <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 flex items-center gap-3 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {/* Trip Log Table */}
      <div className="p-6 rounded-2xl border dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <h3 className="font-bold text-sm tracking-tight flex items-center gap-2">
          <History className="w-4.5 h-4.5 text-sky-500" />
          Dispatched Trip Records
        </h3>

        {loadingPositions ? (
          <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
            <span className="text-xs font-medium">Fetching historical trip waypoints from Traccar...</span>
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="py-16 text-center text-slate-400 flex flex-col items-center justify-center">
            <HelpCircle className="w-10 h-10 text-slate-400 mb-2" />
            <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">No trips recorded for this selection</span>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">Try selecting a different date range or vehicle device above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="text-slate-400 border-b dark:border-slate-800">
                  <th className="pb-3 font-semibold">Trip ID / Date</th>
                  <th className="pb-3 font-semibold">Start Location</th>
                  <th className="pb-3 font-semibold">End Location</th>
                  <th className="pb-3 font-semibold">Distance</th>
                  <th className="pb-3 font-semibold">Duration</th>
                  <th className="pb-3 font-semibold">Speed Range</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-800/50">
                {filteredTrips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/50">
                    <td className="py-3.5 pr-2">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 dark:text-slate-200">Trip #{trip.id}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{trip.date} &bull; {trip.startTime}</span>
                      </div>
                    </td>
                    <td className="py-3.5 max-w-xs truncate text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{trip.startAddress}</span>
                      </div>
                    </td>
                    <td className="py-3.5 max-w-xs truncate text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="truncate">{trip.endAddress}</span>
                      </div>
                    </td>
                    <td className="py-3.5 font-bold text-sky-500 font-mono">
                      {trip.distanceKm} km
                    </td>
                    <td className="py-3.5 font-medium text-slate-600 dark:text-slate-400">
                      {trip.durationMinutes} mins
                    </td>
                    <td className="py-3.5">
                      <span className="px-2 py-0.5 rounded-full font-semibold text-[10px] bg-sky-50 dark:bg-sky-950/30 text-sky-600 dark:text-sky-400">
                        Avg {trip.avgSpeedKmh} / Max {trip.maxSpeedKmh} km/h
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenPlayback(trip)}
                        className="flex items-center gap-1.5 ml-auto"
                      >
                        <Play className="w-3.5 h-3.5 text-sky-500" />
                        Playback
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Route Playback Preview Modal */}
      {playbackModalOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setPlaybackModalOpen(false)} />
          <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col z-10 overflow-hidden text-xs animate-fade-in">
            <div className="p-4 border-b dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  Trip #{selectedTripForPlayback?.id} Playback Preview
                </h3>
                <span className="text-slate-400 text-[11px]">
                  {selectedTripForPlayback?.date} &bull; {selectedTripForPlayback?.distanceKm} km &bull; {selectedTripForPlayback?.durationMinutes} mins
                </span>
              </div>
              <button onClick={() => setPlaybackModalOpen(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Map Canvas */}
            <div className="h-96 w-full relative">
              <div ref={mapContainerRef} className="w-full h-full" />
            </div>

            {/* Playback Controls Footer */}
            <div className="p-4 border-t dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="flex items-center gap-1.5"
                >
                  <Play className="w-4 h-4" />
                  {isPlaying ? 'Pause' : 'Play Trajectory'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { setIsPlaying(false); setPlaybackIndex(0); }}
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex-1 max-w-md mx-4">
                <input
                  type="range"
                  min={0}
                  max={selectedTripForPlayback ? selectedTripForPlayback.positions.length - 1 : 0}
                  value={playbackIndex}
                  onChange={(e) => { setIsPlaying(false); setPlaybackIndex(parseInt(e.target.value)); }}
                  className="w-full accent-sky-500"
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPlaybackModalOpen(false);
                  navigate('/live-tracking');
                }}
              >
                Full Tracking Console
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
