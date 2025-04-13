const express = require('express');
const {
  getAssignedVehicle,
  getDriverStats,
  getRecentFuelLogs,
  getRecentIncidents
} = require('../controllers/drivers');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);
router.use(authorize('Driver'));

// Get driver's assigned vehicle
router.get('/assigned-vehicle', getAssignedVehicle);

// Get driver's statistics
router.get('/stats', getDriverStats);

// Get recent fuel logs
router.get('/fuel-logs/recent', getRecentFuelLogs);

// Get recent incidents
router.get('/incidents/recent', getRecentIncidents);

module.exports = router; 