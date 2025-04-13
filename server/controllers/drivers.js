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
    .select('brand model licensePlate year status mileage lastMaintenance');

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

// @desc    Get driver's statistics
// @route   GET /api/drivers/stats
// @access  Private/Driver
exports.getDriverStats = asyncHandler(async (req, res, next) => {
  const vehicle = await Vehicle.findOne({ assignedDriver: req.user.id });

  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'No vehicle assigned'
    });
  }

  // Get fuel logs for the last 30 days
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const fuelLogs = await FuelLog.find({
    vehicle: vehicle._id,
    date: { $gte: thirtyDaysAgo }
  });

  // Get incidents for the last 30 days
  const incidents = await Incident.find({
    vehicle: vehicle._id,
    date: { $gte: thirtyDaysAgo }
  });

  // Calculate statistics
  const totalFuelCost = fuelLogs.reduce((sum, log) => sum + log.totalCost, 0);
  const totalFuelVolume = fuelLogs.reduce((sum, log) => sum + log.volume, 0);
  const incidentsByType = incidents.reduce((acc, incident) => {
    acc[incident.type] = (acc[incident.type] || 0) + 1;
    return acc;
  }, {});

  res.status(200).json({
    success: true,
    data: {
      vehicle: {
        brand: vehicle.brand,
        model: vehicle.model,
        licensePlate: vehicle.licensePlate,
        currentMileage: vehicle.mileage
      },
      fuelStats: {
        totalCost: totalFuelCost,
        totalVolume: totalFuelVolume,
        averageCostPerLiter: totalFuelVolume ? totalFuelCost / totalFuelVolume : 0
      },
      incidentStats: {
        total: incidents.length,
        byType: incidentsByType
      }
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