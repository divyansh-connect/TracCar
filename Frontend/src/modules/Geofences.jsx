import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Hexagon,
  Search,
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  AlertCircle,
  RefreshCw,
  Link2,
  Maximize2,
  Circle as CircleIcon,
  Spline,
  Calendar as CalendarIcon,
  X,
  Check,
  ChevronRight
} from 'lucide-react';
import L from 'leaflet';

import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';

import {
  getGeofencesApi,
  deleteGeofenceApi
} from '../api';
import {
  parseWkt,
  circleToWkt,
  polygonToWkt,
  polylineToWkt,
  formatAreaSummary
} from './geofences/geofenceUtils';
import GeofenceFormModal from './geofences/GeofenceFormModal';
import GeofenceLinkModal from './geofences/GeofenceLinkModal';

const TILE_LAYERS = {
  osm: {
    name: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors'
  },
  satellite: {
    name: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri &mdash; Satellite'
  },
  topo: {
    name: 'OpenTopoMap',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenTopoMap contributors'
  },
  cartoDark: {
    name: 'Dark Mode',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri &mdash; Dark Gray'
  }
};

export default function Geofences() {
  const [geofences, setGeofences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [shapeFilter, setShapeFilter] = useState('all'); // 'all' | 'circle' | 'polygon' | 'polyline'
  const [showHidden, setShowHidden] = useState(true);
  const [selectedGeofenceId, setSelectedGeofenceId] = useState(null);

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGeofence, setEditingGeofence] = useState(null);
  const [initialArea, setInitialArea] = useState('');

  const [linkingGeofence, setLinkingGeofence] = useState(null);
  const [deletingGeofence, setDeletingGeofence] = useState(null);

  // Drawing mode state
  const [drawMode, setDrawMode] = useState(null); // null | 'circle' | 'polygon' | 'polyline'
  const [drawPoints, setDrawPoints] = useState([]);
  const [circleCenter, setCircleCenter] = useState(null);
  const [currentRadius, setCurrentRadius] = useState(0);

  // Map state & refs
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const [activeTile, setActiveTile] = useState('osm');
  const [mapReady, setMapReady] = useState(false);

  const geofenceLayersRef = useRef({}); // { [id]: L.Layer }
  const drawLayerRef = useRef(null); // L.FeatureGroup for active drawing artifacts
  const guideLineRef = useRef(null);
  const guideCircleRef = useRef(null);

  // Fetch real geofences from Traccar API
  const fetchGeofences = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getGeofencesApi();
      const raw = Array.isArray(res?.data) ? res.data : [];
      setGeofences(raw);
    } catch (err) {
      setError(err.message || 'Failed to load geofences from Traccar');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGeofences();
  }, [fetchGeofences]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: true
    }).setView([5.8383, -55.1592], 12);

    L.control.zoom({ position: 'topright' }).addTo(map);

    const tile = L.tileLayer(TILE_LAYERS[activeTile].url, {
      attribution: TILE_LAYERS[activeTile].attribution,
      maxZoom: 19
    }).addTo(map);
    tileLayerRef.current = tile;

    const drawGroup = L.featureGroup().addTo(map);
    drawLayerRef.current = drawGroup;

    mapInstanceRef.current = map;
    setMapReady(true);

    return () => {
      setMapReady(false);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Ensure map size is accurately calculated when ready
  useEffect(() => {
    if (mapReady && mapInstanceRef.current) {
      const timer = setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [mapReady]);

  // Update base tile layer
  const switchTileLayer = (key) => {
    if (!mapInstanceRef.current || !TILE_LAYERS[key]) return;
    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }
    const tile = L.tileLayer(TILE_LAYERS[key].url, {
      attribution: TILE_LAYERS[key].attribution,
      maxZoom: 19
    }).addTo(mapInstanceRef.current);
    tileLayerRef.current = tile;
    setActiveTile(key);
  };

  // Render saved geofences on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    // Clear previous geofence layers
    Object.values(geofenceLayersRef.current).forEach(layer => {
      if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });
    geofenceLayersRef.current = {};

    const bounds = L.latLngBounds([]);

    geofences.forEach(geo => {
      const isHidden = Boolean(geo.attributes?.hide);
      if (isHidden && !showHidden) return;

      const parsed = parseWkt(geo.area);
      if (!parsed) return;

      const color = geo.attributes?.color || '#0ea5e9';
      const isSelected = geo.id === selectedGeofenceId;
      const weight = isSelected ? 4 : 2;
      const opacity = isSelected ? 0.9 : 0.7;
      const fillOpacity = isSelected ? 0.35 : 0.15;

      let layer = null;
      let geoBounds = null;

      if (parsed.type === 'circle' && parsed.center && parsed.radius > 0) {
        layer = L.circle(parsed.center, {
          radius: parsed.radius,
          color,
          fillColor: color,
          weight,
          opacity,
          fillOpacity
        });
        // Calculate geographical bounding box directly from coordinates (never calls unattached layer getBounds)
        geoBounds = L.latLng(parsed.center[0], parsed.center[1]).toBounds(parsed.radius * 2);
      } else if (parsed.type === 'polygon' && parsed.coordinates && parsed.coordinates.length >= 3) {
        layer = L.polygon(parsed.coordinates, {
          color,
          fillColor: color,
          weight,
          opacity,
          fillOpacity
        });
        geoBounds = L.latLngBounds(parsed.coordinates);
      } else if (parsed.type === 'polyline' && parsed.coordinates && parsed.coordinates.length >= 2) {
        layer = L.polyline(parsed.coordinates, {
          color,
          weight: Math.max(3, weight + 1),
          opacity
        });
        geoBounds = L.latLngBounds(parsed.coordinates);
      }

      if (layer) {
        layer.bindTooltip(geo.name || `Geofence #${geo.id}`, {
          permanent: false,
          direction: 'top',
          className: 'px-2 py-1 bg-slate-900 text-white rounded-lg text-xs shadow-md border-0'
        });

        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelectedGeofenceId(geo.id);
        });

        // Add layer to map before tracking
        layer.addTo(map);
        geofenceLayersRef.current[geo.id] = layer;

        if (geoBounds && typeof geoBounds.isValid === 'function' && geoBounds.isValid()) {
          bounds.extend(geoBounds);
        }
      }
    });

    // Auto-fit to geofences if no drawing is in progress and we haven't selected one
    if (bounds.isValid() && !selectedGeofenceId && !drawMode) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }

    return () => {
      if (mapInstanceRef.current) {
        Object.values(geofenceLayersRef.current).forEach(layer => {
          if (mapInstanceRef.current.hasLayer(layer)) {
            mapInstanceRef.current.removeLayer(layer);
          }
        });
      }
      geofenceLayersRef.current = {};
    };
  }, [mapReady, geofences, showHidden, selectedGeofenceId, drawMode]);

  // Zoom to a specific geofence
  const zoomToGeofence = useCallback((geo) => {
    if (!geo) return;
    setSelectedGeofenceId(geo.id);
    const map = mapInstanceRef.current;
    if (!map) return;

    // First attempt to compute bounds directly from the geometry coordinates
    const parsed = geo.area ? parseWkt(geo.area) : null;
    if (parsed) {
      if (parsed.type === 'circle' && parsed.center && parsed.radius > 0) {
        const circleBounds = L.latLng(parsed.center[0], parsed.center[1]).toBounds(parsed.radius * 2);
        if (circleBounds.isValid()) {
          map.fitBounds(circleBounds, { padding: [60, 60], maxZoom: 16 });
          return;
        }
      } else if (parsed.coordinates && parsed.coordinates.length > 0) {
        const polyBounds = L.latLngBounds(parsed.coordinates);
        if (polyBounds.isValid()) {
          map.fitBounds(polyBounds, { padding: [60, 60], maxZoom: 16 });
          return;
        }
      }
    }

    // Fallback to attached layer if available
    const layer = geofenceLayersRef.current[geo.id];
    if (layer && map.hasLayer(layer)) {
      try {
        if (typeof layer.getBounds === 'function') {
          const b = layer.getBounds();
          if (b && typeof b.isValid === 'function' && b.isValid()) {
            map.fitBounds(b, { padding: [60, 60], maxZoom: 16 });
            return;
          }
        }
        if (typeof layer.getLatLng === 'function') {
          map.setView(layer.getLatLng(), 15);
          return;
        }
      } catch (err) {
        console.warn('[Geofences] Error zooming to layer bounds:', err);
      }
    }
  }, []);

  // Fit all geofences
  const fitAllGeofences = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const bounds = L.latLngBounds([]);

    geofences.forEach(geo => {
      const isHidden = Boolean(geo.attributes?.hide);
      if (isHidden && !showHidden) return;

      const parsed = parseWkt(geo.area);
      if (!parsed) return;

      if (parsed.type === 'circle' && parsed.center && parsed.radius > 0) {
        const cb = L.latLng(parsed.center[0], parsed.center[1]).toBounds(parsed.radius * 2);
        if (cb.isValid()) bounds.extend(cb);
      } else if (parsed.coordinates && parsed.coordinates.length > 0) {
        const pb = L.latLngBounds(parsed.coordinates);
        if (pb.isValid()) bounds.extend(pb);
      }
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  };

  // ------------------ INTERACTIVE DRAWING LOGIC ------------------
  const cancelDrawing = () => {
    setDrawMode(null);
    setDrawPoints([]);
    setCircleCenter(null);
    setCurrentRadius(0);
    if (drawLayerRef.current) drawLayerRef.current.clearLayers();
    if (guideLineRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.removeLayer(guideLineRef.current);
      guideLineRef.current = null;
    }
    if (guideCircleRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.removeLayer(guideCircleRef.current);
      guideCircleRef.current = null;
    }
  };

  const startDrawMode = (mode) => {
    cancelDrawing();
    setDrawMode(mode);
  };

  const completeDrawing = () => {
    if (!drawMode) return;
    let wktResult = '';

    if (drawMode === 'circle' && circleCenter && currentRadius > 0) {
      wktResult = circleToWkt(circleCenter[0], circleCenter[1], currentRadius);
    } else if (drawMode === 'polygon' && drawPoints.length >= 3) {
      wktResult = polygonToWkt(drawPoints);
    } else if (drawMode === 'polyline' && drawPoints.length >= 2) {
      wktResult = polylineToWkt(drawPoints);
    }

    if (wktResult) {
      setInitialArea(wktResult);
      setEditingGeofence(null);
      setIsFormOpen(true);
    }
    cancelDrawing();
  };

  // Map click & mousemove handlers for interactive drawing
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !drawMode) return;

    map.getContainer().style.cursor = 'crosshair';

    const onMapClick = (e) => {
      const lat = e.latlng.lat;
      const lng = e.latlng.lng;

      if (drawMode === 'circle') {
        if (!circleCenter) {
          // First click: define center
          setCircleCenter([lat, lng]);
          const centerMarker = L.circleMarker([lat, lng], {
            radius: 5,
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 1
          });
          drawLayerRef.current.addLayer(centerMarker);
        } else {
          // Second click: fix radius & finish
          const r = map.distance(circleCenter, [lat, lng]);
          const wkt = circleToWkt(circleCenter[0], circleCenter[1], r);
          setInitialArea(wkt);
          setEditingGeofence(null);
          setIsFormOpen(true);
          cancelDrawing();
        }
      } else if (drawMode === 'polygon' || drawMode === 'polyline') {
        const nextPts = [...drawPoints, [lat, lng]];
        setDrawPoints(nextPts);

        const pointMarker = L.circleMarker([lat, lng], {
          radius: 4,
          color: '#0284c7',
          fillColor: '#ffffff',
          fillOpacity: 1
        });
        drawLayerRef.current.addLayer(pointMarker);

        // Update drawn line on map
        if (nextPts.length >= 2) {
          if (guideLineRef.current) {
            map.removeLayer(guideLineRef.current);
          }
          const line = drawMode === 'polygon'
            ? L.polygon(nextPts, { color: '#0284c7', fillColor: '#38bdf8', fillOpacity: 0.2, weight: 2 })
            : L.polyline(nextPts, { color: '#0284c7', weight: 3 });
          line.addTo(drawLayerRef.current);
          guideLineRef.current = line;
        }
      }
    };

    const onMouseMove = (e) => {
      if (drawMode === 'circle' && circleCenter) {
        const r = map.distance(circleCenter, [e.latlng.lat, e.latlng.lng]);
        setCurrentRadius(Math.round(r));

        if (guideCircleRef.current) {
          guideCircleRef.current.setRadius(r);
        } else {
          guideCircleRef.current = L.circle(circleCenter, {
            radius: r,
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.2,
            weight: 2,
            dashArray: '5, 5'
          }).addTo(map);
        }
      }
    };

    map.on('click', onMapClick);
    map.on('mousemove', onMouseMove);

    return () => {
      map.off('click', onMapClick);
      map.off('mousemove', onMouseMove);
      map.getContainer().style.cursor = '';
    };
  }, [drawMode, circleCenter, drawPoints]);

  // Filtering geofences
  const filteredGeofences = geofences.filter(geo => {
    const term = searchTerm.toLowerCase().trim();
    if (term) {
      const nameMatch = (geo.name || '').toLowerCase().includes(term);
      const descMatch = (geo.description || '').toLowerCase().includes(term);
      const idMatch = String(geo.id || '').includes(term);
      if (!nameMatch && !descMatch && !idMatch) return false;
    }

    if (shapeFilter !== 'all') {
      const parsed = parseWkt(geo.area);
      if (parsed?.type !== shapeFilter) return false;
    }

    return true;
  });

  const handleDeleteGeofence = async () => {
    if (!deletingGeofence) return;
    try {
      await deleteGeofenceApi(deletingGeofence.id);
      setDeletingGeofence(null);
      await fetchGeofences();
    } catch (err) {
      alert(`Failed to delete geofence: ${err.message}`);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] w-full overflow-hidden bg-slate-50 dark:bg-slate-950">
      
      {/* Top action header */}
      <div className="px-5 py-3 bg-white dark:bg-slate-900 border-b dark:border-slate-800 flex items-center justify-between z-10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-sky-50 dark:bg-sky-950/40 text-sky-500 rounded-xl border border-sky-100 dark:border-sky-900/40">
            <Hexagon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
                Geofences Management
              </h1>
              <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-sky-100 dark:bg-sky-950/40 text-sky-600">
                {geofences.length}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Create, view boundaries, and assign perimeter alert rules to devices.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchGeofences}
            disabled={loading}
            className="flex items-center gap-1.5"
            title="Refresh Geofences from Traccar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>

          <Button
            size="sm"
            onClick={() => {
              setEditingGeofence(null);
              setInitialArea('');
              setIsFormOpen(true);
            }}
            className="flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Geofence</span>
          </Button>
        </div>
      </div>

      {/* Main split viewport: Left list, Right map */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">

        {/* ---------------- LEFT PANE: GEOFENCES LIST ---------------- */}
        <div className="w-full md:w-96 lg:w-[420px] bg-white dark:bg-slate-900 border-r dark:border-slate-800 flex flex-col shrink-0 z-10 shadow-sm overflow-hidden">
          
          {/* Drawing Mode Toolbar */}
          <div className="p-3 border-b dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Draw on Map
              </span>
              {drawMode && (
                <button
                  type="button"
                  onClick={cancelDrawing}
                  className="text-[11px] text-rose-500 hover:underline font-semibold"
                >
                  Cancel
                </button>
              )}
            </div>

            {drawMode ? (
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-xs text-sky-800 dark:text-sky-300 space-y-2 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-bold capitalize flex items-center gap-1.5">
                    {drawMode === 'circle' && <CircleIcon className="w-3.5 h-3.5 text-sky-500" />}
                    {drawMode === 'polygon' && <Hexagon className="w-3.5 h-3.5 text-sky-500" />}
                    {drawMode === 'polyline' && <Spline className="w-3.5 h-3.5 text-sky-500" />}
                    Drawing {drawMode}
                  </span>
                  {(drawMode === 'polygon' || drawMode === 'polyline') && drawPoints.length >= (drawMode === 'polygon' ? 3 : 2) && (
                    <Button size="sm" variant="primary" onClick={completeDrawing} className="py-0.5 px-2.5 text-xs">
                      Finish
                    </Button>
                  )}
                </div>

                <p className="text-[11px] opacity-90 leading-tight">
                  {drawMode === 'circle' && !circleCenter && 'Click on the map to set the circle center.'}
                  {drawMode === 'circle' && circleCenter && `Move cursor to scale radius (${currentRadius}m), click to save.`}
                  {drawMode === 'polygon' && `Click map to place points (${drawPoints.length} placed). Need at least 3 points.`}
                  {drawMode === 'polyline' && `Click map to add line vertices (${drawPoints.length} placed). Need at least 2 points.`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => startDrawMode('circle')}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white dark:bg-slate-800 border dark:border-slate-700 hover:border-sky-500 hover:text-sky-500 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all shadow-sm"
                >
                  <CircleIcon className="w-3.5 h-3.5 text-sky-500" />
                  <span>Circle</span>
                </button>
                <button
                  type="button"
                  onClick={() => startDrawMode('polygon')}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white dark:bg-slate-800 border dark:border-slate-700 hover:border-sky-500 hover:text-sky-500 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all shadow-sm"
                >
                  <Hexagon className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Polygon</span>
                </button>
                <button
                  type="button"
                  onClick={() => startDrawMode('polyline')}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white dark:bg-slate-800 border dark:border-slate-700 hover:border-sky-500 hover:text-sky-500 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-all shadow-sm"
                >
                  <Spline className="w-3.5 h-3.5 text-purple-500" />
                  <span>Polyline</span>
                </button>
              </div>
            )}
          </div>

          {/* Search & Filters */}
          <div className="p-3 border-b dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                id="geofence-search-input"
                type="text"
                placeholder="Search geofences by name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <div className="flex gap-1">
                {['all', 'circle', 'polygon', 'polyline'].map(shp => (
                  <button
                    key={shp}
                    type="button"
                    onClick={() => setShapeFilter(shp)}
                    className={`px-2 py-0.5 rounded-lg capitalize text-[11px] font-medium transition-all ${
                      shapeFilter === shp
                        ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-600 font-bold'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {shp}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-500">
                <input
                  type="checkbox"
                  checked={showHidden}
                  onChange={(e) => setShowHidden(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-500 rounded"
                />
                <span>Show Hidden</span>
              </label>
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto divide-y dark:divide-slate-800">
            {loading ? (
              <div className="p-8 text-center text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
                <span className="text-xs">Loading geofences from Traccar...</span>
              </div>
            ) : error ? (
              <div className="p-4 m-3 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 text-rose-600 text-xs space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Failed to load geofences</span>
                </div>
                <p className="text-[11px] break-all opacity-90">{error}</p>
                <Button size="sm" variant="secondary" onClick={fetchGeofences}>Retry</Button>
              </div>
            ) : filteredGeofences.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2">
                <Hexagon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <span className="text-xs font-semibold block text-slate-600 dark:text-slate-300">
                  {searchTerm ? 'No matching geofences' : 'No geofences created'}
                </span>
                <p className="text-[11px] max-w-xs mx-auto">
                  {searchTerm
                    ? `No geofences match "${searchTerm}".`
                    : 'Draw a boundary on the map or click Add Geofence to create your first virtual perimeter.'}
                </p>
              </div>
            ) : (
              filteredGeofences.map(geo => {
                const parsed = parseWkt(geo.area);
                const color = geo.attributes?.color || '#0ea5e9';
                const isSelected = geo.id === selectedGeofenceId;
                const isHidden = Boolean(geo.attributes?.hide);

                return (
                  <div
                    key={geo.id}
                    onClick={() => zoomToGeofence(geo)}
                    className={`p-3.5 cursor-pointer transition-all hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-start gap-3 ${
                      isSelected
                        ? 'bg-sky-50/70 dark:bg-sky-950/30 border-l-4 border-l-sky-500'
                        : ''
                    }`}
                  >
                    <div
                      className="w-3.5 h-3.5 rounded-full mt-1 shrink-0 border border-white dark:border-slate-900 shadow-sm"
                      style={{ backgroundColor: color }}
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                          {geo.name}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-slate-400">
                          #{geo.id}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize font-medium">
                          {parsed?.type || 'zone'}
                        </span>
                        <span className="text-slate-400">
                          {formatAreaSummary(parsed, geo.area)}
                        </span>
                        {isHidden && (
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 text-[10px] font-semibold">
                            <EyeOff className="w-3 h-3" /> Hidden
                          </span>
                        )}
                        {geo.calendarId > 0 && (
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 text-[10px] font-semibold">
                            <CalendarIcon className="w-3 h-3" /> Cal #{geo.calendarId}
                          </span>
                        )}
                      </div>

                      {geo.description && (
                        <p className="text-[11px] text-slate-400 truncate">
                          {geo.description}
                        </p>
                      )}

                      {/* Action buttons */}
                      <div
                        className="pt-1.5 flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          id={`link-geofence-${geo.id}`}
                          onClick={() => setLinkingGeofence(geo)}
                          title="Link Devices to this Geofence"
                          className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 hover:bg-emerald-100 rounded-lg transition-colors"
                        >
                          <Link2 className="w-3 h-3" /> Link Devices
                        </button>

                        <button
                          type="button"
                          id={`edit-geofence-${geo.id}`}
                          onClick={() => {
                            setEditingGeofence(geo);
                            setInitialArea('');
                            setIsFormOpen(true);
                          }}
                          title="Edit Geofence details"
                          className="p-1 text-slate-400 hover:text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-950/20 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          id={`delete-geofence-${geo.id}`}
                          onClick={() => setDeletingGeofence(geo)}
                          title="Delete Geofence"
                          className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ---------------- RIGHT PANE: INTERACTIVE LEAFLET MAP ---------------- */}
        <div className="flex-1 h-full relative overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-full z-0" />

          {/* Map Overlay Controls */}
          <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
            <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border dark:border-slate-800 p-1 rounded-xl shadow-lg flex items-center gap-1 text-xs">
              {Object.keys(TILE_LAYERS).map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchTileLayer(key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                    activeTile === key
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {TILE_LAYERS[key].name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fitAllGeofences}
              className="self-start p-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border dark:border-slate-800 rounded-xl shadow-lg text-slate-600 dark:text-slate-300 hover:text-sky-500 transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Fit map to all geofences"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Fit All</span>
            </button>
          </div>

          {/* Active drawing hint on map */}
          {drawMode && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 bg-slate-900/90 text-white backdrop-blur-md px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs border border-slate-700 animate-slide-up">
              <div className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-ping" />
              <span>
                {drawMode === 'circle' && !circleCenter && 'Click anywhere on map to set circle center.'}
                {drawMode === 'circle' && circleCenter && `Radius: ${currentRadius}m. Click again to complete.`}
                {drawMode === 'polygon' && `Click points to draw boundary (${drawPoints.length} added).`}
                {drawMode === 'polyline' && `Click points to draw route corridor (${drawPoints.length} added).`}
              </span>

              {(drawMode === 'polygon' || drawMode === 'polyline') && drawPoints.length >= (drawMode === 'polygon' ? 3 : 2) && (
                <button
                  type="button"
                  onClick={completeDrawing}
                  className="px-2.5 py-1 bg-sky-500 hover:bg-sky-600 text-white rounded-lg font-bold transition-all text-xs"
                >
                  Save Shape
                </button>
              )}

              <button
                type="button"
                onClick={cancelDrawing}
                className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ---------------- CREATE / EDIT GEOFENCE MODAL ---------------- */}
      <GeofenceFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingGeofence(null);
          setInitialArea('');
        }}
        geofence={editingGeofence}
        initialArea={initialArea}
        onSaved={async (saved) => {
          await fetchGeofences();
          if (saved?.id) {
            setSelectedGeofenceId(saved.id);
          }
        }}
      />

      {/* ---------------- SEPARATE LINK DEVICES MODAL ---------------- */}
      <GeofenceLinkModal
        isOpen={Boolean(linkingGeofence)}
        onClose={() => setLinkingGeofence(null)}
        geofence={linkingGeofence}
        onChanged={fetchGeofences}
      />

      {/* ---------------- DELETE CONFIRMATION DIALOG ---------------- */}
      <ConfirmDialog
        isOpen={Boolean(deletingGeofence)}
        onClose={() => setDeletingGeofence(null)}
        onConfirm={handleDeleteGeofence}
        title="Delete Geofence"
        message={`Are you sure you want to delete geofence "${deletingGeofence?.name}" (ID #${deletingGeofence?.id})? Device perimeter monitoring and alert rules for this zone will be permanently deactivated.`}
      />

    </div>
  );
}
