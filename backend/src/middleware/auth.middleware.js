import { REQUIRE_AUTH, TRACCAR_BASE_URL, API_SECRET_KEY } from '../config/env.js';

/**
 * Authentication Middleware for FleetFlow Photo API
 *
 * In production (REQUIRE_AUTH=true):
 * - Accepts a valid Traccar session (by validating incoming Traccar cookies/headers with Traccar's /api/session)
 * - OR accepts a pre-shared service API key via header `x-api-key` or `Authorization: Bearer <API_SECRET_KEY>`
 *
 * In development (REQUIRE_AUTH=false):
 * - Bypasses authentication checks for rapid local iteration while remaining secure by default in production.
 */
export async function authenticateRequest(req, res, next) {
  // If authentication is disabled (local dev configuration)
  if (!REQUIRE_AUTH) {
    return next();
  }

  // 1. Check API Key if configured
  const apiKeyHeader = req.headers['x-api-key'];
  const authHeader = req.headers['authorization'];
  if (API_SECRET_KEY) {
    if (apiKeyHeader && apiKeyHeader === API_SECRET_KEY) {
      req.authSource = 'api-key';
      return next();
    }
    if (authHeader && authHeader === `Bearer ${API_SECRET_KEY}`) {
      req.authSource = 'api-key';
      return next();
    }
  }

  // 2. Validate Traccar Session
  // Forward incoming cookie or Traccar auth header to Traccar /api/session
  const cookieHeader = req.headers['cookie'];
  if (!cookieHeader && !authHeader) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in to Traccar or provide an authorized session.'
    });
  }

  try {
    const traccarHeaders = {};
    if (cookieHeader) traccarHeaders['Cookie'] = cookieHeader;
    if (authHeader) traccarHeaders['Authorization'] = authHeader;

    const traccarRes = await fetch(`${TRACCAR_BASE_URL}/api/session`, {
      method: 'GET',
      headers: traccarHeaders
    });

    if (traccarRes.ok) {
      const userData = await traccarRes.json().catch(() => ({}));
      req.user = userData;
      req.authSource = 'traccar-session';
      return next();
    }

    return res.status(401).json({
      success: false,
      message: 'Invalid or expired Traccar session. Please log in again.'
    });
  } catch (err) {
    console.error(`[Auth Middleware] Traccar session check failed: ${err.message}`);
    return res.status(502).json({
      success: false,
      message: 'Unable to verify session with Traccar authentication server.'
    });
  }
}
