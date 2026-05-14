const express = require('express');
const Vehicle = require('../models/Vehicle');
const FuelLog = require('../models/FuelLog');
const Incident = require('../models/Incident');
const {
  getAssignedVehicle,
  getDriverStats,
  getRecentFuelLogs,
  getRecentIncidents,
  getResolvedIncidents
} = require('../controllers/drivers');

const { protect, authorize } = require('../middleware/auth');
const asyncHandler = require('../middleware/async');

const router = express.Router();

// Protect all routes
router.use(protect);
// Only drivers can access these routes
router.use(authorize('Driver'));

// Get assigned vehicle
router.get('/assigned-vehicle', getAssignedVehicle);

// Get driver statistics
router.get('/stats', getDriverStats);

// Get recent fuel logs
router.get('/fuel-logs/recent', getRecentFuelLogs);

// Get recent incidents
router.get('/incidents/recent', getRecentIncidents);

// Get resolved incidents (for notifications)
router.get('/incidents/resolved', getResolvedIncidents);

// @route   GET /api/drivers/me/stats
// @desc    Get driver's dashboard statistics
// @access  Private (Driver only)
router.get('/me/stats', asyncHandler(async (req, res) => {
  // Get assigned vehicle
  const assignedVehicle = await Vehicle.findOne({ assignedDriver: req.user.id })
    .select('make model year licensePlate vin status');

  // Get recent fuel logs (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const fuelLogs = await FuelLog.find({
    driver: req.user.id,
    date: { $gte: thirtyDaysAgo }
  }).sort({ date: -1 }).limit(5);

  // Calculate fuel statistics
  const fuelStats = fuelLogs.reduce((acc, log) => {
    acc.totalCost += log.totalCost;
    acc.totalVolume += log.volume;
    return acc;
  }, { totalCost: 0, totalVolume: 0 });

  fuelStats.avgCostPerLiter = fuelStats.totalVolume > 0 
    ? (fuelStats.totalCost / fuelStats.totalVolume).toFixed(2) 
    : 0;

  // Get recent incidents
  const incidents = await Incident.find({
    driver: req.user.id,
    date: { $gte: thirtyDaysAgo }
  }).sort({ date: -1 }).limit(5);

  // Calculate incident statistics
  const incidentStats = {
    total: incidents.length,
    resolved: incidents.filter(i => i.status === 'resolved').length,
    pending: incidents.filter(i => i.status === 'pending').length
  };

  res.json({
    assignedVehicle,
    fuelLogs,
    incidents,
    fuelStats,
    incidentStats
  });
}));

module.exports = router; 