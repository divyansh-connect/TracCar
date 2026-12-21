# FleetFlow FMS — Frontend API Integration Architecture

This document describes the centralized API client and service layer connecting the React frontend to the Express/Prisma/MySQL backend.

---

## 1. Environment Configuration

The frontend uses Vite environment variables.

* **Development Config** (`Frontend/.env`):
  ```env
  VITE_API_BASE_URL=http://localhost:5000/api/v1
  ```
* **Template Config** (`Frontend/.env.example`):
  ```env
  VITE_API_BASE_URL=http://localhost:5000/api/v1
  ```

---

## 2. Central API Client (`src/api/client.js`)

All HTTP communication is routed through a single, reusable API client function:

* **Authorization**: Automatically appends `Authorization: Bearer <accessToken>` header from `localStorage`.
* **Token Rotation & Auto Refresh**: Intercepts `401 Unauthorized` responses and automatically attempts session renewal using `POST /api/v1/auth/refresh`.
* **Error Normalization**: Standardizes backend error envelopes into structured JavaScript exceptions with custom error messages.
* **Blob Support**: Supports binary file streaming for Excel, CSV, and PDF report downloads.

---

## 3. Modular Service Architecture

API service modules located in `src/api/`:

| Module | File | Key Endpoint Functions |
| :--- | :--- | :--- |
| **Client Core** | `client.js` | `api.get`, `api.post`, `api.put`, `api.patch`, `api.del`, `api.download` |
| **Auth** | `auth.api.js` | `loginApi`, `logoutApi`, `getMeApi` |
| **Profile** | `profile.api.js` | `updateProfileApi` |
| **Clients** | `clients.api.js` | `getClientsApi`, `createClientApi`, `updateClientApi`, `deleteClientApi` |
| **Vehicles** | `vehicles.api.js` | `getVehiclesApi`, `getVehicleDetailsApi`, `createVehicleApi`, `updateVehicleApi`, `deleteVehicleApi` |
| **Drivers** | `drivers.api.js` | `getDriversApi`, `createDriverApi`, `updateDriverApi`, `deleteDriverApi`, `assignDriverApi` |
| **Fuel** | `fuel.api.js` | `getFuelLogsApi`, `createFuelLogApi`, `updateFuelLogApi`, `deleteFuelLogApi` |
| **Maintenance**| `maintenance.api.js`| `getMaintenanceLogsApi`, `createMaintenanceLogApi`, `updateMaintenanceLogApi`, `updateMaintenanceStatusApi`, `deleteMaintenanceLogApi` |
| **Insurance** | `insurance.api.js` | `getInsuranceApi`, `renewInsuranceApi`, `updateInsuranceDateApi` |
| **Keuring** | `keuring.api.js` | `getKeuringRecordsApi`, `createKeuringRecordApi`, `updateKeuringRecordApi`, `deleteKeuringRecordApi` |
| **Telematics** | `telematics.api.js` | `getLiveTelemetryApi`, `getRouteHistoryApi` |
| **Dashboard** | `dashboard.api.js` | `getDashboardStatsApi` |
| **Reports** | `reports.api.js` | `getReportsSummaryApi` |
| **Exports** | `exports.api.js` | `downloadExportApi` |
| **Documents** | `documents.api.js` | `getDocumentsApi`, `uploadDocumentApi`, `deleteDocumentApi` |
| **Notifications**| `notifications.api.js`| `getNotificationsApi`, `markNotificationReadApi`, `markAllNotificationsReadApi`, `deleteNotificationApi` |

---

## 4. Authentication & Session Flow

```
User Enters Credentials -> loginApi() -> Stores JWT Access Token & Refresh Token
                                    -> Triggers getMeApi() -> Updates User Profile Context
                                    -> Loads Multi-Tenant Scoped Datasets
```

---

## 5. UI Integration & Fallback Strategy

* Components consume state initialized by backend API responses.
* In development when MySQL/Backend is offline, graceful fallbacks ensure the UI remains testable without throwing raw uncaught crashes.
* Loading spinners, empty states, and toast notifications report real server statuses.
