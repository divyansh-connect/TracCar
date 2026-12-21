/**
 * WKT Parser and Serializer for Traccar Geofences.
 *
 * NOTE: Traccar uses a specialized WKT convention where coordinates are formatted as:
 * - CIRCLE (latitude longitude, radius_in_meters)
 * - POLYGON ((lat1 lon1, lat2 lon2, lat3 lon3, lat1 lon1))
 * - LINESTRING (lat1 lon1, lat2 lon2, ...)
 *
 * Leaflet also uses [latitude, longitude] for its coordinates (L.LatLng(lat, lng)).
 */

export function parseWkt(areaString) {
  if (!areaString || typeof areaString !== 'string') return null;
  const str = areaString.trim();

  // 1. Circle: CIRCLE (lat lon, radius)
  if (str.toUpperCase().startsWith('CIRCLE')) {
    const match = str.match(/CIRCLE\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*,\s*([-\d.]+)\s*\)/i);
    if (match) {
      const lat = parseFloat(match[1]);
      const lon = parseFloat(match[2]);
      const radius = parseFloat(match[3]);
      if (!isNaN(lat) && !isNaN(lon) && !isNaN(radius)) {
        return {
          type: 'circle',
          center: [lat, lon],
          radius: radius
        };
      }
    }
    return null;
  }

  // 2. Polygon: POLYGON ((lat1 lon1, lat2 lon2, ...))
  if (str.toUpperCase().startsWith('POLYGON')) {
    const startIdx = str.indexOf('((');
    const endIdx = str.lastIndexOf('))');
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const inner = str.slice(startIdx + 2, endIdx).trim();
      const tokens = inner.split(',').map(s => s.trim()).filter(Boolean);
      const coords = [];
      for (const token of tokens) {
        const parts = token.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
          const lat = parseFloat(parts[0]);
          const lon = parseFloat(parts[1]);
          if (!isNaN(lat) && !isNaN(lon)) {
            coords.push([lat, lon]);
          }
        }
      }
      if (coords.length >= 3) {
        return {
          type: 'polygon',
          coordinates: coords
        };
      }
    }
    return null;
  }

  // 3. Polyline: LINESTRING (lat1 lon1, lat2 lon2, ...)
  if (str.toUpperCase().startsWith('LINESTRING')) {
    const startIdx = str.indexOf('(');
    const endIdx = str.lastIndexOf(')');
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const inner = str.slice(startIdx + 1, endIdx).trim();
      const tokens = inner.split(',').map(s => s.trim()).filter(Boolean);
      const coords = [];
      for (const token of tokens) {
        const parts = token.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
          const lat = parseFloat(parts[0]);
          const lon = parseFloat(parts[1]);
          if (!isNaN(lat) && !isNaN(lon)) {
            coords.push([lat, lon]);
          }
        }
      }
      if (coords.length >= 2) {
        return {
          type: 'polyline',
          coordinates: coords
        };
      }
    }
    return null;
  }

  return null;
}

export function circleToWkt(lat, lon, radius) {
  const r = Math.max(1, Math.round(radius));
  return `CIRCLE (${Number(lat).toFixed(6)} ${Number(lon).toFixed(6)}, ${r})`;
}

export function polygonToWkt(latlngs) {
  if (!Array.isArray(latlngs) || latlngs.length < 3) return '';
  const pts = latlngs.map(p => Array.isArray(p) ? [p[0], p[1]] : [p.lat, p.lng]);
  // Traccar requires a closed ring (first and last coordinate match)
  const first = pts[0];
  const last = pts[pts.length - 1];
  const closed = (first[0] === last[0] && first[1] === last[1]) ? pts : [...pts, first];
  const str = closed.map(p => `${Number(p[0]).toFixed(6)} ${Number(p[1]).toFixed(6)}`).join(', ');
  return `POLYGON ((${str}))`;
}

export function polylineToWkt(latlngs) {
  if (!Array.isArray(latlngs) || latlngs.length < 2) return '';
  const pts = latlngs.map(p => Array.isArray(p) ? [p[0], p[1]] : [p.lat, p.lng]);
  const str = pts.map(p => `${Number(p[0]).toFixed(6)} ${Number(p[1]).toFixed(6)}`).join(', ');
  return `LINESTRING (${str})`;
}

export function formatAreaSummary(geometry, areaStr) {
  if (!geometry && areaStr) {
    geometry = parseWkt(areaStr);
  }
  if (!geometry) return 'Undefined geometry';
  if (geometry.type === 'circle') {
    const r = geometry.radius;
    const km2 = (Math.PI * Math.pow(r / 1000, 2)).toFixed(2);
    return `Circle (${r >= 1000 ? (r / 1000).toFixed(2) + ' km' : Math.round(r) + ' m'} r, ~${km2} km²)`;
  }
  if (geometry.type === 'polygon') {
    return `Polygon (${geometry.coordinates.length} points)`;
  }
  if (geometry.type === 'polyline') {
    return `Polyline (${geometry.coordinates.length} vertices)`;
  }
  return 'Custom zone';
}

export function validateGeometry(geometry) {
  if (!geometry) return 'Geometry definition is required';
  if (geometry.type === 'circle') {
    if (!geometry.center || isNaN(geometry.center[0]) || isNaN(geometry.center[1])) {
      return 'Circle must have a valid center coordinate';
    }
    if (!geometry.radius || geometry.radius <= 0) {
      return 'Circle radius must be greater than 0 meters';
    }
    return null;
  }
  if (geometry.type === 'polygon') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length < 3) {
      return 'Polygon must have at least 3 points';
    }
    return null;
  }
  if (geometry.type === 'polyline') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2) {
      return 'Polyline must have at least 2 points';
    }
    return null;
  }
  return 'Unsupported geometry type';
}
