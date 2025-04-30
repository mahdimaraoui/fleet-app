const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const Vehicle = require('../models/Vehicle');
const FuelLog = require('../models/FuelLog');
const Incident = require('../models/Incident');

// @desc    Get driver's assigned vehicle
// @route   GET /api/drivers/assigned-vehicle
// @access  Private/Driver
exports.getAssignedVehicle = asyncHandler(async (req, res, next) => {
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user.id })
    .select('brand model licensePlate year status mileage lastMaintenance vehiclePicture');

  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned'
    });
  }

  res.status(200).json({
    success: true,
    data: vehicle
  });
});

/**
 * @desc    Get driver's dashboard statistics
 * @route   GET /api/drivers/me/stats
 * @access  Private (Driver)
 */
exports.getDriverStats = asyncHandler(async (req, res) => {
  const driverId = req.user.id;

  // Get assigned vehicle
  const vehicle = await Vehicle.findOne({ assignedDriver: driverId })
    .select('brand model licensePlate fuelType')
    .lean();

  // Get fuel logs from last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const fuelLogs = await FuelLog.find({
    vehicle: vehicle?._id,
    date: { $gte: thirtyDaysAgo }
  }).lean();

  // Calculate fuel statistics
  const fuelStats = {
    totalCost: 0,
    totalVolume: 0,
    averageCostPerLiter: 0
  };

  if (fuelLogs.length > 0) {
    fuelStats.totalCost = fuelLogs.reduce((sum, log) => sum + log.totalCost, 0);
    fuelStats.totalVolume = fuelLogs.reduce((sum, log) => sum + log.volume, 0);
    fuelStats.averageCostPerLiter = fuelStats.totalCost / fuelStats.totalVolume;
  }

  // Get incidents from last 30 days
  const incidents = await Incident.find({
    vehicle: vehicle?._id,
    date: { $gte: thirtyDaysAgo }
  }).lean();

  // Calculate incident statistics
  const incidentStats = {
    total: incidents.length,
    resolved: incidents.filter(inc => inc.status === 'Resolved').length,
    pending: incidents.filter(inc => inc.status === 'Pending').length
  };

  res.status(200).json({
    success: true,
    data: {
      vehicle,
      fuelStats,
      incidentStats
    }
  });
});

// @desc    Get driver's recent fuel logs
// @route   GET /api/drivers/fuel-logs/recent
// @access  Private/Driver
exports.getRecentFuelLogs = asyncHandler(async (req, res, next) => {
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user.id });

  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned'
    });
  }

  const fuelLogs = await FuelLog.find({ vehicle: vehicle._id })
    .sort('-date')
    .limit(5);

  res.status(200).json({
    success: true,
    data: fuelLogs
  });
});

// @desc    Get driver's recent incidents
// @route   GET /api/drivers/incidents/recent
// @access  Private/Driver
exports.getRecentIncidents = asyncHandler(async (req, res, next) => {
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user.id });

  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned'
    });
  }

  const incidents = await Incident.find({ vehicle: vehicle._id })
    .sort('-date')
    .limit(5);

  res.status(200).json({
    success: true,
    data: incidents
  });
}); 