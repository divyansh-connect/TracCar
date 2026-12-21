import {
  traccarGetTrips,
  traccarGetStops,
  traccarGetSummary,
  traccarGetEvents
} from '../services/traccarApi';

export const getReportsSummaryApi = async ({ deviceId, from, to } = {}) => {
  try {
    const summary = await traccarGetSummary({ deviceId, from, to });
    return { data: summary || [] };
  } catch (err) {
    console.warn('[Reports API] getReportsSummaryApi error:', err.message);
    return { data: [] };
  }
};

export const getTraccarTripsReportApi = async ({ deviceId, from, to } = {}) => {
  const trips = await traccarGetTrips({ deviceId, from, to });
  return { data: trips || [] };
};

export const getTraccarStopsReportApi = async ({ deviceId, from, to } = {}) => {
  const stops = await traccarGetStops({ deviceId, from, to });
  return { data: stops || [] };
};

export const getTraccarEventsReportApi = async ({ deviceId, from, to } = {}) => {
  const events = await traccarGetEvents({ deviceId, from, to });
  return { data: events || [] };
};

