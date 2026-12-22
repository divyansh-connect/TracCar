import { Router } from 'express';
import photoRoutes from './photo.routes.js';
import vehicleDetailsRoutes from './vehicleDetails.routes.js';
import insuranceRoutes from './insurance.routes.js';
import keuringRoutes from './keuring.routes.js';
import maintenanceLogRoutes from './maintenanceLog.routes.js';
import fuelLogRoutes from './fuelLog.routes.js';
import plannerRoutes from './planner.routes.js';
import reminderRoutes from './reminder.routes.js';
import fuelTankRoutes from './fuelTank.routes.js';

const router = Router();

// Health check endpoint
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'fleetflow-photos-backend',
    timestamp: new Date().toISOString()
  });
});

// Vehicle extra details endpoints: /api/vehicles/details & /api/vehicles/:deviceId/details
router.use('/vehicles', vehicleDetailsRoutes);

// Vehicle photo album endpoints: /api/vehicles/:deviceId/photos
router.use('/vehicles', photoRoutes);

// Vehicle insurance & policy document endpoints: /api/insurance
router.use('/insurance', insuranceRoutes);

// Vehicle keuring / inspection endpoints: /api/keuring
router.use('/keuring', keuringRoutes);

// Vehicle service & repair logs endpoints: /api/maintenance-logs
router.use('/maintenance-logs', maintenanceLogRoutes);

// Vehicle refueling logs endpoints: /api/fuel-logs
router.use('/fuel-logs', fuelLogRoutes);

// Planner tasks & routes endpoints: /api/planner
router.use('/planner', plannerRoutes);

// Compliance reminders endpoints: /api/reminders
router.use('/reminders', reminderRoutes);

// Bulk fuel tanks & deliveries endpoints: /api/fuel-tanks
router.use('/fuel-tanks', fuelTankRoutes);

export default router;
